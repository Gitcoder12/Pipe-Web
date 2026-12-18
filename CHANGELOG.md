# Changelog

All notable PipeWeb changes are recorded here. Entries describe the working branch and do not imply a published release.

## [Unreleased] — PipeWeb Gamma stabilization

### Added and maintained
- Leaflet-based 2D geographic map with bounded OpenStreetMap/Overpass geometry.
- Route optimization for time, distance, cost, and energy objectives, with alternatives and a Web Worker.
- Schematic network ribbons explicitly distinguished from observed movement.
- Directional arrows with a static fallback and reduced-motion behavior.
- A local strategy map with source-linked mapped facilities across eight categories, a territory HUD, and point-count density clusters.
- Source provenance, retrieval timestamps, explicit unknown capacity/flow values, and stale/error states.

### Data and product boundaries
- OpenStreetMap records indicate mapped presence, not verified operational status, capacity, supply, demand, or live resource flow.
- Density is a count of returned records, not a measured resource heatmap.
- AIS coverage is provider-dependent and bounded; schematic corridors are illustrative.
- Full browser acceptance, authoritative capacity/flow sources, and clean deployment verification remain release gates.

### Release identity
- Gamma 1.0.0 has not been tagged or published.
- See [Gamma 1.0 scope](docs/GAMMA_SCOPE.md) for the exact acceptance gates and stop line.
