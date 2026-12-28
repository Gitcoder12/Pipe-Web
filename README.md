# PipeWeb Gamma

**Global geospatial network intelligence, chokepoint disruption simulation, and multi-objective Pareto routing.**

**Live GitHub Pages showcase:** https://gitcoder12.github.io/Pipe-Web/

PipeWeb Gamma explores interconnected transport and resource networks, compares candidate routes across **time, distance, cost, and energy**, simulates major maritime/rail chokepoint outages, and enforces explicit data provenance (`LIVE`, `STALE`, `OFFLINE`, `DEMO`) so static or schematic layers are never misrepresented as live telemetry.

---

## Start here: understand the map before exploring

The landing map and the route-planning lab answer different questions:

- **Landing map:** a global overview. The animated ribbons are schematic examples, not observed vehicle movement.
- **Layer controls:** select one network at a time; do not interpret a selected layer as proof of live coverage.
- **Route planner:** use this when you have a specific origin, destination and optimization objective.
- **Disruption simulator:** use this to test hypothetical chokepoint closures and compare modeled alternatives.

**Data truth:** only provider-backed observations can be described as live. Static geometry is offline context; schematic corridors are demo data. If a source is unavailable or stale, treat it as unavailable—not as zero traffic or a real-time route.

## Architecture Overview

```mermaid
flowchart LR
    UI["Interactive 2D Map (Leaflet) & Chokepoint Lab (index.html)"] --> DISR["Disruption & Pareto Engine (src/routing/disruption.js)"]
    UI --> WORKER["Web Worker Router (workers/path-worker.js)"]
    UI --> OSM["Bounded Overpass & Cache (src/osm/overpass.js, cache.js)"]
    UI --> FEEDS["Maritime AIS / Recorder (src/feeds/maritime.js, recorder.js)"]
    PM["Offline PMTiles Pipeline (scripts/build_pmtiles.mjs)"] --> WEBGL["WebGL Layer Spec (src/map/webgl-layer.js — MapLibre GL + deck.gl)"]
```

## Core Capabilities

- **Interactive Chokepoint Disruption & Pareto Lab (`#disruption-lab`, `src/routing/disruption.js`, `src/ui/disruption-panel.js`):**
  - Block major global chokepoints (**Suez Canal**, **Panama Canal**, **Strait of Malacca**, **Strait of Hormuz**) and immediately inspect rerouted corridors, exact `%` deltas across time/distance/cost/energy, and the non-dominated Pareto frontier.
- **2D Map & Animated Flow Ribbons (`Leaflet` + `Leaflet.bezier` v2.1.0):**
  - Renders hub-to-hub corridor examples as animated 2D Bézier ribbons (with `prefers-reduced-motion` support). Ribbons are strictly **schematic/illustrative** (`not live traffic`), separate from viewport-bounded OpenStreetMap Overpass geometry.
- **Multi-Objective Route Planner (`app.js`, `workers/path-worker.js`):**
  - Optimizes by fastest time, shortest distance, lowest cost, or lowest energy, with GeoJSON/GPX network import and viewport-bounded OpenStreetMap road loading.
- **Offline `.pmtiles` + WebGL Scale-Up Pipeline (`scripts/build_pmtiles.mjs`, `src/map/webgl-layer.js`):**
  - Normalizes static OpenStreetMap infrastructure and TeleGeography submarine cable extracts into reproducible `.pmtiles` build plans (avoiding live browser Overpass API rate limits) paired with a `MapLibre GL JS` + `deck.gl` WebGL layer spec supporting `prefers-reduced-motion` and strict `LIVE / STALE / OFFLINE / DEMO` provenance badges.
- **Project Recall Directory (`projects.html`):**
  - Zero-API local search index across ARK Alpha, RepoForge Omega, and PipeWeb Gamma.

## Data Provenance, Licensing & Honest Boundaries

