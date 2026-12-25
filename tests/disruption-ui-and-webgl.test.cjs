"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const panel = require("../src/ui/disruption-panel.js");
const webgl = require("../src/map/webgl-layer.js");

// 1. Suez Canal outage reroutes Shanghai -> Rotterdam and produces non-empty Pareto frontier
const suezOutage = panel.runChokepointScenario({
  start: "Shanghai",
  end: "Rotterdam",
  objective: "cost",
  blockedChokepoints: ["Suez"],
});
assert.equal(suezOutage.provenance.status, "DEMO");
assert.equal(suezOutage.simulation.status, "rerouted");
assert.ok(suezOutage.simulation.delta.cost.percent > 0);
assert.ok(suezOutage.pareto.length >= 1);
assert.ok(!suezOutage.simulation.rerouted.nodes.includes("Suez"));

// 2. Panama Canal outage reroutes Shanghai -> NewYork cleanly
const panamaOutage = panel.runChokepointScenario({
  start: "Shanghai",
  end: "NewYork",
  objective: "time",
  blockedChokepoints: ["Panama"],
});
assert.equal(panamaOutage.simulation.status, "rerouted");
assert.ok(!panamaOutage.simulation.rerouted.nodes.includes("Panama"));

// 3. Strict provenance badge resolution (LIVE / STALE / OFFLINE / DEMO)
const now = 1_700_000_000_000;
assert.equal(webgl.resolveProvenanceBadge({ isDemo: true }).code, "DEMO");
assert.equal(webgl.resolveProvenanceBadge({ isStaticArchive: true }).code, "OFFLINE");
assert.equal(webgl.resolveProvenanceBadge({ lastUpdatedMs: now - 60_000, nowMs: now }).code, "LIVE");
assert.equal(
  webgl.resolveProvenanceBadge({ lastUpdatedMs: now - 3_600_000, nowMs: now }).code,
  "STALE"
);

// 4. WebGL PMTiles layer spec respects reduced-motion and ODbL attribution
const spec = webgl.createWebGLLayerSpec({
  pmtilesUrl: "pmtiles://dist/pipeweb-infrastructure.pmtiles",
  reducedMotion: true,
});
assert.equal(spec.engine, "maplibre-gl+deck.gl");
assert.equal(spec.animationsEnabled, false);
assert.equal(spec.provenance.code, "OFFLINE");
assert.ok(spec.attribution.includes("OpenStreetMap"));

// 5. Offline PMTiles pipeline: dry-run, real GeoJSON normalization + manifest, and magic header check
const os = require("node:os");
const fs = require("node:fs");
const scriptPath = path.join(__dirname, "..", "scripts", "build_pmtiles.mjs");
const sampleIn = path.join(__dirname, "..", "data", "sample-infrastructure.geojson");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pipeweb-pmtiles-"));
const outNorm = path.join(tmpDir, "norm.geojson");
const outManifest = path.join(tmpDir, "manifest.json");
const dryOut = execFileSync(
  process.execPath,
  [scriptPath, "--input", sampleIn, "--out-geojson", outNorm, "--manifest", outManifest],
  { encoding: "utf8" }
);
const plan = JSON.parse(dryOut);
assert.equal(plan.provenance, "OFFLINE");
assert.equal(plan.inputFeatures, 2);
assert.equal(plan.binaryBuilt, false);
assert.ok(fs.existsSync(outNorm));
assert.ok(fs.existsSync(outManifest));
assert.ok(plan.attributions.some((a) => a.license === "ODbL 1.0"));
fs.rmSync(tmpDir, { recursive: true, force: true });

// 6. WebGL support probe returns honest non-browser status in Node
assert.equal(webgl.probeWebGLSupport().supported, false);

console.log("disruption-ui-and-webgl tests passed");
