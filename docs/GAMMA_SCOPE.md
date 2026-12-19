# Pipe-Web Gamma 1.0 — Scope and Release Gates

**Working branch:** `unified` (release candidate not cut)  
**Latest verified unified commit:** `4f5df8af926b58fdf958ce024260795c7df37040`  
**Status:** map MVP and source provenance are implemented; full browser and authoritative data gates remain open.

## What is implemented

- A minimalist 2D Leaflet map with a neutral London demo center; browser geolocation is requested only after the user selects **My area**.
- A bounded 4 km OpenStreetMap Overpass query, viewport/zoom gating, abort of superseded requests, and explicit loading/error/empty states.
- Local density clusters use approximately 1 km ground-distance grid cells with latitude-adjusted longitude width; they count mapped points only and are not a capacity or output heatmap.
- Eight resource categories: energy, water, transport, industry, digital, forestry, minerals, and agriculture.
- Source points with OpenStreetMap element links, ODbL-1.0 license, retrieval timestamps, and explicit `operationalStatus: unknown`, `capacity: null`, and `actualFlow: null`.
- Local density clusters count mapped points only; they do not imply capacity, production, utilization, or demand.
- Cached points are visually muted and explicitly labelled stale during refresh or after provider failure.
- Directional arrows are wired into fallback world-flow rendering and the selected geographic route; reduced-motion/fallback paths use static markers.
- Public demo location is neutral; no maintainer-specific neighborhood is embedded in the app.

## What the map does not claim

- OpenStreetMap is a facility-presence source, not a live utility or industrial telemetry feed.
- A mapped point does not prove a facility is active, its capacity, current output, or utilization.
- A missing point is not proof that a resource or facility does not exist.
- Overpass results are bounded and may be incomplete or unavailable; the map does not claim a global exhaustive inventory.
- Density circles are local point-count clusters, not a measured heatmap of energy, water, production, or economic activity.

## Latest verification

- **Unified commit:** `4f5df8af926b58fdf958ce024260795c7df37040`.
- **Pipe-Web checks:** [50211752547](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50211752547) — success.
- Node checks cover resource classification, coordinate normalization, deduplication, density counts, source metadata, timestamp validation, strategy-map documentation boundaries, and flow-arrow geometry/integration.
- The arrow integration tests execute the actual geo-view controller with mocked Leaflet; this is not a full visual browser test.
- The strategy-map test verifies source-point classification, invalid-coordinate rejection, deduplication, provenance, neutral demo center, and point-count density semantics.

## Remaining Gamma release gates

1. **Real browser verification:** run a headless browser against the actual page and Leaflet to verify map initialization, zoom/pan, filter controls, refresh, loading/empty/error states, geolocation permission, popups, and arrow direction at multiple bearings.
2. **Authoritative capacity/flow data:** integrate at least one well-scoped authoritative dataset per selected resource type (for example, official electricity capacity/generation or reservoir/storage data), with source, license, unit, timestamp, coverage, and metric type.
3. **Data freshness and coverage:** surface provider response limits, incomplete result sets, stale age, and coverage boundaries; never convert missing values to zero.
4. **Density/heat layer:** decide whether the current local grid-cell point clusters are sufficient or whether a true heat/hex aggregation is required; keep counts separate from measured values.
5. **Clean deployment:** verify the documented static-site build/deploy path from a clean checkout and test a mobile viewport.
6. **Release packaging:** update release identity only after the above gates pass on one exact candidate commit.

## Stop line

Gamma 1.0 may ship as a source-aware local infrastructure explorer only when the browser workflow and clean deployment pass. If authoritative capacity/flow datasets are not available, keep those fields explicitly unknown and describe the product as mapped infrastructure presence—not a live resource-flow intelligence platform.
