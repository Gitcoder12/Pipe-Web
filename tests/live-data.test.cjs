"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// ---------------------------------------------------------------------------
// 1. Overpass viewport+layer cache & mirror fallback (429 / 504 / timeout)
// ---------------------------------------------------------------------------
async function testOverpassCacheAndFallback() {
  const calls = [];
  let fetchHandler;
  const window = { PipeWebOSMCache: { async get() { return null; }, async set() { return true; } } };
  const context = {
    window,
    Date,
    Math,
    Number,
    Array,
    Error,
    Map,
    AbortController,
    setTimeout,
    clearTimeout,
    encodeURIComponent,
    fetch: (url, init) => {
      calls.push(url);
      return fetchHandler(url, init);
    }
  };
  vm.runInNewContext(fs.readFileSync("src/osm/overpass.js", "utf8"), context);
  const overpass = window.PipeWebOverpass;
  assert.ok(Array.isArray(overpass.ENDPOINTS) && overpass.ENDPOINTS.length >= 2);
  assert.equal(overpass.ENDPOINTS[0], "https://overpass-api.de/api/interpreter");
  assert.equal(overpass.ENDPOINTS[1], "https://overpass.kumi.systems/api/interpreter");

  // Primary returns 429 -> fallback mirror succeeds
  fetchHandler = async (url) => {
    if (url.includes("overpass-api.de")) return { ok: false, status: 429 };
    return {
      ok: true,
      json: async () => ({
        elements: [{ type: "way", id: 42, geometry: [{ lat: 51.5, lon: -0.1 }, { lat: 51.6, lon: -0.2 }] }]
      })
    };
  };
  const first = await overpass.queryLayer({
    layer: "road",
    selector: 'way["highway"~"motorway"]',
    bbox: [51.4, -0.3, 51.7, 0.1]
  });
  assert.equal(first.cached, false);
  assert.equal(first.elements.length, 1);
  assert.equal(first.endpoint, "https://overpass.kumi.systems/api/interpreter");
  assert.equal(calls.length, 2, "Must fail over from primary 429 to kumi mirror");

  // Second query for same layer + quantized bbox hits in-memory cache with 0 fetches
  const second = await overpass.queryLayer({
    layer: "road",
    selector: 'way["highway"~"motorway"]',
    bbox: [51.401, -0.299, 51.701, 0.101]
  });
  assert.equal(second.cached, true);
  assert.equal(second.elements.length, 1);
  assert.equal(calls.length, 2, "Cache hit must not trigger network requests");

  // External AbortController aborts immediately without trying second mirror
  overpass.clearLayerCache();
  calls.length = 0;
  const ctl = new AbortController();
  ctl.abort();
  await assert.rejects(
    () => overpass.queryLayer({
      layer: "rail",
      selector: 'way["railway"="rail"]',
      bbox: [48.8, 2.2, 48.9, 2.4],
      signal: ctl.signal
    }),
    (err) => err && err.name === "AbortError"
  );
  assert.equal(calls.length, 0, "Pre-aborted request must not call fetch");

  // Primary timeout (AbortError) in fetchGraph falls back to kumi mirror
  calls.length = 0;
  fetchHandler = async (url) => {
    if (url.includes("overpass-api.de")) {
      const err = new Error("timeout");
      err.name = "AbortError";
      throw err;
    }
    return { ok: true, json: async () => ({ elements: [{ type: "node", id: 7 }] }) };
  };
  const graphRes = await overpass.fetchGraph([10, 10, 10.1, 10.1]);
  assert.equal(graphRes.stale, false);
  assert.equal(graphRes.graph.elements.length, 1);
  assert.equal(calls.length, 2, "fetchGraph must recover from primary timeout via fallback mirror");
}

