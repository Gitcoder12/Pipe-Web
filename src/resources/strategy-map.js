/* Pipe-Web strategy map: minimal, source-aware local resource discovery. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const DEFAULT_CENTER = [51.5074, -0.1278]; // Neutral London demo area; precise location is opt-in.
  const RADIUS_METERS = 4000;
  const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
  const COLORS = { energy: "#d69b42", water: "#4b9cc8", transport: "#7b91a6", industry: "#8c9b73", digital: "#9b83bd", forestry: "#64845b", minerals: "#9b8b78", agriculture: "#a4a05e", other: "#8b969b" };
  const FILTERS = {
    energy: ["power", "amenity"],
    water: ["water", "man_made"],
    transport: ["transport", "railway", "aeroway", "highway", "amenity", "public_transport"],
    industry: ["industrial", "landuse", "man_made"],
    digital: ["telecom", "communication", "man_made"]
  };
  let map = null, points = [], layers = [], selected = "all", scanController = null, userMarker = null;
  let lastSuccessfulScanAt = null, pointsStale = false;

  function classify(tags = {}) {
    if (tags.power || /^(fuel|charging_station)$/.test(tags.amenity || "")) return "energy";
    if (tags.water || /^(water_works|water_tower|water_well|reservoir_covered)$/.test(tags.man_made || "") || /^(drinking_water|wastewater_plant)$/.test(tags.amenity || "")) return "water";
    if (tags.railway || tags.aeroway || tags.public_transport || /^(bus_station|ferry_terminal|parking)$/.test(tags.amenity || "") || tags.highway === "bus_stop") return "transport";
    if (tags.industrial || tags.landuse === "industrial" || /^(works|factory)$/.test(tags.man_made || "")) return "industry";
    if (tags.telecom || tags.communication || /^(communications_tower|mast)$/.test(tags.man_made || "")) return "digital";
    if (tags.landuse === "forest" || tags.natural === "wood") return "forestry";
    if (tags.landuse === "quarry" || tags.man_made === "mine" || tags.man_made === "adit" || tags.industrial === "mine") return "minerals";
    if (/^(farmland|orchard|vineyard|plant_nursery|greenhouse_horticulture|allotments)$/.test(tags.landuse || "")) return "agriculture";
    return "other";
  }

  function label(tags = {}) {
    return tags.name || tags.operator || tags.brand || tags.amenity || tags.power || tags.railway || tags.man_made || tags.industrial || "Mapped resource location";
  }

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  }

  function buildQuery(lat, lon) {
    const around = `(around:${RADIUS_METERS},${lat},${lon})`;
    return `[out:json][timeout:18];
(
  nwr${around}["power"~"plant|substation|generator|transformer"];
  nwr${around}["amenity"~"fuel|charging_station|drinking_water|wastewater_plant|bus_station|ferry_terminal|parking"];
  nwr${around}["man_made"~"water_works|water_tower|water_well|reservoir_covered|works|factory|communications_tower|mast"];
  nwr${around}["water"];
  nwr${around}["railway"~"station|halt|yard"];
  nwr${around}["aeroway"~"aerodrome|terminal"];
  nwr${around}["public_transport"~"station|stop_area"];
  nwr${around}["industrial"];
  nwr${around}["landuse"="industrial"];
  nwr${around}["telecom"];
  nwr${around}["communication"];
  nwr${around}["landuse"="forest"];
  nwr${around}["natural"="wood"];
  nwr${around}["landuse"="quarry"];
  nwr${around}["man_made"~"mine|adit"];
  nwr${around}["industrial"="mine"];
  nwr${around}["landuse"~"farmland|orchard|vineyard|plant_nursery|greenhouse_horticulture|allotments"];
);
out center tags 200;`;
  }

  async function request(query, signal) {
    let lastError;
    for (const endpoint of ENDPOINTS) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json" },
          body: "data=" + encodeURIComponent(query),
          signal
        });
        if (!response.ok) throw new Error("OpenStreetMap query returned HTTP " + response.status);
        const payload = await response.json();
        if (!payload || !Array.isArray(payload.elements)) throw new Error("The map provider returned an invalid response.");
        return payload.elements;
      } catch (error) {
        lastError = error;
        if (error.name === "AbortError") throw error;
      }
    }
    throw lastError || new Error("Resource data is unavailable.");
  }

  function normalize(elements) {
    const seen = new Set();
    return elements.flatMap(element => {
      const lat = Number.isFinite(element.lat) ? element.lat : element.center?.lat;
      const lon = Number.isFinite(element.lon) ? element.lon : element.center?.lon;
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return [];
      const id = element.type + "/" + element.id;
      if (seen.has(id)) return [];
      seen.add(id);
      const tags = element.tags || {};
      return [{
        id, lat, lon, name: label(tags), category: classify(tags),
        kind: "mapped_infrastructure", provider: "OpenStreetMap",
        license: "ODbL-1.0", metricType: "mapped_presence",
        operationalStatus: "unknown", capacity: null, actualFlow: null, unit: null,
        sourceUrl: "https://www.openstreetmap.org/" + element.type + "/" + element.id,
        tags
      }];
    });
  }

  function withRetrievalMetadata(records, retrievedAt) {
    if (typeof retrievedAt !== "string" || !Number.isFinite(Date.parse(retrievedAt))) {
      throw new TypeError("retrievedAt must be a valid ISO-compatible timestamp");
    }
    return records.map(record => ({ ...record, retrievedAt }));
  }

  function clearLayers() {
    layers.forEach(layer => map && map.removeLayer(layer));
    layers = [];
  }

  function densityCells(records) {
    // Use approximately 1 km ground-distance cells. Fixed degree bins shrink
    // east-west with latitude and make high-latitude clusters look denser.
    const cellSizeMeters = 1000;
    const metersPerLatitudeDegree = 111320;
    const cells = new Map();
    records.forEach(point => {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) ||
          point.lat < -90 || point.lat > 90 || point.lon < -180 || point.lon > 180) return;
      const row = Math.floor((point.lat + 90) * metersPerLatitudeDegree / cellSizeMeters);
      const rowCenterLatitude =
        ((row + 0.5) * cellSizeMeters / metersPerLatitudeDegree) - 90;
      const longitudeScale = Math.max(
        Math.cos(rowCenterLatitude * Math.PI / 180), 0.01
      );
      const cellWidthDegrees =
        cellSizeMeters / (metersPerLatitudeDegree * longitudeScale);
      const column = Math.floor((point.lon + 180) / cellWidthDegrees);
      const key = row + ":" + column;
      const cell = cells.get(key) || { lat: 0, lon: 0, count: 0 };
      cell.lat += point.lat; cell.lon += point.lon; cell.count += 1;
      cells.set(key, cell);
    });
    return [...cells.values()].filter(cell => cell.count > 1).map(cell => ({
      ...cell, lat: cell.lat / cell.count, lon: cell.lon / cell.count
    }));
  }

  function distanceKm(a, b) {
    const radians = value => value * Math.PI / 180;
    const lonA = Number.isFinite(a.lon) ? a.lon : a.lng;
    const lonB = Number.isFinite(b.lon) ? b.lon : b.lng;
    const dLat = radians(b.lat - a.lat), dLon = radians(lonB - lonA);
    const lat1 = radians(a.lat), lat2 = radians(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function categoryStats(records, center) {
    const categories = ["energy", "water", "transport", "industry", "digital", "forestry", "minerals", "agriculture"];
    return categories.map(category => {
      const matches = records.filter(point => point.category === category);
      const nearest = matches.length && center
        ? Math.min(...matches.map(point => distanceKm(center, point)))
        : null;
      return { category, count: matches.length, nearestKm: nearest };
    });
  }

  function coverageSummary(stats) {
    const missing = stats.filter(stat => stat.count === 0).map(stat => stat.category);
    if (missing.length) {
      return " Unmapped in this scan: " + missing.join(", ") +
        ". This is a data-coverage gap, not proof that the resource is absent.";
    }
    return " All eight categories have mapped records; this does not measure capacity or availability.";
  }

  function renderHud(records) {
    const center = map ? map.getCenter() : null;
    const stats = categoryStats(records, center);
    stats.forEach(stat => {
      const card = document.querySelector('[data-hud-category="' + stat.category + '"]');
      if (!card) return;
      card.classList.toggle("is-unmapped", stat.count === 0);
      card.querySelector("strong").textContent = String(stat.count);
      card.querySelector("small").textContent = stat.count
        ? "mapped · nearest " + stat.nearestKm.toFixed(1) + " km"
        : "no mapped sites in scan";
    });
    const clusters = densityCells(records).length;
    const represented = stats.filter(stat => stat.count > 0).length;
    const transportCount = stats.find(stat => stat.category === "transport").count;
    const report = records.length + " mapped sites · " + clusters + " resource clusters · " +
      represented + "/8 categories represented · " + transportCount + " mapped transport nodes.";
    const evidence = "Evidence: mapped presence only; OSM points do not provide capacity, actual output, or utilization.";
    const retrieval = lastSuccessfulScanAt ? " Last successful retrieval: " + lastSuccessfulScanAt + "." : "";
    const stale = pointsStale ? " WARNING: these are stale results from the last successful scan; the latest refresh failed or is still pending." : "";
    $("strategyReport").textContent = report + coverageSummary(stats) + " " + evidence + retrieval + stale;
  }

  function renderPoints() {
    if (!map) return;
    clearLayers();
    const visible = points.filter(point => selected === "all" || point.category === selected);
    renderHud(points);
    densityCells(visible).forEach(cell => {
      const circle = L.circle([cell.lat, cell.lon], {
        radius: Math.min(650, 170 + cell.count * 65),
        color: "#bd9253", weight: 1, opacity: 0.55,
        fillColor: "#d7ad70", fillOpacity: 0.12, interactive: true
      }).addTo(map);
      circle.bindTooltip(cell.count + " mapped source points in this local grid cell");
      layers.push(circle);
    });
    visible.forEach(point => {
      const color = COLORS[point.category] || COLORS.other;
      const marker = L.circleMarker([point.lat, point.lon], {
        radius: 5, color: "#f8f5ed", weight: 1.4, fillColor: color,
        opacity: pointsStale ? 0.55 : 1, fillOpacity: pointsStale ? 0.4 : 0.96
      }).addTo(map);
      marker.bindPopup(
        '<div class="strategy-popup"><strong>' + escape(point.name) + '</strong>' +
        '<span>' + escape(point.category.toUpperCase()) + ' · MAPPED INFRASTRUCTURE</span>' +
        '<small>Source: OpenStreetMap · ' + escape(point.id) + '</small>' +
        '<a href="' + escape(point.sourceUrl) + '" target="_blank" rel="noopener noreferrer">View source record ↗</a></div>'
      );
      layers.push(marker);
    });
    $("strategyPointCount").textContent = visible.length + " source points";
    $("strategyDensity").textContent = densityCells(visible).length + " resource clusters · density counts mapped points, not capacity";
  }

  function setStatus(message) { $("strategyStatus").textContent = message; }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    if (points.length) {
      pointsStale = true;
      renderPoints();
    }
    scanTimer = setTimeout(() => { scanTimer = null; scan(); }, 450);
  }

  async function scan() {
    if (!map) return;
    if (scanController) scanController.abort();
    scanController = new AbortController();
    const controller = scanController;
    const center = map.getCenter();
    if (points.length) {
      pointsStale = true;
      renderPoints();
      setStatus("Refreshing mapped resources… previous results are marked stale.");
    } else {
      setStatus("Scanning a 4 km area for mapped resources…");
    }
    $("strategyRefresh").disabled = true;
    try {
      const elements = await request(buildQuery(center.lat, center.lng), controller.signal);
      if (controller !== scanController) return;
      const retrievedAt = new Date().toISOString();
      points = withRetrievalMetadata(normalize(elements), retrievedAt);
      lastSuccessfulScanAt = retrievedAt;
      pointsStale = false;
      renderPoints();
      const categories = new Set(points.map(point => point.category)).size;
      setStatus(points.length + " mapped locations · " + categories + " resource classes · OpenStreetMap");
    } catch (error) {
      if (error.name !== "AbortError") {
        pointsStale = points.length > 0;
        renderPoints();
        setStatus(
          pointsStale
            ? "Resource scan unavailable. Showing the last successful results as stale; no sample points are substituted."
            : "Resource scan unavailable. Try again later; no sample points are substituted."
        );
      }
    } finally {
      if (controller === scanController) {
        $("strategyRefresh").disabled = false;
        scanController = null;
      }
    }
  }

  function ensureMap() {
    if (map || !window.L) return;
    map = L.map("strategyMap", { zoomControl: true, minZoom: 10, maxZoom: 18, scrollWheelZoom: true })
      .setView(DEFAULT_CENTER, 14);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/voyager/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    }).addTo(map);
    map.on("moveend", () => {
      if (map.getZoom() >= 12) scheduleScan();
    });
  }

  function locate() {
    if (!navigator.geolocation) {
      setStatus("Location access is unavailable in this browser.");
      return;
    }
    setStatus("Requesting your location…");
    navigator.geolocation.getCurrentPosition(position => {
      const lat = position.coords.latitude, lon = position.coords.longitude;
      $("strategyAreaName").textContent = "Your selected area";
      const current = map.getCenter();
      map.setView([lat, lon], 14);
      if (userMarker) map.removeLayer(userMarker);
      userMarker = L.circleMarker([lat, lon], {
        radius: 7, color: "#fff", weight: 2, fillColor: "#345f50", fillOpacity: 1
      }).addTo(map).bindTooltip("Your location · visible only in this browser session");
      setStatus("Centered on your location. Scanning nearby resources…");
      if (distanceKm(current, { lat, lon }) < 0.05) {
        if (scanTimer) clearTimeout(scanTimer);
        scanTimer = null;
        scan();
      }
    }, error => {
      const messages = {
        1: "Location permission was not granted. You can still explore the default area.",
        2: "Your location could not be determined. Try again or explore the default area.",
        3: "Location request timed out. Try again."
      };
      setStatus(messages[error.code] || "Location unavailable. You can still explore the default area.");
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  window.PipeWebStrategyMapData = { classify, normalize, withRetrievalMetadata, densityCells, distanceKm, categoryStats, coverageSummary, defaultCenter: DEFAULT_CENTER.slice() };

  function render() {
    ensureMap();
    if (!map) { setStatus("Map library unavailable. Check your connection and reload."); return; }
    setTimeout(() => map.invalidateSize(), 80);
    if (!points.length) scan();
  }

  document.querySelectorAll("[data-resource]").forEach(button => {
    button.addEventListener("click", () => {
      selected = button.dataset.resource;
      document.querySelectorAll("[data-resource]").forEach(item => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      renderPoints();
    });
  });
  $("strategyLocate").addEventListener("click", locate);
  $("strategyRefresh").addEventListener("click", scan);
  window.PipeWebStrategyMap = { render, scan, locate };
})();
