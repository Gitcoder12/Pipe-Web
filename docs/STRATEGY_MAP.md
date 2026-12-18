# Strategy Map: Territory and Resource Intelligence

For the current implementation boundary and acceptance gates, see [Gamma 1.0 scope](GAMMA_SCOPE.md).

The Strategy Map is a lightweight, real-world resource discovery view inspired by the readability of strategy games. It is not a simulation and does not turn missing map records into claims about resource scarcity.

## Map layers

| Layer | What a mapped point means | What it does not mean |
|---|---|---|
| Energy | A mapped power, fuel or charging facility | Available generation, grid capacity or live output |
| Water | A mapped water-related facility or feature | Potable water availability, flow or storage volume |
| Transport | A mapped station, stop, terminal or transport facility | Road capacity, traffic or route connectivity |
| Industry | A mapped industrial site or area | Production volume, employment or operational status |
| Digital | A mapped communications facility or feature | Internet capacity, bandwidth or live network health |
| Forests | A mapped forest / wood land-use feature | Timber stock, harvestable area or forest health |
| Mines | A mapped quarry or mine feature | Commodity, reserves, production or legal operating status |
| Farms | A mapped agricultural land-use feature | Crop yield, food inventory or current cultivation |

## Territory HUD

The compact resource ledger reports:
- Mapped source-point count by category.
- Approximate straight-line distance from the current map center to the nearest mapped point in each category.
- Number of categories represented in the current scan.
- Density clusters calculated from the returned source points.

A category with zero returned records is shown as **no mapped sites in scan**. This is a data-coverage gap, not proof that the resource is absent. The scan is bounded to a 4 km radius and capped by the provider query; results may be incomplete.

## Strategic clusters

Density circles group multiple mapped points in a coarse local grid. They are discovery aids, not settlements, warehouses, resource deposits or supply nodes. A cluster's count is the number of returned map records, not its economic importance.

## Data and privacy

- Source provider: OpenStreetMap via Overpass API.
- Each point links to its OSM record; the map credits OpenStreetMap contributors and CARTO tiles.
- Data is mapped infrastructure / land use, not live telemetry.
- Browser geolocation is requested only after the user selects **My area**. The browser location is used to center the map and query the public Overpass service; Pipe-Web does not store a location profile.
- The default map center is a neutral London demonstration area. It is not a detected maintainer or visitor location; browser geolocation is requested only after an explicit user action.
- Provider responses may be delayed, incomplete or unavailable. Errors are shown without substituting invented sample points.

## Method

The current scan queries OSM objects within 4 km of the map center, normalizes node and way/relation center coordinates, deduplicates by OSM object type and ID, and rejects invalid coordinates. The HUD calculates great-circle distance with the Haversine formula. Density groups records into a coarse latitude/longitude grid and counts records per cell.

For the next implementation phase, see [Resource Intelligence Layer](RESOURCE_INTELLIGENCE.md) for the proposed source-point schema, provenance fields, and reproducible density/heat aggregation contract.

## Not yet implemented

- Verified resource capacity, output, inventory, supply or demand.
- Live grid, water, traffic, crop or mining telemetry.
- Road/rail route connectivity or travel-time access analysis.
- Official national resource datasets and cross-provider reconciliation.
- Historical trends, change detection and completeness scoring.
- Production-grade viewport pagination, provider caching and rate-limit coordination.

The map must not present these as available until backed by suitable datasets and tests.
