(function (global) {
  "use strict";
  const MAX_BBOX_AREA = 0.25;
  const OVERPASS_TIMEOUT = 8000;
  const LAYER_TIMEOUT = 20000;
  const TTL = 30 * 864e5;
  const LAYER_CACHE_TTL_MS = 5 * 60 * 1000;
  const MAX_MEMORY_ENTRIES = 48;
  const ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ];
  const layerCache = new Map();

  function clampBbox(b) {
    if (!Array.isArray(b) || b.length !== 4 || !b.every(Number.isFinite)) {
      throw Error("Invalid map bounds.");
    }
    const [s, w, n, e] = b;
    if (n <= s || e <= w) throw Error("Invalid map bounds.");
    const width = e - w;
    const height = n - s;
    if (width * height <= MAX_BBOX_AREA) {
      return { bbox: [s, w, n, e], clamped: false };
    }
    const ratio = width / height;
    const nw = Math.sqrt(MAX_BBOX_AREA * ratio);
    const nh = Math.sqrt(MAX_BBOX_AREA / ratio);
    const lat = (s + n) / 2;
    const lng = (w + e) / 2;
    return { bbox: [lat - nh / 2, lng - nw / 2, lat + nh / 2, lng + nw / 2], clamped: true };
  }

  function key(b) {
    return "roads:v1:" + b.map(x => x.toFixed(4)).join(":");
  }

  function layerCacheKey(layer, bbox) {
    return String(layer || "layer") + ":" + bbox.map(x => Number(x).toFixed(2)).join(",");
  }

  function query(b) {
    return '[out:json][timeout:8];way["highway"](' + b.join(",") + ");(._;>;);out body;";
  }

  async function request(url, q, options = {}) {
    const timeoutMs = Number(options.timeoutMs) || OVERPASS_TIMEOUT;
    const externalSignal = options.signal || null;
    if (externalSignal && externalSignal.aborted) {
      const abortErr = Error("Request aborted.");
      abortErr.name = "AbortError";
      abortErr.externalAbort = true;
      throw abortErr;
    }
    const ctl = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => ctl.abort();
    if (externalSignal && typeof externalSignal.addEventListener === "function") {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      ctl.abort();
    }, timeoutMs);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json"
        },
        body: "data=" + encodeURIComponent(q),
        signal: ctl.signal
      });
      if (!r.ok) {
        const err = Error("OpenStreetMap service unavailable (" + r.status + ").");
        err.status = r.status;
        throw err;
      }
      const d = await r.json();
      if (!d || !Array.isArray(d.elements)) {
        throw Error("Overpass returned invalid data.");
      }
      return d;
    } catch (err) {
      if (externalSignal && externalSignal.aborted) {
        const abortErr = Error("Request aborted.");
        abortErr.name = "AbortError";
        abortErr.externalAbort = true;
        throw abortErr;
      }
      if (timedOut || (err && err.name === "AbortError")) {
        const timeoutErr = Error("Overpass request timed out.");
        timeoutErr.name = "AbortError";
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal && typeof externalSignal.removeEventListener === "function") {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  function rememberLayer(cacheKey, value) {
    if (layerCache.has(cacheKey)) layerCache.delete(cacheKey);
    layerCache.set(cacheKey, value);
    if (layerCache.size > MAX_MEMORY_ENTRIES) {
      const oldestKey = layerCache.keys().next().value;
      if (oldestKey !== undefined) layerCache.delete(oldestKey);
    }
  }

  async function queryLayer(options = {}) {
    const layer = String(options.layer || "");
    const selector = String(options.selector || "");
    const bbox = options.bbox;
    if (!layer || !selector || !Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite)) {
      throw Error("Invalid Overpass layer query parameters.");
    }
    const ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : LAYER_CACHE_TTL_MS;
    const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : LAYER_TIMEOUT;
    const cacheKey = layerCacheKey(layer, bbox);
    const now = Date.now();
    const cached = layerCache.get(cacheKey);
    if (cached && now - cached.ts < ttlMs) {
      return {
        elements: cached.elements,
        cached: true,
        endpoint: cached.endpoint,
        ts: cached.ts
      };
    }

    const q = "[out:json][timeout:20];(" + selector + "(" + bbox.join(",") + "););out geom;";
    let lastError;
    for (const url of ENDPOINTS) {
      try {
        const data = await request(url, q, { timeoutMs, signal: options.signal });
        const ts = Date.now();
        const entry = { elements: data.elements || [], ts, endpoint: url };
        rememberLayer(cacheKey, entry);
        return { elements: entry.elements, cached: false, endpoint: url, ts };
      } catch (err) {
        lastError = err;
        if (err && err.externalAbort) throw err;
      }
    }
    if (cached) {
      return {
        elements: cached.elements,
        cached: true,
        stale: true,
        endpoint: cached.endpoint,
        ts: cached.ts
      };
    }
    throw lastError || Error("Overpass endpoints unavailable.");
  }

  function clearLayerCache() {
    layerCache.clear();
  }

  async function fetchGraph(input) {
    const c = clampBbox(input);
    const bbox = c.bbox;
    const k = key(bbox);
    const cache = global.PipeWebOSMCache;
    const cached = cache ? await cache.get(k) : null;
    const now = Date.now();
    if (cached && now - cached.ts < TTL) {
      return { graph: cached.graph, stale: false, clamped: c.clamped, bbox, cached: true, ts: cached.ts };
    }
    let error;
    for (const url of ENDPOINTS) {
      try {
        const graph = await request(url, query(bbox), { timeoutMs: OVERPASS_TIMEOUT });
        const ts = Date.now();
        if (cache) await cache.set(k, { graph, ts });
        return { graph, stale: false, clamped: c.clamped, bbox, cached: false, ts };
      } catch (e) {
        error = e;
        if (e && e.externalAbort) break;
      }
    }
    if (cached) {
      return { graph: cached.graph, stale: true, clamped: c.clamped, bbox, cached: true, ts: cached.ts };
    }
    return {
      error: error && error.name === "AbortError"
        ? "Couldn't load road data. The area may be too large or Overpass timed out. Try a smaller region."
        : "Could not load road data. Check your connection and try again.",
      clamped: c.clamped,
      bbox,
      detail: error?.message
    };
  }

  global.PipeWebOverpass = {
    MAX_BBOX_AREA,
    OVERPASS_TIMEOUT,
    LAYER_CACHE_TTL_MS,
    ENDPOINTS,
    clampBbox,
    fetchGraph,
    queryLayer,
    clearLayerCache
  };
})(window);