/* Pipe-Web live AIS vessel feed. OpenSeaFeed anonymous free tier. */
(() => {
  "use strict";
  const URL = "wss://stream.openseafeed.com/v1/stream";
  const DEFAULT_BBOX = [[54, -5], [72, 32]];
  const FLUSH_MS = 5000, STALE_MS = 15 * 60 * 1000, MAX_RECONNECT_MS = 30000, MAX_SHIPS = 5000;
  function finiteNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string" || value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  class MaritimeFeed {
    constructor() {
      this.ws = null; this.ships = new Map(); this.listeners = new Set();
      this.flushTimer = null; this.reconnectTimer = null; this.retry = 0;
      this.active = false; this.intentionalClose = false; this.lastMessageAt = 0;
      this.status = "DISCONNECTED";
    }
    subscribe(listener) { this.listeners.add(listener); listener(this.snapshot()); return () => this.listeners.delete(listener); }
    snapshot() { return { status: this.status, ships: [...this.ships.values()], count: this.ships.size, lastMessageAt: this.lastMessageAt }; }
    emit() {
      const value = this.snapshot();
      this.listeners.forEach(fn => { try { fn(value); } catch (_) {} });
      // Browser event bridge is optional so the feed remains testable in Node.
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("pipeweb:maritime:update", { detail: value }));
      }
    }
    connect(bbox = DEFAULT_BBOX) {
      this.disconnect(false); this.intentionalClose = false; this.active = true;
      this.bbox = bbox; this.status = "CONNECTING"; this.emit();
      if (!(typeof window !== "undefined" && "WebSocket" in window)) { this.status = "UNSUPPORTED"; this.emit(); return; }
      try {
        const socket = new window.WebSocket(URL);
        this.ws = socket;
        socket.onopen = () => {
          if (!this.active || this.ws !== socket) return;
          this.retry = 0; this.status = "LIVE";
          socket.send(JSON.stringify({ BoundingBoxes: [this.bbox], FilterMessageTypes: ["PositionReport"], InitialState: true }));
          this.emit();
        };
        socket.onmessage = event => {
          if (!this.active || this.ws !== socket || typeof event.data !== "string") return;
          try { const msg = JSON.parse(event.data); if (msg.MessageType !== "PositionReport") return;
            const p = msg.Message?.PositionReport || {}, meta = msg.MetaData || {};
            const lat = finiteNumber(meta.latitude ?? p.Latitude), lon = finiteNumber(meta.longitude ?? p.Longitude);
            const mmsi = String(meta.MMSI ?? p.UserID ?? p.MMSI ?? "");
            if (!mmsi || lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
            const sog = finiteNumber(p.Sog ?? p.SpeedOverGround), cog = finiteNumber(p.Cog ?? p.CourseOverGroundTrue);
            this.ships.set(mmsi, { mmsi, lat, lon, sog, cog, name: meta.ShipName || p.Name || "",
              shipType: meta.ShipType ?? null, time: meta.time_utc || new Date().toISOString(), receivedAt: Date.now() });
            this.lastMessageAt = Date.now();
            if (window.PipeWebRecorder) window.PipeWebRecorder.record("ship", this.ships.get(mmsi)).catch(() => {});
          } catch (_) { /* Ignore malformed provider frames. */ }
        };
        socket.onerror = () => {
          if (this.active && this.ws === socket) { this.status = "ERROR"; this.emit(); }
        };
        socket.onclose = () => {
          if (this.ws !== socket) return;
          this.ws = null;
          if (this.active && !this.intentionalClose) this.scheduleReconnect();
        };
      } catch (_) { this.scheduleReconnect(); }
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
      this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; if (this.active) this.connect(this.bbox); }, delay);
    }
    disconnect(clear = true) {
      this.active = false; this.intentionalClose = true;
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      if (this.ws) { const ws = this.ws; this.ws = null; ws.onclose = null; ws.close(); }
      if (this.flushTimer) clearInterval(this.flushTimer);
      this.flushTimer = null;
      if (clear) this.ships.clear();
      this.status = "DISCONNECTED"; this.emit();
    }
  }
  window.PipeWebMaritime = new MaritimeFeed();
})();