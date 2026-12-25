#!/usr/bin/env node
/**
 * Pipe-Web 50,000-Segment Scale & Corridor Routing Benchmark (Carmack + LTT lens).
 *
 * Benchmarks:
 * 1. Normalizing 50,000 synthetic infrastructure GeoJSON segments via build_pmtiles.mjs
 * 2. Building WebGL MapLibre+deck.gl layer spec for 50,000+ segments
 * 3. Running multi-objective disruption & Pareto frontier search on a 500-node grid corridor
 */

import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import { normalizeGeoJsonCollection } from "./build_pmtiles.mjs";

const require = createRequire(import.meta.url);
const disruption = require("../src/routing/disruption.js");
const webgl = require("../src/map/webgl-layer.js");

export function runScaleBenchmark({ segmentCount = 50_000, corridorNodes = 400 } = {}) {
  // 1. 50,000-segment GeoJSON normalization latency
  const features = new Array(segmentCount);
  for (let i = 0; i < segmentCount; i++) {
    features[i] = {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [(i % 360) - 180, ((i * 7) % 140) - 70],
          [((i + 1) % 360) - 180, (((i + 1) * 7) % 140) - 70],
        ],
      },
      properties: { mode: i % 2 === 0 ? "sea" : "road" },
    };
  }
  const t0 = performance.now();
  const normalized = normalizeGeoJsonCollection(
    { type: "FeatureCollection", features },
    "synthetic-benchmark"
  );
  const normalizeMs = Number((performance.now() - t0).toFixed(2));

  // 2. WebGL layer spec creation
  const t1 = performance.now();
  const spec = webgl.createWebGLLayerSpec({
    pmtilesUrl: "pmtiles://dist/global-50k.pmtiles",
    maxSegments: segmentCount,
    reducedMotion: false,
  });
  const specMs = Number((performance.now() - t1).toFixed(2));

  // 3. Corridor graph disruption + Pareto search
  const nodes = [];
  const edges = [];
  for (let i = 0; i < corridorNodes; i++) {
    nodes.push(`N${i}`);
    if (i > 0) {
      edges.push({
        id: `main-${i}`,
        from: `N${i - 1}`,
        to: `N${i}`,
        mode: "maritime",
        time: 1 + (i % 3),
        distance: 100 + (i % 20),
        cost: 50 + (i % 10),
        energy: 30 + (i % 7),
      });
    }
    if (i >= 2 && i % 4 === 0) {
      edges.push({
        id: `bypass-${i}`,
        from: `N${i - 2}`,
        to: `N${i}`,
        mode: "rail",
        time: 1.5,
        distance: 230,
        cost: 160,
        energy: 75,
      });
    }
  }
  const graph = { nodes, edges };
  const t2 = performance.now();
  const sim = disruption.simulateDisruption(graph, {
    start: "N0",
    end: `N${corridorNodes - 1}`,
    objective: "time",
    blockedNodes: [`N${Math.floor(corridorNodes / 2) - 1}`],
  });
  const pareto = disruption.computeParetoFrontier(graph, {
    start: "N0",
    end: `N${corridorNodes - 1}`,
  });
  const routeMs = Number((performance.now() - t2).toFixed(2));

  return {
    benchmark: "pipeweb_scale_v1",
    segments_normalized: normalized.features.length,
    normalize_50k_ms: normalizeMs,
    webgl_spec_ms: specMs,
    webgl_max_segments: spec.maxSegments,
    corridor_nodes: corridorNodes,
    corridor_edges: edges.length,
    disruption_status: sim.status,
    pareto_routes: pareto.length,
    disruption_plus_pareto_ms: routeMs,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("benchmark_scale.mjs")) {
  console.log(JSON.stringify(runScaleBenchmark(), null, 2));
}
