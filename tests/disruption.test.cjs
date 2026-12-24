"use strict";

const assert = require("node:assert/strict");
const {
  computeParetoFrontier,
  simulateDisruption,
} = require("../src/routing/disruption.js");

const GLOBAL_CORRIDOR_GRAPH = {
  nodes: ["shanghai", "singapore", "suez", "cape", "rotterdam", "rail_hub"],
  edges: [
    { id: "sea-east", from: "shanghai", to: "singapore", mode: "sea", time: 5, distance: 3800, cost: 100, energy: 40 },
    { id: "suez-canal", from: "singapore", to: "suez", mode: "sea", time: 14, distance: 9200, cost: 220, energy: 90 },
    { id: "med-sea", from: "suez", to: "rotterdam", mode: "sea", time: 7, distance: 5900, cost: 130, energy: 55 },
    { id: "cape-route", from: "singapore", to: "cape", mode: "sea", time: 18, distance: 10400, cost: 250, energy: 115 },
    { id: "atlantic-north", from: "cape", to: "rotterdam", mode: "sea", time: 17, distance: 11200, cost: 260, energy: 120 },
    { id: "eurasia-rail-1", from: "shanghai", to: "rail_hub", mode: "rail", time: 6, distance: 5200, cost: 420, energy: 140 },
    { id: "eurasia-rail-2", from: "rail_hub", to: "rotterdam", mode: "rail", time: 8, distance: 5400, cost: 450, energy: 150 },
  ],
};

// 1. Chokepoint disruption (blocking Suez Canal forces reroute via rail or Cape of Good Hope)
const costDisruption = simulateDisruption(GLOBAL_CORRIDOR_GRAPH, {
  start: "shanghai",
  end: "rotterdam",
  objective: "cost",
  blockedEdges: ["suez-canal"],
});
assert.equal(costDisruption.status, "rerouted");
assert.deepEqual(costDisruption.baseline.nodes, ["shanghai", "singapore", "suez", "rotterdam"]);
assert.deepEqual(costDisruption.rerouted.nodes, ["shanghai", "singapore", "cape", "rotterdam"]);
assert.equal(costDisruption.delta.cost.absolute, 160);
assert.equal(costDisruption.delta.time.absolute, 14);
assert.ok(costDisruption.delta.distance.percent > 30);

// 2. Hub/node outage (blocking both singapore and rail_hub disconnects network cleanly)
const disconnected = simulateDisruption(GLOBAL_CORRIDOR_GRAPH, {
  start: "shanghai",
  end: "rotterdam",
  objective: "time",
  blockedNodes: ["singapore", "rail_hub"],
});
assert.equal(disconnected.status, "disconnected");
assert.equal(disconnected.rerouted, null);

// 3. Pareto frontier returns both fast-expensive rail route and slow-cheap sea route
const frontier = computeParetoFrontier(GLOBAL_CORRIDOR_GRAPH, {
  start: "shanghai",
  end: "rotterdam",
});
assert.equal(frontier.length, 2);
const modeSets = frontier.map((r) => r.modes.join(",")).sort();
assert.deepEqual(modeSets, ["rail", "sea"]);

console.log("disruption.test.cjs: all assertions passed");
