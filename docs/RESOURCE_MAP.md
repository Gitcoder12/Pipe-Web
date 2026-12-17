# Minimal resource map

A compact category selector plots only source-backed OpenStreetMap features
inside the current viewport: Energy, Water, Transport, Agriculture and Industry.

- Queries require zoom level 7 and a viewport no wider/taller than four degrees.
- Requests are debounced and superseded requests are aborted.
- Popups identify OpenStreetMap as the source.
- No capacity, production, demand, availability or heat score is inferred.
- This first slice uses OSM point/way-centre features; density and resource
  notes are deferred until source coverage and semantics are validated.

OpenStreetMap data is © OpenStreetMap contributors and subject to ODbL.