| Dataset / Source | License / Terms | Provenance Mode | Honest Scope & Limits |
|---|---|---|---|
| **OpenStreetMap** (tiles & Overpass roads/rail/pipelines) | [ODbL 1.0](https://www.openstreetmap.org/copyright) — © OpenStreetMap contributors | `OFFLINE` (PMTiles) or viewport-bounded live query | Infrastructure geometry only; not live traffic or verified commercial routing costs |
| **TeleGeography Submarine Cable Map** | CC BY-SA 4.0 | `OFFLINE` (PMTiles ingestion pipeline) | Static cable geometry for offline vector tile builds |
| **OpenSeaFeed / AISStream** (maritime AIS) | Provider terms | `LIVE` / `STALE` (source-dependent) | Regional coverage only; never fabricated when unreachable |
| **OpenSky Network** (aviation) | OpenSky non-commercial terms | Worker-ready / `OFFLINE` by default | Aircraft overlay disabled until an authenticated Worker proxy is configured |
| **Chokepoint Corridor Graph & Schematic Ribbons** | MIT (repository) | `DEMO` | Illustrative corridor weights for disruption & Pareto analysis; not observed freight telemetry |

## Run Locally & Test

Serve the repository over HTTP (rather than `file://`) so Web Workers and ES modules load properly:

```bash
python -m http.server 8000
# Open http://localhost:8000
```

Run the automated Node verification suite:

```bash
node tests/disruption.test.cjs
node tests/disruption-ui-and-webgl.test.cjs
node tests/chaos-fuzz.test.cjs
node scripts/build_pmtiles.mjs --input data/sample-infrastructure.geojson --out-geojson dist/norm.geojson --manifest dist/manifest.json
```

## External Hosting & Binary PMTiles Dependencies

- **Generating binary `.pmtiles` archives:** `scripts/build_pmtiles.mjs --input <geojson> --output dist/pipeweb.pmtiles --execute` invokes external [`tippecanoe`](https://github.com/felt/tippecanoe) (`v2.17+`, not bundled with Node.js) and verifies the resulting `PMTiles\x03` header. If `tippecanoe` is not installed on the build host, the script writes the normalized GeoJSON and SHA-256 manifest and fails closed without fabricating an archive.
- **Hosting binary archives:** Multi-megabyte `.pmtiles` archives require HTTP range-request static hosting (e.g., Cloudflare R2, S3 + CloudFront, or a dedicated CDN) and are intentionally not committed to this GitHub Pages repository.
- **Honest UI fallback:** When no `.pmtiles` URL is configured, `#webglStatusNote` explicitly displays `RENDERER: 2D Leaflet fallback (DEMO) · No .pmtiles archive configured`.

## Tests & Experiments

Verified locally on Node.js 22 (`2026-12-28`):

| Suite / Experiment | Exact Command | Verified Result |
|---|---|---|
| Full Node test suite (13 files) | `node --test tests/*.test.cjs` | **13/13 test suites passed, 0 failed** (`2.65s`) |
| Syntax verification (8 scripts) | `node --check app.js config.js compute-flow.js coverage-gaps.js flow-explorer.js geo-view.js military-data.js world-engine.js` | **8/8 passed** |
| Chaos-fuzz & Pareto routing check | `tests/chaos-fuzz.test.cjs` | **50k segments normalized in 11.69 ms; 400-node disruption + Pareto in 68.4 ms** |
| Large-graph A* worker check | `tests/path-worker.test.cjs` | **100k-node chain optimal path & alternatives passed** |

> All test suites run offline without external live API keys. Live telemetry feeds (`LIVE` / `STALE` / `OFFLINE` / `DEMO`) are validated against deterministic fixtures.

## Documentation & License

- [Interview Demo Walkthrough](docs/INTERVIEW_DEMO.md) · [Live Data Policy](LIVE-DATA.md) · [Failure Log](FAILURE_LOG.md)
- Licensed under [LICENSE](LICENSE). Third-party geospatial datasets retain their respective licenses and attribution requirements.
