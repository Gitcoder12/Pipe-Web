/* Pipe-Web live AIS vessel feed. OpenSeaFeed anonymous free tier or configured vesselsApi. */
(() => {
  "use strict";
  const DEFAULT_URL = "wss://stream.openseafeed.com/v1/stream";
  const DEFAULT_BBOX = [[54, -5], [72, 32]];
  const FLUSH_MS = 5000, POLL_MS = 30000, HTTP_TIMEOUT_MS = 15000, STALE_MS = 15 * 60 * 1000, MAX_RECONNECT_MS = 30000;

  function finiteNumber(v) {
    if (v === null || v === undefined || typeof v === "boolean") return null;
    if (typeof v === "string" && !v.trim()) return null;
    if (typeof v !== "number" && typeof v !== "string") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function validCoordinate(lat, lon) {
    if (lat === null || lon === null) return false;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
    if (lat === 0 && lon === 0) return false;
    return true;
  }

  function resolveEndpoint(customUrl) {
    if (typeof customUrl === "string" && customUrl.trim()) return customUrl.trim();
    if (typeof window !== "undefined") {
      if (window.PipeWebConfig && typeof window.PipeWebConfig.getEndpoints === "function") {
        const ep = window.PipeWebConfig.getEndpoints().vesselsApi;
        if (ep) return ep;
      } else if (window.PIPEWEB_CONFIG && typeof window.PIPEWEB_CONFIG.vesselsApi === "string" && window.PIPEWEB_CONFIG.vesselsApi.trim()) {
        return window.PIPEWEB_CONFIG.vesselsApi.trim();
      }
    }
    return DEFAULT_URL;
  }

  class MaritimeFeed {
    constructor() {
      this.ws = null; this.ships = new Map(); this.listeners = new Set();
      this.flushTimer = null; this.reconnectTimer = null; this.pollTimer = null;
      this.httpAbort = null; this.retry = 0;
      this.active = false; this.intentionalClose = false; this.lastMessageAt = 0;
      this.status = "DISCONNECTED"; this.source = "OpenSeaFeed"; this.error = "";
      this.finiteNumber = finiteNumber; this.validCoordinate = validCoordinate;
    }
    subscribe(listener) { this.listeners.add(listener); listener(this.snapshot()); return () => this.listeners.delete(listener); }
    snapshot() {
      return {
        status: this.status,
        ships: [...this.ships.values()],
        count: this.ships.size,
        lastMessageAt: this.lastMessageAt,
        source: this.source,
        error: this.error
      };
    }
    emit() {
      const value = this.snapshot();
      this.listeners.forEach(fn => { try { fn(value); } catch (_) {} });
      // Browser event bridge is optional so the feed remains testable in Node.
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("pipeweb:maritime:update", { detail: value }));
      }
    }
    ingestShip(raw) {
      if (!raw || typeof raw !== "object") return false;
      const lat = finiteNumber(raw.lat) ?? finiteNumber(raw.latitude);
      const lon = finiteNumber(raw.lon) ?? finiteNumber(raw.longitude);
      const mmsi = String(raw.mmsi ?? raw.MMSI ?? raw.id ?? "").trim();
      if (!mmsi || !validCoordinate(lat, lon)) return false;
      const sog = finiteNumber(raw.sog) ?? finiteNumber(raw.speed);
      const cog = finiteNumber(raw.cog) ?? finiteNumber(raw.heading);
      const prevSize = this.ships.size;
      const ship = {
        mmsi,
        lat,
        lon,
        sog,
        cog,
        name: String(raw.name || "").trim(),
        shipType: raw.shipType ?? null,
        time: raw.time || new Date().toISOString(),
        receivedAt: Date.now()
      };
      this.ships.set(mmsi, ship);
      this.lastMessageAt = Date.now();
      if (typeof window !== "undefined" && window.PipeWebRecorder) {
        window.PipeWebRecorder.record("ship", ship).catch(() => {});
      }
      if (prevSize === 0 && this.ships.size > 0) this.emit();
      return true;
    }
    connectHttp(endpoint) {
      if (typeof fetch !== "function") {
        this.status = "UNSUPPORTED";
        this.error = "Fetch unavailable";
        this.emit();
        return;
      }
      const poll = async () => {
        if (!this.active) return;
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        this.httpAbort = ctl;
        const timer = ctl ? setTimeout(() => ctl.abort(), HTTP_TIMEOUT_MS) : null;
        try {
          const response = await fetch(endpoint, {
            headers: { Accept: "application/json" },
            ...(ctl ? { signal: ctl.signal } : {})
          });
          if (!this.active || this.httpAbort !== ctl) return;
          if (!response.ok) throw new Error("HTTP " + response.status);
          const payload = await response.json();
          if (!this.active || this.httpAbort !== ctl) return;
          const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.vessels) ? payload.vessels : (Array.isArray(payload?.ships) ? payload.ships : []));
          this.ships.clear();
          list.forEach(item => this.ingestShip({
            mmsi: item.mmsi ?? item.MMSI ?? item.id,
            lat: item.lat ?? item.latitude,
            lon: item.lon ?? item.longitude,
            sog: item.sog ?? item.speed ?? item.speedKnots,
            cog: item.cog ?? item.heading ?? item.course,
            name: item.name ?? item.shipName ?? item.ShipName ?? "",
            shipType: item.shipType ?? item.type ?? null,
            time: item.time ?? item.timestamp ?? payload?.fetchedAt
          }));
          this.status = "LIVE";
          this.error = "";
          this.source = (payload && typeof payload.source === "string" && payload.source.trim()) ? payload.source.trim() : "Configured vessels API";
          this.emit();
        } catch (err) {
          if (!this.active || (this.httpAbort !== ctl && ctl !== null)) return;
          this.status = "ERROR";
          this.error = err && err.message ? err.message : "Feed request failed";
          this.emit();
        } finally {
          if (timer !== null) clearTimeout(timer);
          if (this.httpAbort === ctl) this.httpAbort = null;
        }
      };
      poll();
      this.pollTimer = setInterval(poll, POLL_MS);
    }
    connect(bbox = DEFAULT_BBOX, customUrl) {
      this.disconnect(false); this.intentionalClose = false; this.active = true;
      this.bbox = bbox; this.status = "CONNECTING"; this.error = "";
      const endpoint = resolveEndpoint(customUrl);
      this.endpoint = endpoint;
      this.source = endpoint === DEFAULT_URL ? "OpenSeaFeed" : "Configured AIS endpoint";
      this.emit();
      if (/^https?:\/\//i.test(endpoint)) {
        this.connectHttp(endpoint);
        return;
      }
      if (!(typeof window !== "undefined" && "WebSocket" in window)) {
        this.status = "UNSUPPORTED";
        this.error = "WebSocket unavailable";
        this.emit();
        return;
      }
      try {
        const socket = new window.WebSocket(endpoint);
        this.ws = socket;
        socket.onopen = () => {
          if (!this.active || this.ws !== socket) return;
          this.retry = 0; this.status = "LIVE"; this.error = "";
          socket.send(JSON.stringify({ BoundingBoxes: [this.bbox], FilterMessageTypes: ["PositionReport"], InitialState: true }));
          this.emit();
        };
        socket.onmessage = event => {
          if (!this.active || this.ws !== socket || typeof event.data !== "string") return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.MessageType !== "PositionReport") return;
            const p = msg.Message?.PositionReport || {}, meta = msg.MetaData || {};
            const lat = finiteNumber(meta.latitude) ?? finiteNumber(p.Latitude);
            const lon = finiteNumber(meta.longitude) ?? finiteNumber(p.Longitude);
            const mmsi = String(meta.MMSI ?? p.UserID ?? p.MMSI ?? "").trim();
            if (!mmsi || !validCoordinate(lat, lon)) return;
            const sog = finiteNumber(p.Sog) ?? finiteNumber(p.SpeedOverGround);
            const cog = finiteNumber(p.Cog) ?? finiteNumber(p.CourseOverGroundTrue);
            const prevSize = this.ships.size;
            this.ships.set(mmsi, {
              mmsi,
              lat,
              lon,
              sog,
              cog,
              name: String(meta.ShipName || p.Name || "").trim(),
              shipType: meta.ShipType ?? null,
              time: meta.time_utc || new Date().toISOString(),
              receivedAt: Date.now()
            });
            this.lastMessageAt = Date.now();
            if (typeof window !== "undefined" && window.PipeWebRecorder) {
              window.PipeWebRecorder.record("ship", this.ships.get(mmsi)).catch(() => {});
            }
            if (prevSize === 0 && this.ships.size > 0) this.emit();
          } catch (_) { /* Ignore malformed provider frames. */ }
        };
        socket.onerror = () => {
          if (this.active && this.ws === socket) {
            this.status = "ERROR";
            this.error = "AIS stream error";
            this.emit();
          }
        };
        socket.onclose = () => {
          if (this.ws !== socket) return;
          this.ws = null;
          if (this.active && !this.intentionalClose) this.scheduleReconnect();
        };
      } catch (err) {
        this.error = err && err.message ? err.message : "Could not connect";
        this.scheduleReconnect();
      }
      if (!this.flushTimer) this.flushTimer = setInterval(() => {
        const cutoff = Date.now() - STALE_MS;
        for (const [id, ship] of this.ships) if (ship.receivedAt < cutoff) this.ships.delete(id);
        this.emit();
      }, FLUSH_MS);
    }
    scheduleReconnect() {
      if (!this.active || this.reconnectTimer) return;
      this.status = "RECONNECTING"; this.emit();
      const delay = Math.min(MAX_RECONNECT_MS, 2000 * (2 ** this.retry++));
      this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; if (this.active) this.connect(this.bbox, this.endpoint); }, delay);
    }
    disconnect(clear = true) {
      this.active = false; this.intentionalClose = true;
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      if (this.pollTimer) clearInterval(this.pollTimer);
      this.pollTimer = null;
      if (this.httpAbort) { try { this.httpAbort.abort(); } catch (_) {} this.httpAbort = null; }
      if (this.ws) { const ws = this.ws; this.ws = null; ws.onclose = null; ws.close(); }
      if (this.flushTimer) clearInterval(this.flushTimer);
      this.flushTimer = null;
      if (clear) this.ships.clear();
      this.status = "DISCONNECTED"; this.emit();
    }
  }
  window.PipeWebMaritime = new MaritimeFeed();
})();