// ---------------------------------------------------------------------------
// 2. Endpoint URL validation & localStorage config helper (config.js)
// ---------------------------------------------------------------------------
function testConfigValidationAndStorage() {
  const store = new Map();
  const events = [];
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const window = {
    dispatchEvent: (ev) => events.push(ev)
  };
  const context = {
    window,
    localStorage,
    URL,
    Set,
    JSON,
    Object,
    String,
    Boolean,
    CustomEvent: class CustomEvent {
      constructor(type, init) { this.type = type; this.detail = init?.detail; }
    }
  };
  vm.runInNewContext(fs.readFileSync("config.js", "utf8"), context);
  const cfg = window.PipeWebConfig;
  assert.ok(cfg);
  assert.equal(window.PIPEWEB_CONFIG.aircraftApi, "");
  assert.equal(window.PIPEWEB_CONFIG.vesselsApi, "");

  // Valid URLs
  assert.equal(cfg.validateEndpointUrl("").valid, true);
  assert.equal(cfg.validateEndpointUrl("https://my-worker.workers.dev/api/aircraft").valid, true);
  assert.equal(cfg.validateEndpointUrl("http://localhost:8787/api/aircraft").valid, true);
  assert.equal(cfg.validateEndpointUrl("http://127.0.0.1:8787/api/aircraft").valid, true);
  assert.equal(cfg.validateEndpointUrl("wss://stream.openseafeed.com/v1/stream", { allowWs: true }).valid, true);
  assert.equal(cfg.validateEndpointUrl("ws://localhost:9000/ais", { allowWs: true }).valid, true);

  // Invalid / insecure URLs
  assert.equal(cfg.validateEndpointUrl("http://evil.example/api/aircraft").valid, false);
  assert.equal(cfg.validateEndpointUrl("javascript:alert(1)").valid, false);
  assert.equal(cfg.validateEndpointUrl("ws://remote.example/ais", { allowWs: true }).valid, false);
  assert.equal(cfg.validateEndpointUrl("wss://stream.example", { allowWs: false }).valid, false);
  assert.equal(cfg.validateEndpointUrl("not-a-url").valid, false);

  // Save, read, and reset persistence
  const saved = cfg.saveEndpoints({
    aircraftApi: "https://pipe.example.workers.dev/api/aircraft",
    vesselsApi: "wss://ais.example.com/v1/stream"
  });
  assert.equal(saved.ok, true);
  const loaded = cfg.getEndpoints();
  assert.equal(loaded.aircraftApi, "https://pipe.example.workers.dev/api/aircraft");
  assert.equal(loaded.aircraftSource, "localStorage");
  assert.equal(loaded.vesselsApi, "wss://ais.example.com/v1/stream");
  assert.equal(loaded.vesselsSource, "localStorage");
  assert.equal(events.length, 1);

  const rejected = cfg.saveEndpoints({ aircraftApi: "http://insecure.example/api" });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.field, "aircraftApi");

  const reset = cfg.resetEndpoints();
  assert.equal(reset.ok, true);
  assert.equal(cfg.getEndpoints().aircraftApi, "");
  assert.equal(cfg.getEndpoints().aircraftSource, "none");
}

