"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const disruption = require("../src/routing/disruption.js");
const panel = require("../src/ui/disruption-panel.js");
const webgl = require("../src/map/webgl-layer.js");

// 1. Disconnected graph -> clean status='disconnected', never throws
const disconnected = disruption.simulateDisruption(
  {
    nodes: ["A", "B", "C"],
    edges: [
      { id: "e1", from: "A", to: "B", time: 5, distance: 10, cost: 20, energy: 3 },
      { id: "e2", from: "B", to: "C", time: 5, distance: 10, cost: 20, energy: 3 },
    ],
  },
  { start: "A", end: "C", objective: "time", blockedNodes: ["B"] }
);
assert.equal(disconnected.status, "disconnected");
assert.equal(disconnected.rerouted, null);

// 2. Negative / NaN / Infinity edge weights must be ignored safely (fail closed)
const cursedGraph = {
  nodes: ["S", "X", "T"],
  edges: [
    { id: "neg", from: "S", to: "T", time: -999, distance: NaN, cost: Infinity, energy: -1 },
    { id: "cyc1", from: "S", to: "X", directed: true, time: 2, distance: 10, cost: 5, energy: 2 },
    { id: "cyc2", from: "X", to: "S", directed: true, time: 1, distance: 5, cost: 3, energy: 1 },
    { id: "ok", from: "X", to: "T", time: 3, distance: 15, cost: 8, energy: 4 },
  ],
};
const safeRoute = disruption.shortestPath(cursedGraph, "S", "T", "time", new Set(), new Set());
assert.deepEqual(safeRoute.nodes, ["S", "X", "T"]);
assert.equal(safeRoute.metrics.time, 5);

// 3. XSS escaping in disruption-panel.js neutralizes script tags & quotes
const xss = '<img src=x onerror="alert(1)"> & \'test\'';
const escaped = panel.escapeHtml(xss);
assert.ok(!escaped.includes("<img"));
assert.ok(!escaped.includes('"'));
assert.ok(escaped.includes("&lt;img"));
assert.ok(escaped.includes("&amp;"));

// 4. WebGL spec rejects empty URLs
assert.throws(() => webgl.createWebGLLayerSpec({ pmtilesUrl: "   " }));

// 5. 50,000-segment scale benchmark runs cleanly and fast
const benchScript = path.join(__dirname, "..", "scripts", "benchmark_scale.mjs");
const benchOut = execFileSync(process.execPath, [benchScript], { encoding: "utf8" });
const bench = JSON.parse(benchOut);
assert.equal(bench.segments_normalized, 50_000);
assert.ok(bench.normalize_50k_ms < 5000, `50k normalize too slow: ${bench.normalize_50k_ms}ms`);
assert.ok(bench.pareto_routes >= 1);

console.log(
  `chaos-fuzz tests passed (50k segments normalized in ${bench.normalize_50k_ms}ms, ` +
    `400-node disruption+Pareto in ${bench.disruption_plus_pareto_ms}ms)`
);
