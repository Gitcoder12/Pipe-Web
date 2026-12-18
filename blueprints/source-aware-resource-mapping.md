# Source-Aware Resource Mapping

**Status:** Evidence-backed design guidance  
**Target:** Strategy Map, resource layers, source-point normalization and density summaries  
**Evidence class:** Official provider documentation + established geospatial practice

## Engineering problem

A map can look authoritative even when its underlying records are incomplete, stale or only loosely related to the quantity users care about. A mapped power station is evidence that a feature is mapped; it is not evidence of current generation or spare grid capacity.

## Grounded sources

- [OpenStreetMap data model and map features](https://wiki.openstreetmap.org/wiki/Map_features): community-maintained tagging conventions; tags describe mapped features and their attributes.
- [Overpass API Language Guide](https://wiki.openstreetmap.org/wiki/Overpass_API/Language_Guide): documents query semantics and filters for OpenStreetMap data.
- [Overpass API reference and limitations](https://wiki.openstreetmap.org/wiki/Overpass_API): documents query execution, server limits and data lag considerations.
- [OpenStreetMap copyright and license](https://www.openstreetmap.org/copyright): attribution and ODbL requirements.

OpenStreetMap is community-maintained geographic data. It is not a universal authoritative registry of infrastructure, capacity or operational status.

## First-principles translation

1. **Define the measurement before drawing the map.** Separate mapped presence, capacity, actual flow, inventory, condition and operational status.
2. **Keep provenance attached to each point.** Retain provider, source object ID, source URL, license, retrieval time and relevant source attributes.
3. **Represent unknowns as unknown.** Use null/unknown for unavailable capacity, flow and operational state; do not infer values from a point's existence.
4. **Expose the query boundary.** Show radius or bounding box, retrieval time, result cap and provider status.
5. **Treat absence carefully.** Zero returned points means no matching records in this query, not proof that the feature does not exist.
6. **Make derived metrics reproducible.** State the grid size, distance method, filters and record count used for each density summary.
7. **Respect source terms.** Display required attribution and verify license compatibility before combining or redistributing datasets.

## Current Pipe-Web alignment

The current Strategy Map already labels records as mapped infrastructure, records OpenStreetMap provenance and ODbL-1.0, keeps operational status unknown and capacity/flow null, and explains that density clusters are discovery aids. Preserve these semantics.

## Required acceptance tests for future work

- Every displayed point has a stable source ID and source URL.
- Invalid coordinates and duplicate source objects are rejected.
- Retrieval timestamps are valid and visible.
- Provider errors do not fall back to invented points.
- Empty categories are described as query coverage gaps.
- Density counts are reproducible from the normalized records.
- Capacity/flow fields remain unknown unless a separate, suitable source provides a value, unit, timestamp and methodology.
- Attribution is visible and license obligations are respected.

## Future data-source rule

Before adding a government, utility, transport or industrial dataset, verify the responsible publisher, update frequency, geographic coverage, license, units, methodology and whether the values are observed, estimated or modelled. Record these distinctions in the UI and export.
