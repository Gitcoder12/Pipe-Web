# Resource Intelligence Layer

Status: proposal / implementation specification
Target: `unified`
Scope: discover and visualize documented resource locations and spatial concentrations without presenting estimates as observed facts.

## Product goal

Turn Pipe-Web from a map-and-route explorer into a source-aware geospatial resource discovery tool. Users should be able to answer:

- What resources or infrastructure exist in this area?
- Where are facilities concentrated, and where are the gaps?
- Which transport links connect them?
- How reliable, current, and complete is the evidence?

The feature has two complementary map primitives: **Source Points** (individual, attributable observations or facilities) and **Heat Points** (derived spatial concentration surfaces calculated from eligible source points).

## 1. Source Points

A source point is a geographic record with a stable ID, coordinates, category, source provenance, and confidence metadata. It is not an arbitrary marker.

Minimum schema:

```json
{
  "id": "provider:record-id",
  "category": "port",
  "subcategory": "container_terminal",
  "name": "Example facility",
  "latitude": 0.0,
  "longitude": 0.0,
  "source": {
    "provider": "OpenStreetMap",
    "record_id": "way/123",
    "url": "https://www.openstreetmap.org/",
    "license": "ODbL"
  },
  "observed_at": null,
  "retrieved_at": "ISO-8601 timestamp",
  "data_kind": "mapped_infrastructure",
  "confidence": "source_verified",
  "attributes": {}
}
```

Required rules:
- Validate latitude/longitude bounds and reject invalid or missing coordinates.
- Deduplicate by provider + provider record ID; do not merge unrelated records based only on nearby coordinates.
- Preserve attribution, licence, source URL, retrieval time and provider timestamps.
- Distinguish `live_observation`, `mapped_infrastructure`, `official_statistic`, `derived_estimate` and `illustrative`.
- Never label static mapped facilities as live.
- Missing capacity is unknown, not zero. Do not infer facility capacity from its marker count.

## 2. Heat Points / density surfaces

Heat is a derived view, not a separate source of truth.

MVP calculation:
- Select one category (or a deliberately defined compatible group).
- Count eligible unique source points within a configurable geographic radius / grid cell.
- Normalize by cell area where appropriate so high-latitude and variable-size cells are not misleading.
- Use a documented kernel-density method or hex/bin aggregation; record method, radius, resolution and input dataset version.
- Offer separate modes for **facility density** and **known capacity**. Never blend counts, MW, throughput and population into one unlabeled score.
- Display source count and data freshness for each cell / selected area.
- Provide a clear legend and explain that density is not proof of available supply, utilization, demand or operational status.

Recommended first implementation: hexagonal aggregation at multiple zoom levels. It is easier to explain, test and reproduce than an opaque heat score. Add smooth kernel-density rendering only after the binned result is correct.

## 3. Initial resource categories

Start with categories that have usable, attributable geospatial datasets:

| Category | Initial point types | Candidate sources | Important limitation |
|---|---|---|---|
| Transport | Ports, airports, rail stations, logistics facilities | OpenStreetMap; official port/airport datasets | A mapped facility does not prove current throughput |
| Roads | Major road junctions, road segments, bridges | OpenStreetMap / Overpass | Not live traffic |
| Energy | Published power plants, substations, transmission features | OpenStreetMap; government and grid-operator open data | Not live grid flow or available capacity |
| Water | Reservoirs, treatment facilities, mapped water infrastructure | OpenStreetMap; official water datasets | Not real-time water availability |
| Digital | Publicly listed data centres, internet exchanges, cable landing stations | PeeringDB; public cable datasets; operator disclosures | Presence does not reveal utilization or bandwidth |
| Compute | Publicly documented data-centre campuses / cloud regions | Provider disclosures and public facility datasets | Cloud region is not a precise physical source point; avoid false precision |
| Industry | Publicly mapped industrial areas and facilities | OpenStreetMap; government open data | Industrial land use is not production output |

