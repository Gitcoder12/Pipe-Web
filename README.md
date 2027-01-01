# Pipe-Web

**Monochrome Global Flow, Resource, GPU & Supply-Chain Resilience Atlas.**

**Live Site:** https://gitcoder12.github.io/Pipe-Web/

Pipe-Web is a pure Black & White (SpaceX / Neuralink minimalist) map-first intelligence atlas that models **27 strategic global resources** across **18 major hubs**, compares **2,000 years of trade corridors** (Ancient Land & Maritime Silk Road through modern IMEC, INSTC, BRI Rail, and Arctic routes), computes **water-in-pipes Max-Flow / Min-Cut bottlenecks**, tracks **strategic storage reserves & wartime/crisis loss**, and connects directly to five sibling engineering repositories.

---

## Core Capabilities

- **Map-First Pure Black & White Atlas (`index.html`, `src/ui/landing.js`, `src/ui/map-studio.js`)**
  - Keyless OpenStreetMap tiles styled into obsidian monochrome, paired with animated `Leaflet.bezier` corridor ribbons and heading-aligned modeled corridor vehicles (ships, freight aircraft, trains, trucks, caravans, and optical/hydraulic pulses — clearly labeled as **schematic/illustrative** modeled traffic, **not live traffic**, unless an AIS/ADS-B provider is connected in Settings).
  - **Instant `/` Search Bar:** Jump straight to any hub, resource, strategic reserve, or trade route.
  - **Hover & Click Location Intelligence Cards:** Every hub displays `~` approximate strategic badges on the map and exact cited figures, **Strategic Storage & Reserve Areas** (US SPR, India ISPRL Rock Caverns & FCI Grain Silos, EU IEA 90-Day Reserves, Fujairah/Yanbu bypasses, Jurong Rock Caverns, Hsinchu/Pyeongtaek wafer/HBM vaults + days of cover), **Loss & Damage profiles**, and **Wartime/Crisis Prevention Measures**.
- **27 Global Resources × 18 Hubs (`data/global-resource-network.json`)**
  - **GPUs & Hardware:** `<5nm` AI GPUs, HBM3E/DRAM, EUV Lithography, ABF/PCBs/MLCCs, MCUs/OSAT, Optical/Subsea Fiber, AI Data-Center Grid Power, Battery Cells.
  - **Energy & Nuclear:** Crude Oil, Natural Gas/LNG, Coal, Uranium & Nuclear Fuel, Solar PV/Polysilicon.
  - **Critical Minerals:** Lithium, Cobalt, Rare Earths (Ga/Ge), Copper, Nickel, Tin & Tungsten, Titanium & PGMs, Graphite, Gold & Silver, Iron/Steel, Aluminum/Bauxite.
  - **Food, Pharma & Water:** Grain/Wheat/Rice, Fertilizers, Edible Oils/Cocoa/Coffee/Timber, Pharmaceuticals/APIs, Industrial & Freshwater.
- **On-Map `SIMULATE` Drawer (`src/routing/resource-flow-engine.js`)**
  - **1-Click Crisis Playbooks:** Taiwan Strait GPU Shock, Strait of Hormuz Oil Closure, Suez Shutdown → IMEC Bypass, Malacca Chip Jam, Panama Drought.
  - **Edmonds-Karp Max-Flow / Min-Cut & Pipe Widening:** Exposes saturated bottleneck pipes directly on the live map and computes Crisis Flow Loss %, Transit Damage %, and Strategic Reserve Buffer Days.
  - **2,000-Year Trade Timeline Slider (`130 BCE → 1500 → 1950 → 2027 → 2035`):** Transitions corridors and vehicles from Ancient Land Silk Road caravans and Maritime Spice fleets to 2027 AI GPUs and 2035 IMEC/INSTC/Arctic resilience.
  - **1-Click JSON Research Brief Export (`EXPORT`):** Downloads a structured report of the current flow, bottleneck, loss/damage, BOM, and siting analysis.
- **Keyless Live Public Feeds (Zero API Keys Required)**
  - **`QUAKES` (`DeepMap`):** Live USGS M4.5+ global earthquakes (`earthquake.usgs.gov`).
  - **`WATER` (`Hydro-Glance`):** Live Open-Meteo Global Flood API river discharge & hub weather telemetry (`flood-api.open-meteo.com`).
  - **OSM Overpass (Zoom 7+):** Real local roads, railways, ferries, and pipelines on zoom.

---

## Linked Gitcoder12 Ecosystem

| Repository | Contract / Role inside Pipe-Web |
|---|---|
| **[Hardware-Box](https://github.com/Gitcoder12/Hardware-Box)** | `hardware-box-pipeweb-v1` — Evaluates GPU/PCB/battery BOM availability under live chokepoint outages |
| **[Data-Center-Planner](https://github.com/Gitcoder12/Data-Center-Planner)** | `data-center-planner-pipeweb-v1` — Scores AI cluster siting (power GW, cooling, water, GPU supply, hazards, reserves) |
| **[Hydro-Glance](https://github.com/Gitcoder12/Hydro-Glance)** | `hydro-glance-pipeweb-v1` — Keyless live river discharge, flood/drought watch & weather telemetry |
| **[DeepMap](https://github.com/Gitcoder12/DeepMap)** | `deepmap-pipeweb-v1` — Subsea trench, extreme terrain & live USGS seismic hazard overlay |
| **[Flare-Hunt](https://github.com/Gitcoder12/Flare-Hunt)** | `flare-hunt-pipeweb-v1` — Regional wildfire risk indicators along land corridors |

---

## Quickstart & Testing

No build step required — pure static HTML/CSS/ES modules:

```bash
python3 -m http.server 8000
# Open http://127.0.0.1:8000/
```

Run all 15 Node test suites:

```bash
for t in tests/*.test.cjs; do node "$t" || exit 1; done
```

---

## Data Boundaries & Provenance

- **Reference figures** are compiled from public official summaries (USGS, EIA, Energy Institute, SIA/SEMI, FAO, World Nuclear Association, WHO/industry reports) with documented uncertainty bands — never private live inventory telemetry.
- **Corridor paths & modeled vehicles** are **schematic/illustrative** flow visualizations (**not live traffic**). Real-time aircraft (ADS-B) or maritime vessel (AIS) transponders only appear when explicitly configured in `Settings` or via the optional Cloudflare Worker proxy (`workers/live-api.js`).
- **Defence economy module (`military-data.js`)** contains public strategic-level company directories and links to SIPRI and World Bank Open Data only — zero operational military tracking.
