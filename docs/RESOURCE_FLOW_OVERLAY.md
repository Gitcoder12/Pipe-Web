# Pipe-Web resource flow overlay

The map keeps two different data layers separate:

- **Resource points:** bounded OpenStreetMap/Overpass queries for mapped energy,
  water, transport, agriculture and industry features. The visible map refreshes
  these points on viewport changes and periodically while the page is visible.
- **Resource flows:** GeoJSON LineString records with explicit `status=active`
  or `status=stopped`. Active records receive a moving marker; stopped records
  remain visible as stopped links. The overlay reports the supplied source and
  observation timestamp for each route.

## Immediate visual demo

The bundled demo fixture shows two moving example flows and one stopped example.
It is explicitly marked **SIMULATED DEMO** and is not utility telemetry.

## Import measured or operational data

Use a GeoJSON FeatureCollection. Each feature must be a LineString and include
properties such as:

```json
{
  "id": "flow-001",
  "name": "North feeder",
  "resource": "energy",
  "status": "active",
  "value": 42,
  "unit": "MW",
  "source": "Your telemetry system",
  "observed_at": "2026-12-17T12:00:00Z"
}
```

Coordinates follow GeoJSON order: longitude, latitude. Valid statuses are
`active` and `stopped`. Imported files are processed in the browser and are
not uploaded by this overlay.

A moving marker visualizes the supplied status; it does not independently prove
that a physical resource is flowing. Data freshness and trust depend on the
source system and its timestamps. OpenStreetMap infrastructure geometry is not
live flow telemetry.
