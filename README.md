# PipeWeb Gamma

[Changelog](CHANGELOG.md) · [Gamma 1.0 scope](docs/GAMMA_SCOPE.md)

**Global path and movement intelligence.** Explore connected networks, inspect geographic data, and compare candidate paths by time, distance, cost, or energy.

## 2D map and online geographic data

PipeWeb Gamma uses Leaflet as its map engine. The map-first landing page opens directly into a 2D world map using OpenStreetMap tiles. External datasets load at runtime; availability depends on the network, provider uptime, CORS policy, and usage limits.

| Dataset | Source | Current use |
|---|---|---|
| Base map tiles | [OpenStreetMap tile service](https://tile.openstreetmap.org/) | Global 2D map background |
| Road geometry | [OpenStreetMap via Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | Fetch a bounded area, build a routable road graph, cache locally |
| Vessel positions | [OpenSeaFeed AIS stream](https://openseafeed.com/) | Live ship position observations in the flow explorer when the stream is reachable |

The schematic network view remains available alongside the Leaflet 2D Map and World flows views. PipeWeb Gamma no longer initializes a 3D globe renderer.

## Current landing map data integration

The map-first landing page queries the public OpenStreetMap Overpass API for infrastructure geometry inside the current map viewport:

| Landing layer | Current query | Data meaning |
|---|---|---|
| Sea | Mapped ferry-route ways | Infrastructure/service geometry, not live vessel positions |
| Road | Motorway, trunk, and primary road ways | Mapped road geometry, not live congestion |
| Rail | Railway and narrow-gauge ways | Mapped railway geometry |
| Pipe | Ways tagged as pipelines | Mapped pipeline geometry; coverage may be sparse |
| Air | Not connected on the landing map | No fabricated flight paths |
| Digital | Not connected on the landing map | No fabricated submarine cable or backbone paths |

Queries are viewport-bounded and run after zooming in. Map movement requests the visible area again. Overpass availability, response time, and coverage depend on public infrastructure and service limits. Do not poll aggressively.

This landing-map integration is separate from the AIS layer in the lower flow explorer. The map-first landing page shows mapped infrastructure plus schematic ribbons; it does not display live vessel or aircraft positions. The Overpass timestamp indicates when the query completed; it does not mean the underlying OpenStreetMap edits were made at that time.

## Animated 2D flow ribbons

Global hub-to-hub examples are rendered as animated Bézier ribbons using [Leaflet.bezier](https://github.com/lifeeka/leaflet.bezier) v2.1.0 (MIT; no runtime dependencies beyond Leaflet). Ribbon colour identifies the selected transport layer: maritime, road, air, rail, pipeline, or digital. A small directional token travels along each segment; reduced-motion preferences disable movement.

**Data boundary:** the curated hub-to-hub ribbon examples are schematic/illustrative. Their animation does not mean a vehicle, shipment, or data packet was observed, and ribbon colour is not a fastest/slowest ranking. On supported zoom levels, OpenStreetMap Overpass geometry is drawn separately as mapped infrastructure. Those OSM ways are not live traffic or verified end-to-end routing paths.

## Network coverage and honest status

- **Roads:** geographic OpenStreetMap road graph can be loaded for a searched area in the route planner. Requests are bounded to protect public Overpass services.
- **Ships:** live AIS positions are source-dependent and currently use the provider's default Europe/North Atlantic bounding box.
- **Rail, pipelines, and digital infrastructure:** layer concepts exist, but verified global geometry and live telemetry are not yet fully integrated.
- **Aircraft:** the Worker integration remains in the repository, but the current 2D interface does not render an aircraft-position overlay.
- **Terrain, satellite imagery, global freight volumes, and corridor speeds:** not yet integrated as live analysis datasets.
- **Schematic networks:** illustrative only. Their weights are not real-world measurements.

A public dataset is not automatically live telemetry. PipeWeb Gamma labels source, coverage, date, and limitations rather than presenting estimates or schematic connections as observed movement.

## Local strategy map and resource points

The **Strategy map** view provides a compact, AoE-inspired way to explore mapped facilities and land-use records around a selected map center. It currently queries OpenStreetMap through the public Overpass API within a bounded 4 km radius.

The map groups source-linked records into eight categories: energy, water, transport, industry, digital, forests, mines/quarries, and agriculture. The territory HUD reports mapped-point counts, approximate distance to the nearest mapped point, category coverage, and density clusters calculated from returned records. Select a point to inspect its OpenStreetMap source record.

**Important data boundary:** these are mapped locations, not verified operating facilities, available resources, installed capacity, supply, demand, or live telemetry. Density is a count of returned map records—not resource quantity or economic value. A category with no returned records means no mapped sites were found in that bounded scan, not that the resource is absent.

The default view uses a neutral demonstration area. Browser geolocation is requested only after the user selects **My area**. Provider responses may be incomplete, stale, delayed, or unavailable; errors are shown without substituting invented points.

See [docs/STRATEGY_MAP.md](docs/STRATEGY_MAP.md) and [docs/GAMMA_SCOPE.md](docs/GAMMA_SCOPE.md) for implementation details and release gates.

## Route optimization

The route planner supports:

- Fastest-time, shortest-distance, lowest-cost, and lowest-energy objectives
- Alternative paths and optional congestion penalties
- GeoJSON and GPX network import
- OpenStreetMap road graph loading for a selected area
- A Web Worker for path search so larger graphs do not block the interface

For imported OSM roads, distance is calculated from geographic coordinates. Time and cost values are estimates derived from available road tags and configured assumptions; they are not measured traffic or commercial costs.

## Run

This repository is a browser-based application. Serve the repository root over HTTP (rather than opening `index.html` as a local file) so scripts, workers, and browser data APIs can load correctly.

For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Interview demo

See [docs/INTERVIEW_DEMO.md](docs/INTERVIEW_DEMO.md) for a 90-second product walkthrough, route-planning demo steps, data provenance boundaries, and interview questions.

## Data attribution

- OpenStreetMap data is © OpenStreetMap contributors and is available under the Open Database License (ODbL).
- AIS and aircraft data remain subject to their respective provider terms and coverage limitations.

## Development priorities

1. Keep the Leaflet 2D map reliable and retain the schematic view as a fallback.
2. Make every visible layer load a named, documented source or clearly show that it is unavailable.
3. Add rail, pipeline, waterways, terrain, and satellite sources with explicit geographic coverage.
4. Add source timestamps, freshness indicators, and provenance to every dataset.
5. Validate route weights against real measurements before making performance claims.

## License

See [LICENSE](LICENSE). Third-party datasets retain their own licenses and attribution requirements.

---

## Repository navigation

[Alphabetical file index](FILE_INDEX.md)

---

## Comparison with established open-source foundations

Pipe-Web combines a geographic interface, public infrastructure geometry, route-objective comparison, and schematic network exploration. It builds on established projects rather than replacing them.

| Project | Established strength | Relationship to Pipe-Web |
|---|---|---|
| [OpenStreetMap](https://github.com/openstreetmap/openstreetmap-website) | Broad collaborative geographic data ecosystem | Supplies mapped geometry; it is not live traffic telemetry |
| [OSRM](https://github.com/Project-OSRM/osrm-backend) | Mature high-performance road routing | A strong road-routing foundation; Pipe-Web's multi-objective planner is an exploratory layer, not a proven performance replacement |
| [Globe.gl](https://github.com/vasturiano/globe.gl) | Dedicated 3D globe visualization | Useful as a visualization reference; Pipe-Web currently uses Leaflet's 2D map and does not ship a 3D globe renderer |

### Differentiation and limits

- **Multi-network exploration:** the product concept spans road, rail, pipeline, maritime, and digital network layers.
- **Multiple route objectives:** fastest-time, shortest-distance, lowest-cost, and lowest-energy comparisons use configured weights and estimates.
- **Data transparency:** mapped geometry, provider observations, estimates, and illustrative ribbons are kept distinct.

OpenStreetMap has far broader geographic coverage, and OSRM has substantially more mature routing infrastructure. Pipe-Web's coverage and live-data availability remain dependent on provider uptime, API limits, geographic completeness, and configuration. This is a scope comparison, not a global-coverage or routing-accuracy benchmark.

Before claiming operational superiority, benchmark route quality and performance against a defined dataset. For every data layer, expose provider, retrieval time, geographic coverage, cache age, confidence, and whether the value is observed or estimated. Never present OSM geometry as live congestion, a bounded AIS feed as global ship coverage, or schematic links as measured infrastructure.

