# Pipe-Web Blueprints

This directory translates real geospatial data standards, provider documentation and operational practices into Pipe-Web design guidance.

## Admission rules

Every blueprint must identify:
- The actual data provider and authoritative documentation.
- What each record measures and what it does not measure.
- License, attribution and retrieval metadata requirements.
- Geographic scope, query limits, freshness and known gaps.
- A testable acceptance criterion.

## Evidence labels

- **Authoritative dataset** — published by the responsible agency or operator.
- **Community map data** — volunteered geographic information; useful but not a complete inventory.
- **Operational telemetry** — measurements from an identified system with a stated timestamp and unit.
- **Derived metric** — computed from source records with a documented method.
- **Hypothesis** — unverified; never displayed as observed fact.

## Current blueprint

- [Source-aware resource mapping](source-aware-resource-mapping.md)

## Non-goals

- No treating mapped presence as capacity, output, inventory or availability.
- No treating zero returned records as proof of absence.
- No presenting density clusters as economic value or supply.
- No replacing missing live data with invented sample points.
- No implying a provider's data is complete, real-time or authoritative beyond its documented scope.

## Promotion gate

A new layer must have a named source, license and attribution review, schema, provenance fields, coverage limitations, tests and an explicit statement of what users may safely infer.
