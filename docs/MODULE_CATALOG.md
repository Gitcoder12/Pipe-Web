# Pipe-Web Module Catalog

**Status:** Functional map of the current documented product. Category placement does not imply every feature is complete or independently verified.

## Functional module groups

| Functional group | Modules / responsibilities | Required evidence streams |
|---|---|---|
| Geospatial interface & mapping | Leaflet map shell, map viewport, layer controls, Strategy Map | viewport, zoom, layer toggles, render errors, user-triggered location requests |
| Data acquisition & provenance | OSM/Overpass queries, OpenSeaFeed AIS, source points, cache | provider, query bounds, retrieval time, response completeness, license, source ID |
| Resource intelligence | Resource normalization, category mapping, deduplication, density clusters | raw source ID, normalized category, coordinate validity, capacity/unit provenance, dedup decisions |
| Network & route analysis | Road graph, path worker, route objectives, alternatives | graph source, node/edge counts, route objective, selected path, distance/time assumptions |
| Flow visualization | Schematic ribbons, directional arrows, transport layers | geometry inputs, direction checks, schematic-vs-observed label, reduced-motion state |
| Reliability & quality | Worker lifecycle, request cancellation, cache freshness, tests and CI | request IDs, stale/error states, test commands, exit codes, workflow/commit IDs |
| Documentation & release | Gamma scope, data attribution, deployment, release gates | data limitations, license notes, browser checks, deployment artifact and gate decisions |

## Logging contract

Every significant operation should emit a structured event with:
- UTC timestamp and unique run/request ID
- functional category and event type
- data provider and source identifier, when relevant
- geographic bounds or coarse region only when needed; avoid storing precise user location
- result count, completeness, freshness and error class
- code commit and evidence reference where available

Do not log precise browser geolocation, API keys, user identifiers, or full provider payloads by default. Keep source provenance and measured values separate from schematic examples and inferred estimates.

## Current evidence boundary

Pipe-Web already has a failure log and source provenance documentation. This catalogue defines the intended event groups; it does not claim that every runtime event is currently emitted or centrally ingested by RepoForge. The next integration milestone is a small browser-safe event adapter and an export path compatible with RepoForge's JSONL event contract.
