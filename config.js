/* Public client configuration. Never put provider credentials here. */
window.PIPEWEB_CONFIG = Object.freeze({
  // Configure after deploying workers/live-api.js. Example: https://your-worker.workers.dev/api/aircraft
  aircraftApi: "",
  // Licensed AIS integrations must be configured server-side.
  vesselsApi: ""
});

(() => {
  "use strict";
  const STORAGE_KEY = "pipeweb:live-endpoints:v1";
  const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

  function isLocalHost(hostname) {
    return LOCAL_HOSTS.has(String(hostname || "").toLowerCase());
  }

  function validateEndpointUrl(raw, options = {}) {
    const allowWs = Boolean(options.allowWs);
    if (raw === null || raw === undefined) return { valid: true, url: "" };
    const trimmed = String(raw).trim();
    if (!trimmed) return { valid: true, url: "" };
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return { valid: false, error: "Enter a valid URL (for example https://your-worker.workers.dev/api/aircraft)." };
    }
    const proto = parsed.protocol.toLowerCase();
    const local = isLocalHost(parsed.hostname);
    if (proto === "https:") return { valid: true, url: parsed.toString() };
    if (proto === "http:" && local) return { valid: true, url: parsed.toString() };
    if (allowWs && proto === "wss:") return { valid: true, url: parsed.toString() };
    if (allowWs && proto === "ws:" && local) return { valid: true, url: parsed.toString() };
    const allowed = allowWs ? "HTTPS, WSS, or localhost HTTP/WS" : "HTTPS or localhost HTTP";
    return { valid: false, error: `Endpoint must use ${allowed}.` };
  }

  function readStorage() {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return {};
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function dispatchUpdate(endpoints) {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("pipeweb:config:updated", { detail: endpoints }));
    }
  }

  function getEndpoints() {
    const base = window.PIPEWEB_CONFIG || {};
    const stored = readStorage();
    const storedAircraft = validateEndpointUrl(stored.aircraftApi, { allowWs: false });
    const baseAircraft = validateEndpointUrl(base.aircraftApi, { allowWs: false });
    const storedVessels = validateEndpointUrl(stored.vesselsApi, { allowWs: true });
    const baseVessels = validateEndpointUrl(base.vesselsApi, { allowWs: true });

    const aircraftApi = (storedAircraft.valid && storedAircraft.url)
      ? storedAircraft.url
      : (baseAircraft.valid ? baseAircraft.url : "");
    const aircraftSource = (storedAircraft.valid && storedAircraft.url)
      ? "localStorage"
      : (baseAircraft.valid && baseAircraft.url ? "config" : "none");

    const vesselsApi = (storedVessels.valid && storedVessels.url)
      ? storedVessels.url
      : (baseVessels.valid ? baseVessels.url : "");
    const vesselsSource = (storedVessels.valid && storedVessels.url)
      ? "localStorage"
      : (baseVessels.valid && baseVessels.url ? "config" : "none");

    return { aircraftApi, vesselsApi, aircraftSource, vesselsSource };
  }

  function saveEndpoints(input = {}) {
    const aircraft = validateEndpointUrl(input.aircraftApi, { allowWs: false });
    if (!aircraft.valid) return { ok: false, field: "aircraftApi", error: aircraft.error };
    const vessels = validateEndpointUrl(input.vesselsApi, { allowWs: true });
    if (!vessels.valid) return { ok: false, field: "vesselsApi", error: vessels.error };
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        if (!aircraft.url && !vessels.url) {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            aircraftApi: aircraft.url,
            vesselsApi: vessels.url
          }));
        }
      }
    } catch (_) {
      return { ok: false, error: "Could not save endpoints to browser storage." };
    }
    const endpoints = getEndpoints();
    dispatchUpdate(endpoints);
    return { ok: true, endpoints };
  }

  function resetEndpoints() {
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {
      return { ok: false, error: "Could not reset browser storage." };
    }
    const endpoints = getEndpoints();
    dispatchUpdate(endpoints);
    return { ok: true, endpoints };
  }

  window.PipeWebConfig = Object.freeze({
    STORAGE_KEY,
    validateEndpointUrl,
    getEndpoints,
    saveEndpoints,
    resetEndpoints
  });
})();

