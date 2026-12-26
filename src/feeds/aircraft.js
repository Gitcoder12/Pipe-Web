/* Pipe-Web live aircraft feed. Connects only to a configured HTTPS/localhost endpoint. */
(() => {
  "use strict";
  const DEFAULT_POLL_MS = 60 * 1000;
  const MIN_POLL_MS = 15 * 1000;
  const REQUEST_TIMEOUT_MS = 15 * 1000;
  const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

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

  function validateUrl(raw) {
    if (typeof window !== "undefined" && window.PipeWebConfig && typeof window.PipeWebConfig.validateEndpointUrl === "function") {
      return window.PipeWebConfig.validateEndpointUrl(raw, { allowWs: false });
    }
    const trimmed = String(raw || "").trim();
    if (!trimmed) return { valid: true, url: "" };
    try {
      const parsed = new URL(trimmed);
      const proto = parsed.protocol.toLowerCase();
      if (proto === "https:") return { valid: true, url: parsed.toString() };
      if (proto === "http:" && LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) {
        return { valid: true, url: parsed.toString() };
      }
      return { valid: false, error: "Endpoint must use HTTPS or localhost HTTP." };
    } catch (_) {
      return { valid: false, error: "Invalid aircraft endpoint URL." };
    }
  }

  function normalizeRecord(item) {
    if (Array.isArray(item)) {
      // Raw OpenSky /states/all vector format
      const lon = finiteNumber(item[5]);
      const lat = finiteNumber(item[6]);
      if (!validCoordinate(lat, lon)) return null;
      const icao24 = String(item[0] || "").trim();
      const callsign = String(item[1] || "").trim();
      if (!icao24 && !callsign) return null;
      return {
        icao24: icao24 || callsign,
        callsign,
        originCountry: item[2] ? String(item[2]).trim() : null,
        lat,
        lon,
        altitudeM: finiteNumber(item[7]) ?? finiteNumber(item[13]),
        onGround: Boolean(item[8]),
        velocityMs: finiteNumber(item[9]),
        headingDeg: finiteNumber(item[10]),
        verticalRateMs: finiteNumber(item[11]),
        lastContact: finiteNumber(item[4])
      };
    }
    if (!item || typeof item !== "object") return null;
    const lat = finiteNumber(item.latitude) ?? finiteNumber(item.lat);
    const lon = finiteNumber(item.longitude) ?? finiteNumber(item.lon) ?? finiteNumber(item.lng);
    if (!validCoordinate(lat, lon)) return null;
    const icao24 = String(item.icao24 ?? item.id ?? "").trim();
    const callsign = String(item.callsign ?? item.flight ?? "").trim();
    if (!icao24 && !callsign) return null;
    return {
      icao24: icao24 || callsign,
      callsign,
      originCountry: item.originCountry ? String(item.originCountry).trim() : null,
      lat,
      lon,
      altitudeM: finiteNumber(item.altitudeM) ?? finiteNumber(item.altitude),
      onGround: Boolean(item.onGround),
      velocityMs: finiteNumber(item.velocityMs) ?? finiteNumber(item.velocity),
      headingDeg: finiteNumber(item.headingDeg) ?? finiteNumber(item.heading),
      verticalRateMs: finiteNumber(item.verticalRateMs),
      lastContact: finiteNumber(item.lastContact)
    };
  }

  function parsePayload(payload) {
    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid aircraft feed JSON payload.");
    }
    if (String(payload.status || "").toUpperCase() === "OFFLINE") {
      throw new Error(payload.error || "Aircraft provider reported offline.");
    }
    const rawList = Array.isArray(payload.aircraft)
      ? payload.aircraft
      : (Array.isArray(payload.states) ? payload.states : null);
    if (!rawList) {
      throw new Error("Aircraft payload missing aircraft/states array.");
    }
    const aircraft = [];
    for (let i = 0; i < rawList.length; i++) {
      const normalized = normalizeRecord(rawList[i]);
      if (normalized) aircraft.push(normalized);
    }
    return {
      aircraft,
      source: (typeof payload.source === "string" && payload.source.trim()) ? payload.source.trim() : "OpenSky / Live API",
      fetchedAt: (typeof payload.fetchedAt === "string" && payload.fetchedAt) ? payload.fetchedAt : new Date().toISOString()
    };
  }

  class AircraftFeed {
    constructor() {
      this.aircraft = [];
      this.listeners = new Set();
      this.status = "DISCONNECTED";
      this.source = "";
      this.fetchedAt = null;
      this.error = "";
      this.endpoint = "";
      this.active = false;
      this.controller = null;
      this.pollTimer = null;
      this.requestId = 0;
      this.finiteNumber = finiteNumber;
      this.validCoordinate = validCoordinate;
      this.parsePayload = parsePayload;
    }

    subscribe(listener) {
      this.listeners.add(listener);
      listener(this.snapshot());
      return () => this.listeners.delete(listener);
    }

    snapshot() {
      return {
        status: this.status,
        aircraft: this.aircraft,
        count: this.aircraft.length,
        source: this.source,
        fetchedAt: this.fetchedAt,
        error: this.error,
        endpoint: this.endpoint
      };
    }

    emit() {
      const value = this.snapshot();
      this.listeners.forEach(fn => { try { fn(value); } catch (_) {} });
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("pipeweb:aircraft:update", { detail: value }));
      }
    }

    async fetchOnce(url, id) {
      if (!this.active || id !== this.requestId) return;
      if (typeof fetch !== "function") {
        this.status = "ERROR";
        this.error = "Fetch unavailable in this environment.";
        this.emit();
        return;
      }
      if (this.controller) {
        try { this.controller.abort(); } catch (_) {}
      }
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      this.controller = controller;
      const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
      try {
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
          ...(controller ? { signal: controller.signal } : {})
        });
        if (!this.active || id !== this.requestId) return;
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        const json = await response.json();
        if (!this.active || id !== this.requestId) return;
        const parsed = parsePayload(json);
        this.aircraft = parsed.aircraft;
        this.source = parsed.source;
        this.fetchedAt = parsed.fetchedAt;
        this.error = "";
        this.status = "LIVE";
        this.emit();
      } catch (err) {
        if (!this.active || id !== this.requestId) return;
        this.aircraft = [];
        this.status = "ERROR";
        this.error = (controller && controller.signal.aborted)
          ? "Request timed out"
          : (err && err.message ? err.message : "Network error");
        this.emit();
      } finally {
        if (timer !== null) clearTimeout(timer);
        if (this.controller === controller) this.controller = null;
      }
    }

    start(rawUrl, options = {}) {
      const checked = validateUrl(rawUrl);
      if (!checked.valid || !checked.url) {
        this.stop(true);
        if (!checked.valid) {
          this.status = "ERROR";
          this.error = checked.error;
          this.emit();
        }
        return false;
      }
      this.stop(false);
      this.active = true;
      this.endpoint = checked.url;
      this.status = "CONNECTING";
      this.error = "";
      const id = ++this.requestId;
      const pollMs = Math.max(MIN_POLL_MS, Number(options.pollMs) || DEFAULT_POLL_MS);
      this.emit();
      this.fetchOnce(checked.url, id);
      this.pollTimer = setInterval(() => {
        if (this.active && id === this.requestId) {
          this.fetchOnce(checked.url, id);
        }
      }, pollMs);
      return true;
    }

    stop(clear = true) {
      this.active = false;
      this.requestId++;
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      if (this.controller) {
        try { this.controller.abort(); } catch (_) {}
        this.controller = null;
      }
      if (clear) {
        this.aircraft = [];
        this.fetchedAt = null;
      }
      this.status = "DISCONNECTED";
      this.error = "";
      this.emit();
    }
  }

  window.PipeWebAircraft = new AircraftFeed();
})();