// ---------------------------------------------------------------------------
// 3. Live Aircraft feed polling, coordinate filtering, error & AbortController
// ---------------------------------------------------------------------------
async function testAircraftFeed() {
  let fetchHandler;
  let lastSignal = null;
  let clearedIntervals = 0;
  const window = {};
  const context = {
    window,
    URL,
    Set,
    Array,
    Number,
    String,
    Boolean,
    Date,
    Error,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval: () => 99,
    clearInterval: () => { clearedIntervals++; },
    fetch: (url, init) => {
      lastSignal = init?.signal || null;
      return fetchHandler(url, init);
    }
  };
  vm.runInNewContext(fs.readFileSync("src/feeds/aircraft.js", "utf8"), context);
  const feed = window.PipeWebAircraft;
  assert.ok(feed);

  // Reject insecure remote HTTP endpoint
  const badStart = feed.start("http://remote.example/api/aircraft");
  assert.equal(badStart, false);
  assert.equal(feed.status, "ERROR");

  // Valid Worker JSON payload with good + bad (empty/out-of-range/Null-Island) records
  let latest;
  feed.subscribe(snap => { latest = snap; });
  fetchHandler = async () => ({
    ok: true,
    json: async () => ({
      status: "LIVE",
      source: "OpenSky Network",
      fetchedAt: "2026-12-26T15:00:00.000Z",
      aircraft: [
        { icao24: "a1b2c3", callsign: "AIC101", originCountry: "India", latitude: 28.55, longitude: 77.1, altitudeM: 10500, headingDeg: 295, velocityMs: 240 },
        { icao24: "bad001", callsign: "NULLIS", latitude: 0, longitude: 0 },
        { icao24: "bad002", callsign: "EMPTY", latitude: "", longitude: " " },
        { icao24: "bad003", callsign: "OOB", latitude: 95, longitude: 10 }
      ]
    })
  });
  const okStart = feed.start("https://worker.example/api/aircraft");
  assert.equal(okStart, true);
  await new Promise(r => setTimeout(r, 10));
  assert.equal(latest.status, "LIVE");
  assert.equal(latest.count, 1, "Only valid bounded non-(0,0) aircraft should survive");
  assert.equal(latest.aircraft[0].callsign, "AIC101");
  assert.equal(latest.source, "OpenSky Network");

  // Stop aborts in-flight fetch and clears interval
  let neverResolve;
  fetchHandler = (_url, init) => new Promise((_res, rej) => {
    init.signal.addEventListener("abort", () => {
      const e = new Error("aborted");
      e.name = "AbortError";
      rej(e);
    });
    neverResolve = true;
  });
  feed.start("http://localhost:8787/api/aircraft");
  assert.equal(neverResolve, true);
  assert.equal(lastSignal.aborted, false);
  feed.stop(true);
  assert.equal(lastSignal.aborted, true, "Stopping aircraft feed must abort in-flight request");
  assert.ok(clearedIntervals > 0);
  assert.equal(feed.status, "DISCONNECTED");
  assert.equal(feed.aircraft.length, 0);

  // Provider HTTP 503 emits honest ERROR status
  fetchHandler = async () => ({ ok: false, status: 503 });
  feed.start("https://worker.example/api/aircraft");
  await new Promise(r => setTimeout(r, 10));
  assert.equal(latest.status, "ERROR");
  assert.match(latest.error, /503/);
  assert.equal(latest.count, 0);
  feed.stop(true);
}

