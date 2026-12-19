"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { addEventListener() {}, textContent: "", disabled: false });
    return elements.get(id);
  },
  querySelectorAll() { return []; }
};
const window = {};
const context = { window, document, navigator: {}, console, setTimeout, clearTimeout };
vm.runInNewContext(fs.readFileSync("src/resources/strategy-map.js", "utf8"), context);
const api = window.PipeWebStrategyMapData;
assert.ok(api, "strategy map exposes pure data helpers");
assert.deepEqual(Array.from(api.defaultCenter), [51.5074, -0.1278], "default map center is a neutral demo area");
assert.doesNotMatch(fs.readFileSync("index.html", "utf8"), /Kukatpally|Hyderabad/);

assert.equal(api.classify({ power: "substation" }), "energy");
assert.equal(api.classify({ amenity: "drinking_water" }), "water");
assert.equal(api.classify({ railway: "station" }), "transport");
assert.equal(api.classify({ landuse: "industrial" }), "industry");
assert.equal(api.classify({ man_made: "communications_tower" }), "digital");
assert.equal(api.classify({ landuse: "forest" }), "forestry");
assert.equal(api.classify({ landuse: "quarry" }), "minerals");
assert.equal(api.classify({ landuse: "farmland" }), "agriculture");
assert.equal(api.classify({ shop: "bakery" }), "other");

const normalized = api.normalize([
  { type: "node", id: 1, lat: 17.49, lon: 78.39, tags: { power: "substation", name: "Grid node" } },
  { type: "node", id: 1, lat: 17.49, lon: 78.39, tags: { power: "substation", name: "Grid node" } },
  { type: "way", id: 2, center: { lat: 17.491, lon: 78.391 }, tags: { railway: "station" } },
  { type: "node", id: 3, lat: 999, lon: 78.4, tags: { amenity: "fuel" } },
  { type: "node", id: 4, tags: { amenity: "fuel" } }
]);
assert.equal(normalized.length, 2, "deduplicates provider IDs and rejects missing/invalid coordinates");
assert.equal(normalized[0].kind, "mapped_infrastructure");
assert.equal(normalized[0].provider, "OpenStreetMap");
assert.equal(normalized[0].license, "ODbL-1.0");
assert.equal(normalized[0].metricType, "mapped_presence");
assert.equal(normalized[0].operationalStatus, "unknown");
assert.equal(normalized[0].capacity, null);
assert.equal(normalized[0].actualFlow, null);
assert.equal(normalized[0].unit, null);
assert.equal(normalized[0].sourceUrl, "https://www.openstreetmap.org/node/1");
const timestamped = api.withRetrievalMetadata(normalized, "2026-12-18T00:00:00.000Z");
assert.equal(timestamped[0].retrievedAt, "2026-12-18T00:00:00.000Z");
assert.equal(timestamped[0].license, "ODbL-1.0");
assert.throws(() => api.withRetrievalMetadata(normalized, "not-a-date"), /valid ISO-compatible timestamp/);

const cells = api.densityCells([
  { lat: 17.4900, lon: 78.3900 },
  { lat: 17.4901, lon: 78.3901 },
  { lat: 17.4902, lon: 78.3902 },
  { lat: 17.510, lon: 78.410 }
]);
assert.equal(cells.length, 1, "only cells with multiple source points are density clusters");
assert.equal(cells[0].count, 3, "density counts source points rather than claiming capacity");


const oneDegree = api.distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 1 });
assert.ok(oneDegree > 111 && oneDegree < 112, "distance uses a geographic great-circle calculation");
const leafletCenterDistance = api.distanceKm({ lat: 0, lng: 1 }, { lat: 0, lon: 0 });
assert.ok(leafletCenterDistance > 111 && leafletCenterDistance < 112, "distance accepts Leaflet lat/lng coordinates");
const stats = api.categoryStats([
  { category: "energy", lat: 17.49, lon: 78.39 },
  { category: "energy", lat: 17.50, lon: 78.40 },
  { category: "transport", lat: 17.49, lon: 78.39 }
], { lat: 17.49, lon: 78.39 });
assert.equal(stats.find(item => item.category === "energy").count, 2);
assert.equal(stats.find(item => item.category === "energy").nearestKm, 0);
assert.equal(stats.find(item => item.category === "water").count, 0, "unmapped categories remain explicit zero-coverage states");
assert.equal(stats.length, 8, "territory inventory covers built and natural resource categories");
assert.match(api.coverageSummary(stats), /Unmapped in this scan: water/);

const completeStats = stats.map(item => ({ ...item, count: 1 }));
assert.match(api.coverageSummary(completeStats), /All eight categories/);
assert.doesNotMatch(api.coverageSummary(completeStats), /five categories/);

// Equal angular distances represent different ground distances at different latitudes.
const equatorialSpread = api.densityCells([
  { lat: 0, lon: -0.169 },
  { lat: 0, lon: -0.157 }
]);
const highLatitudeSpread = api.densityCells([
  { lat: 60, lon: -0.169 },
  { lat: 60, lon: -0.157 }
]);
assert.equal(equatorialSpread.length, 0, "points over 1 km apart at the equator stay in separate cells");
assert.equal(highLatitudeSpread.length, 1, "the same longitude span clusters when its ground distance is shorter");
assert.equal(highLatitudeSpread[0].count, 2);

console.log("strategy-map.test.cjs: all checks passed");
