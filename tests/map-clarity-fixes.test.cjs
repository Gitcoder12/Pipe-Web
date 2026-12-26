"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("styles.css", "utf8");
const landing = fs.readFileSync("src/ui/landing.js", "utf8");
const geo = fs.readFileSync("geo-view.js", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const flow = fs.readFileSync("flow-explorer.js", "utf8");
const worldEngine = fs.readFileSync("world-engine.js", "utf8");
const worldCss = fs.readFileSync("world-engine.css", "utf8");
const coverageSrc = fs.readFileSync("coverage-gaps.js", "utf8");

// 1. Syntax validation for world-engine.js and flow-explorer.js
for (const file of ["world-engine.js", "flow-explorer.js", "src/ui/landing.js", "geo-view.js", "app.js", "coverage-gaps.js"]) {
  execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
}
assert.doesNotMatch(worldEngine, /\\n\$\("worldMap"\)/, "world-engine.js must not contain literal \\n syntax error");

// 2. Hash route coverage & workspace navigation
const expectedHashes = [
  "#live-flows",
  "#intelligence",
  "#route-planner",
  "#/route-planner",
  "#disruption-lab",
  "#worldEngine",
  "#compute-flow",
  "#military-data",
  "#route-gaps",
  "#/corridors",
  "#/bottlenecks",
  "#/sankey",
  "#/statistics",
];
for (const hash of expectedHashes) {
  assert.ok(landing.includes(`"${hash}"`), `Missing hash route in src/ui/landing.js: ${hash}`);
}
assert.match(html, /href="#\/"[^>]*>← Global Map</, "Legacy workspace header must include ← Global Map link");
assert.match(html, /href="#\/sankey">Trade flow map</, "Landing menu must label #/sankey as Trade flow map");
assert.match(html, /href="#worldEngine">/, "Landing menu must link to #worldEngine");

// 3. Geography fixes: Barcelona, Panama–Americas, Pacific antimeridian unwrapping, Overpass zoom 7+
assert.ok(landing.includes("[41.39,2.17]"), "Barcelona must use [41.39, 2.17]");
assert.ok(!landing.includes("[36.8,3.1]"), "Algiers coordinate [36.8, 3.1] must not be used for Barcelona");
assert.ok(landing.includes("Panama–Americas corridor"), "NY->Panama->LA route must be named Panama–Americas corridor");
assert.ok(!landing.includes("North Pacific corridor"), "Misnamed North Pacific corridor must be removed");
assert.ok(landing.includes("[34,241.8]"), "Transpacific LA->Tokyo route must use unwrapped Pacific longitude");
assert.match(landing, /function unwrapSegment\(/, "landing.js must unwrap antimeridian segments");
assert.match(geo, /function unwrapSegment\(/, "geo-view.js must unwrap antimeridian segments (LA↔Tokyo, Busan↔LA)");
assert.match(landing, /OSM_MIN_ZOOM=7/, "Overpass auto-load zoom threshold must be 7+");
assert.match(landing, /L\.control\.zoom\(\{position:"topright"\}\)/, "Zoom control must move off bottom-right overlay");
assert.match(landing, /Illustrative corridor/, "Waypoint tooltips must indicate Illustrative corridor");

// 4. Coverage gaps root ID & accurate haversine distance (GeoJSON [lon, lat])
assert.match(coverageSrc, /getElementById\("route-gaps"\)/, "coverage-gaps.js must target #route-gaps");
assert.doesNotMatch(coverageSrc, /getElementById\("routeGaps"\)/);
const coverage = require("../coverage-gaps.js");
// 1 degree of latitude at 60N (0,60 -> 0,61) is ~111.19 km
const oneDegLat = coverage.distance([0, 60], [0, 61]);
assert.ok(Math.abs(oneDegLat - 111.195) < 0.5, `Expected ~111.2 km for 1° lat, got ${oneDegLat}`);
// 1 degree of longitude at 60N (0,60 -> 1,60) is ~55.60 km (cos(60°) = 0.5)
const oneDegLonAt60 = coverage.distance([0, 60], [1, 60]);
assert.ok(Math.abs(oneDegLonAt60 - 55.6) < 0.5, `Expected ~55.6 km for 1° lon at 60°N, got ${oneDegLonAt60}`);
// End-to-end coverage gap run
const gapResult = coverage.run({
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[0, 60], [0, 60.02]] } },
    { type: "Feature", properties: { name: "Remote Village", role: "demand" }, geometry: { type: "Point", coordinates: [0, 61] } },
    { type: "Feature", properties: { name: "Near Clinic", role: "demand" }, geometry: { type: "Point", coordinates: [0, 60.01] } },
  ],
}, 5);
assert.equal(gapResult.gaps.length, 1);
assert.equal(gapResult.gaps[0].name, "Remote Village");
assert.ok(gapResult.gaps[0].distance > 105 && gapResult.gaps[0].distance < 112);

// 5. Route Planner legend CSS/DOM integrity, Flow Explorer XSS & lazy AIS, World Engine DOM/CSS, cleanup
assert.match(css, /\.map-legend \.legend-line\{[^}]*background:var\(--fast\)/, "Route Planner .legend-line must be scoped to .map-legend");
assert.match(css, /\.map-legend \.legend-line\.rank-medium\{background:var\(--medium\)\}/);
assert.match(css, /\.map-legend \.legend-line\.rank-slow\{background:var\(--slow\)\}/);
assert.match(css, /\.flow-legend \.legend-line\{/, "Landing .legend-line must be scoped to .flow-legend so it does not clobber Route Planner");
assert.doesNotMatch(css, /\.network-strip\{display:none\}/, ".network-strip must be visible");
assert.match(css, /\.layer-sheet:not\(\[hidden\]\)\{display:block\}/, "Mobile layer sheet must respect [hidden]");
assert.match(html, /id="worldSelectedRole"/, "World Engine inspector must contain #worldSelectedRole");
assert.match(worldCss, /\.world-toolbar button\{/, "World Engine toolbar buttons must all be styled");
assert.match(app, /svg\.pauseAnimations\(\)/, "PAUSE FLOW must call pauseAnimations() on the SVG element");
assert.doesNotMatch(app, /a\.pauseAnimations\(\)/, "Must not call pauseAnimations() on <animateMotion>");
assert.doesNotMatch(app, /3D Globe/, "Stale 3D Globe text must be removed from app.js");
assert.doesNotMatch(app, /function highlightSelected\(/, "Dead highlightSelected() must be removed");
assert.doesNotMatch(landing, /function labelIcon\(/, "Dead labelIcon() must be removed");
assert.match(flow, /esc\(r\.partnerDesc/, "flow-explorer.js must escape r.partnerDesc in tooltips");
assert.match(flow, /isWorkspaceVisible\(/, "flow-explorer.js must guard AIS connect behind workspace visibility");
assert.doesNotMatch(html, /topojson-client/, "Unused topojson-client script must be removed");
assert.doesNotMatch(html, /id="earthBackdrop"/, "Dead #earthBackdrop must be removed");
assert.doesNotMatch(css, /\.earth-hud/, "Dead .earth-hud CSS must be removed");
assert.match(html, /id="geoEmptyState"/, "2D Map empty-state overlay must exist in index.html");
assert.match(html, /id="flowRibbonLabel"/, "Landing legend must have dynamic active layer label");
assert.match(html, /id="flowOsmLegend"/, "Landing legend must have OSM ways legend item");

console.log("Map clarity & fixes tests passed.");
