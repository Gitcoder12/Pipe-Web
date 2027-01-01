"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const engine = require("../src/routing/resource-flow-engine.js");
const network = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "data", "global-resource-network.json"), "utf8")
);

// 1. Global coverage: all continents & GPUs/hardware + energy + critical minerals + food/water
assert.equal(network.contract, "pipeweb-global-resources-v1");
assert.ok(network.nodes.length >= 10, "expected global coverage across regions");
const categories = new Set(network.resource_catalog.map((r) => r.category));
assert.deepEqual(
  Array.from(categories).sort(),
  ["critical_minerals", "energy", "food_water", "gpus_hardware"]
);
assert.ok(network.almanac_sources.length >= 4, "expected public almanac sources");

// 2. Water-in-pipes Max-Flow & Min-Cut bottleneck detection for GPUs (Taiwan -> India)
const gpuFlow = engine.computeMaxFlowMinCut(network, {
  source: "tw-hsinchu",
  sink: "in-west-south",
  resource: "gpu_advanced_logic",
});
assert.equal(gpuFlow.status, "flowing");
assert.ok(gpuFlow.max_flow > 0, "expected positive GPU flow from Taiwan to India");
assert.ok(gpuFlow.bottleneck_pipes.length >= 1, "expected Min-Cut bottleneck pipes");

// Blocking Taiwan Strait severs Taiwan -> India GPU flow cleanly
const severed = engine.computeMaxFlowMinCut(network, {
  source: "tw-hsinchu",
  sink: "in-west-south",
  resource: "gpu_advanced_logic",
  blockedChokepoints: ["taiwan_strait"],
});
assert.equal(severed.max_flow, 0);
assert.equal(severed.status, "severed");

// 3. Fastest vs. Widest vs. Most Resilient path ranking (India -> Europe)
const ranked = engine.rankResourcePaths(network, {
  source: "in-west-south",
  sink: "eu-rotterdam-eindhoven",
  resource: "crude_oil",
});
assert.ok(ranked.fastest && ranked.widest && ranked.most_resilient);
assert.ok(ranked.fastest.total_days <= ranked.widest.total_days);
assert.equal(ranked.most_resilient.risk_exposure, 0, "IMEC/Cape bypass avoids Suez chokepoint");

// 4. Pipe upgrade recommender unlocks strictly higher Max-Flow when widening a Min-Cut bottleneck
const up = engine.recommendPipeUpgrades(network, {
  source: "tw-hsinchu",
  sink: "in-west-south",
  resource: "gpu_advanced_logic",
});
assert.ok(up.recommendations.length >= 1);
assert.ok(up.recommendations[0].flow_gain > 0, "widening bottleneck pipe must increase max_flow");

// 5. Hardware-Box BOM availability contract
const bom = [
  { name: "AI GPU 3nm Accelerator", quantity: 1 },
  { name: "HBM3E Memory Stack", quantity: 8 },
  { name: "16-Layer ABF PCB Board", quantity: 1 },
  { name: "Copper Vapor Chamber Heatsink", quantity: 1 },
  { name: "Lithium Battery Pack", quantity: 1 },
];
const availNormal = engine.evaluateHardwareBomAvailability(network, bom, {
  destination: "in-west-south",
  blockedChokepoints: [],
});
assert.equal(availNormal.contract, "hardware-box-pipeweb-v1");
assert.equal(availNormal.component_count, 5);
assert.ok(availNormal.overall_availability_score >= 60);

const availStressed = engine.evaluateHardwareBomAvailability(network, bom, {
  destination: "in-west-south",
  blockedChokepoints: ["taiwan_strait", "malacca"],
});
assert.ok(
  availStressed.overall_availability_score < availNormal.overall_availability_score,
  "blocking Taiwan Strait + Malacca must lower hardware availability score"
);

// 7. Strategic storage reserves & disruption loss/damage + crisis prevention engine
for (const node of network.nodes) {
  assert.ok(Array.isArray(node.storage_reserves) && node.storage_reserves.length >= 1, `missing storage_reserves on ${node.id}`);
  assert.ok(node.loss_and_damage && Array.isArray(node.loss_and_damage.prevention_measures), `missing loss_and_damage on ${node.id}`);
}
const hormuzLoss = engine.computeDisruptionLossDamage(network, {
  source: "me-gulf-hormuz",
  sink: "in-west-south",
  resource: "crude_oil",
  blockedChokepoints: ["hormuz"],
});
assert.ok(hormuzLoss.flow_loss_pct > 0, "Hormuz outage must report crude oil flow loss %");
assert.ok(hormuzLoss.destination_min_cover_days >= 50, "India ISPRL/grain reserve buffer must be populated");
assert.ok(hormuzLoss.prevention_measures.length >= 2, "must include crisis prevention actions");

// 8. 18 hubs, 26+ resources, Data-Center-Planner bridge & Silk Road strategic route comparison
assert.ok(network.nodes.length >= 18, "expected at least 18 global hubs");
assert.ok(network.resource_catalog.length >= 26, "expected at least 26 strategic resource classes");
const dcIndia = engine.evaluateDataCenterSite(network, "in-west-south", { blockedChokepoints: [] });
assert.equal(dcIndia.contract, "data-center-planner-pipeweb-v1");
assert.ok(dcIndia.composite_score > 0 && dcIndia.composite_score <= 100);
const strategicRoutes = engine.compareStrategicRoutes(network);
assert.ok(strategicRoutes.some((r) => r.id === "silk_road_land"), "must include Ancient Land Silk Road");
assert.ok(strategicRoutes.some((r) => r.id === "imec"), "must include modern IMEC corridor");
assert.ok(strategicRoutes.some((r) => r.id === "instc"), "must include modern INSTC corridor");
assert.ok(Array.isArray(network.oil_rigs) && network.oil_rigs.length >= 12, "must include 12 global oil & gas rig clusters");

console.log("Pipe-Web global resource, GPU, oil rigs, storage reserves, crisis loss, Data-Center & Silk Road tests passed.");