// ---------------------------------------------------------------------------
// 4. Cloudflare Worker live-api.js: CORS, caching, 429, bounds, 404, timeout
// ---------------------------------------------------------------------------
async function testLiveApiWorker() {
  const source = fs.readFileSync("workers/live-api.js", "utf8").replace(
    "export default {",
    "const worker = {"
  ) + "\nglobalThis.__worker = worker;";

  function makeWorker(upstreamFetch) {
    const store = new Map();
    const pending = [];
    const cache = {
      async match(req) {
        const stored = store.get(req.url);
        return stored ? stored.clone() : null;
      },
      async put(req, res) {
        store.set(req.url, res.clone());
        return true;
      }
    };
    const context = {
      Request,
      Response,
      Headers,
      URL,
      Date,
      Number,
      Array,
      Boolean,
      String,
      JSON,
      TextDecoder,
      Uint8Array,
      ReadableStream,
      AbortController,
      setTimeout,
      clearTimeout,
      fetch: upstreamFetch,
      caches: { default: cache }
    };
    vm.runInNewContext(source, context);
    return {
      worker: context.__worker,
      ctx: { waitUntil(p) { pending.push(p); } },
      pending
    };
  }

  // OPTIONS preflight
  const corsHarness = makeWorker(async () => { throw new Error("should not fetch"); });
  const preflight = await corsHarness.worker.fetch(
    new Request("https://worker.example/api/aircraft", { method: "OPTIONS" }),
    {},
    corsHarness.ctx
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
  assert.match(preflight.headers.get("access-control-allow-methods"), /GET/);

  // 404 must send no-store
  const notFound = await corsHarness.worker.fetch(
    new Request("https://worker.example/api/other"),
    {},
    corsHarness.ctx
  );
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get("cache-control"), "no-store");

  // Valid response filters Null Island / out-of-range and serves cache HIT on 2nd call
  let upstreamCalls = 0;
  const liveHarness = makeWorker(async () => {
    upstreamCalls++;
    return new Response(JSON.stringify({
      time: 1735225200,
      states: [
        ["abc123", "BAW117 ", "United Kingdom", 0, 1735225200, -0.45, 51.47, 10200, false, 230, 270, 0],
        ["bad000", "ZERO", "Nowhere", 0, 1735225200, 0, 0, 0, true, 0, 0, 0],
        ["bad999", "OOB", "Nowhere", 0, 1735225200, 200, 95, 0, false, 0, 0, 0],
        "not-an-array"
      ]
    }), { status: 200 });
  });
  const miss = await liveHarness.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    liveHarness.ctx
  );
  await Promise.all(liveHarness.pending);
  assert.equal(miss.status, 200);
  assert.equal(miss.headers.get("x-pipeweb-cache"), "MISS");
  assert.equal(miss.headers.get("access-control-allow-origin"), "*");
  const missBody = await miss.json();
  assert.equal(missBody.count, 1);
  assert.equal(missBody.aircraft[0].callsign, "BAW117");

  const hit = await liveHarness.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    liveHarness.ctx
  );
  assert.equal(hit.status, 200);
  assert.equal(hit.headers.get("x-pipeweb-cache"), "HIT");
  assert.equal(upstreamCalls, 1, "Second request must be served from Worker edge cache");

  // 429 rate-limit translates to 503 with retry-after and no-store
  const rlHarness = makeWorker(async () => new Response("rate limited", { status: 429, headers: { "retry-after": "120" } }));
  const rlRes = await rlHarness.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    rlHarness.ctx
  );
  assert.equal(rlRes.status, 503);
  assert.equal(rlRes.headers.get("cache-control"), "no-store");
  assert.equal(rlRes.headers.get("retry-after"), "120");
  const rlBody = await rlRes.json();
  assert.equal(rlBody.status, "OFFLINE");
}

// ---------------------------------------------------------------------------
// 5. UI wiring & wrangler.toml checks
// ---------------------------------------------------------------------------
function testUiAndDeploymentArtifacts() {
  const html = fs.readFileSync("index.html", "utf8");
  const landing = fs.readFileSync("src/ui/landing.js", "utf8");
  const flow = fs.readFileSync("flow-explorer.js", "utf8");
  const wrangler = fs.readFileSync("workers/wrangler.toml", "utf8");

  assert.match(html, /id="settingsPopover"/);
  assert.match(html, /id="aircraftApiInput"/);
  assert.match(html, /id="vesselsApiInput"/);
  assert.match(html, /id="saveEndpointsBtn"/);
  assert.match(html, /id="resetEndpointsBtn"/);
  assert.match(html, /id="liveFeedBadge"/);
  assert.match(html, /id="seaAisToggle"/);
  assert.match(html, /id="flowAisToggle"/);
  assert.match(html, /src="src\/feeds\/aircraft\.js"/);

  assert.match(landing, /overpass\.kumi\.systems\/api\/interpreter/);
  assert.match(landing, /PipeWebAircraft/);
  assert.match(landing, /PipeWebMaritime/);
  assert.match(landing, /Live aircraft \(/);
  assert.match(landing, /Feed offline — showing static\/illustrative context/);

  assert.match(flow, /Feed offline — showing static\/illustrative context/);
  assert.match(flow, /flowAisToggle/);

  assert.match(wrangler, /main\s*=\s*"live-api\.js"/);
}

(async () => {
  await testOverpassCacheAndFallback();
  testConfigValidationAndStorage();
  await testAircraftFeed();
  await testLiveApiWorker();
  testUiAndDeploymentArtifacts();
  console.log("Live data upgrade tests passed: Overpass cache/failover, config validation, aircraft feed, Worker API, and UI wiring.");
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