Do not scrape Google Maps or copy its proprietary POI database. Use documented open datasets and APIs under their terms, and link to Google Maps only as an optional user navigation action where permitted.

## 4. User experience

Add a dedicated **Resources** control group to the Leaflet map:
- Source Points toggle.
- Density / Heat toggle.
- Category selector.
- Time/freshness filter where the source supports timestamps.
- Density radius or hex resolution control.
- Legend with units and methodology.
- Selected-area summary: unique sources, categories, known capacity (only when available), latest retrieval, and source coverage.
- Marker popup: name, type, provider, source link, retrieved time, data kind, confidence and known attributes.
- Empty / stale / provider unavailable states that do not silently substitute demo points.

At low zoom, use clustering or hex aggregation. At high zoom, show individual source points. Avoid rendering thousands of markers at once; use viewport-bounded queries, caching and pagination.

## 5. Data acquisition architecture

Keep providers behind adapters; do not couple map rendering directly to Overpass or a single provider.

```
Provider adapters
  -> schema validation + coordinate validation
  -> provenance / licence metadata
  -> normalization + deduplication
  -> cached source-point store
  -> viewport query
  -> Leaflet source markers / clusters
  -> deterministic density aggregation
  -> heat / hex layer + legend
```

Recommended module boundaries:
- `src/resources/schema.js` — schema, validation, data-kind enums.
- `src/resources/providers/osm.js` — bounded OSM / Overpass adapter.
- `src/resources/providers/peeringdb.js` — public digital infrastructure adapter, subject to API terms.
- `src/resources/providers/official.js` — explicitly configured official open-data adapters.
- `src/resources/normalize.js` — normalization and deduplication.
- `src/resources/density.js` — deterministic hex/bin aggregation.
- `src/resources/cache.js` — TTL and stale-data behavior.
- `src/resources/layer.js` — Leaflet rendering and popup UI.

These are proposed boundaries, not a claim that these files already exist.

## 6. MVP delivery sequence

1. Schema, validation and tests using small fixtures.
2. One real source adapter: OSM facilities in the current bounded viewport, with attribution and licence metadata.
3. Source-point markers, clustering and provenance popups.
4. Deterministic hex density layer derived only from the loaded, deduplicated source points.
5. Category filters, legend, selected-area summary and stale/offline states.
6. One additional provider adapter after the first end-to-end flow is reliable.
7. Performance, accessibility and browser integration tests.

Do not begin by adding many providers. Prove one complete, auditable data path first.

## 7. Required tests and release gates

- Reject invalid coordinates, malformed records and unsupported data kinds.
- Preserve source attribution and timestamps through normalization.
- Deduplicate repeated provider records without collapsing distinct facilities.
- Verify density counts against hand-calculated fixtures.
- Verify density changes when filters, viewport and resolution change.
- Verify unknown capacity remains unknown and mixed units are never summed.
- Verify stale/offline provider responses are labelled and cached data is marked stale.
- Verify no demo/illustrative records enter source-point or heat calculations.
- Verify viewport bounds, request throttling, cache TTL and provider error handling.
- Verify keyboard-accessible controls, readable legends and reduced-motion support.
- Run the full existing CI suite and browser-level map tests before merging.

## 8. Non-goals and integrity boundaries

- Not a Google Maps clone or a Google Maps data scraper.
- Not a claim to discover every facility on Earth.
- Not a real-time supply, demand, traffic, energy or network telemetry platform unless a source actually provides those measurements.
- Not an opaque universal resource score.
- Not a map of sensitive personal data.
- Not a reason to bypass provider quotas, licences or terms.

## Definition of done

A user can choose a category, view real attributable source points in a bounded area, inspect each point's provenance, switch to a reproducible density view, understand its units and limitations, and receive honest empty/stale/offline states. Tests prove the aggregation and data-integrity rules. CI is green.
