/* Pipe-Web Unified Map-First Studio
 * Powers: Instant '/' Global Search, On-Map Slide-Over SIMULATE Drawer
 * (Max-Flow/Min-Cut + Loss/Damage + Pipe Upgrades drawn directly on #liveMap,
 * Ancient Silk Road + Modern IMEC/INSTC/BRI/Arctic corridors, Hardware-Box BOM check,
 * Data-Center-Planner Siting Audit), and Keyless Live USGS Quakes + Open-Meteo Hydro-Glance feeds.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const studio = {
    network: null,
    open: false,
    activeTab: "flow",
    sourceId: "tw-hsinchu",
    sinkId: "in-west-south",
    resourceId: "gpu_advanced_logic",
    dcHubId: "in-west-south",
    blockedChokepoints: [],
    upgradedPipes: {},
    flowOverlayLayer: null,
    strategicRouteLayer: null,
    quakeLayer: null,
    quakesActive: false,
    hydroCache: new Map(),
  };

  function getMap() {
    return window.PipeWebLanding && typeof window.PipeWebLanding.getMap === "function"
      ? window.PipeWebLanding.getMap()
      : null;
  }

  function getEngine() {
    return window.PipeWebResourceEngine || null;
  }

  function toast(msg) {
    if (window.PipeWebLanding && typeof window.PipeWebLanding.toast === "function") {
      window.PipeWebLanding.toast(msg);
    }
  }

  function setStatus(msg, mode = "idle") {
    if (window.PipeWebLanding && typeof window.PipeWebLanding.status === "function") {
      window.PipeWebLanding.status(msg, mode);
    }
  }

  function clearLayer(key) {
    const map = getMap();
    if (studio[key] && map && map.hasLayer(studio[key])) {
      map.removeLayer(studio[key]);
    }
    studio[key] = null;
  }

  // ---------- 1. Slide-Over SIMULATE Drawer Controls ----------
  function setDrawerOpen(show, tabName) {
    const drawer = $("mapStudioDrawer");
    const btn = $("studioToggleBtn");
    if (!drawer) return;
    studio.open = Boolean(show);
    drawer.hidden = !studio.open;
    if (btn) btn.setAttribute("aria-expanded", String(studio.open));
    if (tabName) setActiveTab(tabName);
    if (studio.open) {
      if (studio.activeTab === "flow") renderFlowAndMapArcs();
      else if (studio.activeTab === "routes") renderStrategicRoutesTab();
      else if (studio.activeTab === "hardware") renderHardwareTab();
      else if (studio.activeTab === "datacenter") renderDataCenterTab();
    } else {
      clearLayer("flowOverlayLayer");
    }
  }

  function setActiveTab(tabName) {
    studio.activeTab = tabName;
    document.querySelectorAll(".studio-tab").forEach((b) => {
      const match = b.dataset.studioTab === tabName;
      b.classList.toggle("active", match);
      b.setAttribute("aria-selected", String(match));
    });
    const panes = {
      flow: "studioTabFlow",
      routes: "studioTabRoutes",
      hardware: "studioTabHardware",
      datacenter: "studioTabDatacenter",
    };
    Object.entries(panes).forEach(([k, id]) => {
      const el = $(id);
      if (el) el.hidden = k !== tabName;
    });
    if (!studio.network) return;
    if (tabName === "flow") renderFlowAndMapArcs();
    else if (tabName === "routes") renderStrategicRoutesTab();
    else if (tabName === "hardware") renderHardwareTab();
    else if (tabName === "datacenter") renderDataCenterTab();
  }

  function populateStudioSelectors() {
    if (!studio.network) return;
    const nodes = studio.network.nodes || [];
    const nodeOpts = nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join("");
    if ($("studioSrcSel")) {
      $("studioSrcSel").innerHTML = nodeOpts;
      $("studioSrcSel").value = studio.sourceId;
    }
    if ($("studioDstSel")) {
      $("studioDstSel").innerHTML = nodeOpts;
      $("studioDstSel").value = studio.sinkId;
    }
    if ($("studioDcHubSel")) {
      $("studioDcHubSel").innerHTML = nodeOpts;
      $("studioDcHubSel").value = studio.dcHubId;
    }
    if ($("studioResSel")) {
      const resOpts =
        `<option value="all">ALL RESOURCES (MULTI-COMMODITY)</option>` +
        (studio.network.resource_catalog || [])
          .map((r) => `<option value="${esc(r.id)}">${esc(r.name)} (${esc(r.category.replace(/_/g, " "))})</option>`)
          .join("");
      $("studioResSel").innerHTML = resOpts;
      $("studioResSel").value = studio.resourceId;
    }
  }

  // ---------- 2. On-Map Hydraulic Flow, Min-Cut Bottleneck & Loss Engine ----------
  function renderFlowAndMapArcs() {
    const out = $("studioFlowOutput");
    const engine = getEngine();
    const map = getMap();
    if (!out || !engine || !studio.network) return;

    const params = {
      source: studio.sourceId,
      sink: studio.sinkId,
      resource: studio.resourceId,
      blockedChokepoints: studio.blockedChokepoints,
      upgradedPipes: studio.upgradedPipes,
    };
    const flowRes = engine.computeMaxFlowMinCut(studio.network, params);
    const lossRes = engine.computeDisruptionLossDamage(studio.network, params);
    const ranked = engine.rankResourcePaths(studio.network, params);
    const upgrades = engine.recommendPipeUpgrades(studio.network, {
      source: studio.sourceId,
      sink: studio.sinkId,
      resource: studio.resourceId,
      blockedChokepoints: studio.blockedChokepoints,
    });

    // Draw live Max-Flow & dashed Min-Cut Bottleneck pipes directly on #liveMap
    clearLayer("flowOverlayLayer");
    if (map && window.L) {
      const nodeById = new Map((studio.network.nodes || []).map((n) => [n.id, n]));
      const group = L.layerGroup().addTo(map);
      (flowRes.edge_flows || []).forEach((e) => {
        if (e.flow <= 0 && !e.is_bottleneck) return;
        const a = nodeById.get(e.from);
        const b = nodeById.get(e.to);
        if (!a || !b) return;
        let bLon = b.lon;
        if (bLon - a.lon > 180) bLon -= 360;
        else if (bLon - a.lon < -180) bLon += 360;
        const line = L.polyline(
          [
            [a.lat, a.lon],
            [b.lat, bLon],
          ],
          {
            color: "#ffffff",
            weight: e.is_bottleneck ? 4.2 : 2.6,
            opacity: e.is_bottleneck ? 1 : 0.78,
            dashArray: e.is_bottleneck ? "10 6" : null,
            className: e.is_bottleneck ? "studio-bottleneck-pipe" : "studio-flow-pipe",
          }
        ).addTo(group);
        line.bindTooltip(
          `<b>${esc(e.label)}</b><br>${e.is_bottleneck ? "MIN-CUT BOTTLENECK · " : ""}Flow ${e.flow}/${e.capacity} (${e.utilization_pct}%) · ${e.transit_days}d`,
          { sticky: true }
        );
      });
      studio.flowOverlayLayer = group;
    }

    const delayText =
      lossRes.added_delay_days != null ? `+${lossRes.added_delay_days}d delay` : "Direct paths severed";
    const reserveList = (lossRes.destination_storage_reserves || [])
      .map(
        (r) =>
          `<div class="studio-row"><span>STORAGE RESERVE</span><b>${esc(r.facility)}</b><small>${esc(r.capacity)} · ~${esc(r.days_cover)}d cover</small></div>`
      )
      .join("");
    const upgradeList = (upgrades.recommendations || [])
      .map((u) => {
        const active = Boolean(studio.upgradedPipes[u.pipe_id]);
        return `<div class="studio-row"><span>BOTTLENECK PIPE</span><b>${esc(u.label)} (+${esc(u.flow_gain)} flow)</b><small>${esc(u.upgrade_label)}</small><button type="button" class="studio-mini-btn${active ? " active" : ""}" data-studio-up="${esc(u.pipe_id)}" data-studio-pct="${esc(u.boost_pct)}">${active ? "✓ UPGRADE ACTIVE (RESET)" : `SIMULATE +${esc(u.boost_pct)}% WIDENING`}</button></div>`;
      })
      .join("");
    const prevList = (lossRes.prevention_measures || [])
      .slice(0, 3)
      .map((m) => `<li>${esc(m)}</li>`)
      .join("");

    out.innerHTML = `
      <div class="studio-kpi-grid">
        <div class="studio-kpi"><span>MAX FLOW</span><b>${esc(flowRes.max_flow)}</b><small>${esc(flowRes.status.toUpperCase())}</small></div>
        <div class="studio-kpi"><span>FLOW LOSS</span><b>-${esc(lossRes.flow_loss_pct)}%</b><small>${esc(lossRes.severity)}</small></div>
        <div class="studio-kpi"><span>TRANSIT DMG</span><b>~${esc(lossRes.estimated_transit_loss_pct)}%</b><small>${esc(delayText)}</small></div>
        <div class="studio-kpi"><span>STORAGE COVER</span><b>~${esc(lossRes.effective_buffer_days_under_shock)}d</b><small>Min ~${esc(lossRes.destination_min_cover_days)}d</small></div>
      </div>
      ${
        ranked.fastest
          ? `<div class="studio-row"><span>BEST PATH (FASTEST vs WIDEST)</span><b>${esc(ranked.fastest.total_days)}d fastest · ${esc(ranked.widest.bottleneck_capacity)} max pipe</b><small>${esc(ranked.fastest.labels.join(" → "))}</small></div>`
          : `<div class="studio-row"><span>ALL DIRECT PATHS SEVERED</span><b>0 active corridors</b><small>Unblock a chokepoint or activate destination storage reserves below.</small></div>`
      }
      ${upgradeList}
      ${reserveList}
      ${prevList ? `<div class="studio-row"><span>WARTIME / CRISIS PREVENTION</span><ul class="studio-list">${prevList}</ul></div>` : ""}
    `;

    out.querySelectorAll("[data-studio-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.getAttribute("data-studio-up");
        const pct = Number(btn.getAttribute("data-studio-pct") || 30);
        if (studio.upgradedPipes[pid]) delete studio.upgradedPipes[pid];
        else studio.upgradedPipes[pid] = pct;
        renderFlowAndMapArcs();
      });
    });
  }

  // ---------- 3. Ancient Silk Road + Modern IMEC / INSTC / BRI / Arctic Routes ----------
  function drawStrategicRouteGroup(groupOrRouteId) {
    const map = getMap();
    if (!map || !window.L || !studio.network) return;
    clearLayer("strategicRouteLayer");
    const all = studio.network.historical_and_strategic_routes || [];
    const matching = all.filter((r) => r.group === groupOrRouteId || r.id === groupOrRouteId);
    if (!matching.length) return;

    if (window.PipeWebLanding && typeof window.PipeWebLanding.clearRibbons === "function") {
      window.PipeWebLanding.clearRibbons();
    }

    const layerGroup = L.layerGroup().addTo(map);
    const boundsPts = [];
    matching.forEach((route, idx) => {
      const pts = (route.waypoints || []).map((w) => [w.lat, w.lon]);
      pts.forEach((p) => boundsPts.push(p));
      const isHistorical = route.era === "HISTORICAL";
      const poly = L.polyline(pts, {
        color: "#ffffff",
        weight: isHistorical ? 3.2 : 3.6,
        opacity: 0.94,
        dashArray: idx % 2 === 1 ? "9 6" : null,
        className: "studio-strategic-line",
      }).addTo(layerGroup);
      poly.bindTooltip(
        `<b>${esc(route.name)}</b><br>${esc(route.era)} · ~${esc(route.transit_days)} days · ${esc(route.crisis_resilience)}`,
        { sticky: true }
      );
      (route.waypoints || []).forEach((w) => {
        const dot = L.circleMarker([w.lat, w.lon], {
          radius: 5,
          color: "#ffffff",
          weight: 2,
          fillColor: "#000000",
          fillOpacity: 1,
        }).addTo(layerGroup);
        dot.bindPopup(
          `<div class="pipeweb-res-popup"><h4>${esc(w.name)}</h4><div class="popup-coords">${esc(route.name)}</div><p class="popup-risk">${esc(w.note)}</p><div class="popup-section"><h5>COMMODITIES</h5><p class="popup-risk">${esc((route.commodities || []).join(" · "))}</p></div><div class="popup-section"><h5>LOSS &amp; STORAGE PROFILE</h5><p class="popup-risk">${esc(route.loss_profile)}</p></div></div>`,
          { className: "pipeweb-dark-popup", maxWidth: 320, autoPanPaddingTopLeft: [16, 76] }
        );
      });
    });

    studio.strategicRouteLayer = layerGroup;
    if (boundsPts.length) {
      map.fitBounds(boundsPts, { padding: [70, 70], maxZoom: 4 });
    }
    const names = matching.map((r) => r.name).join(" + ");
    vehicleState.activeStrategicGroup = matching;
    syncVehiclesForStrategicRoutes(matching);
    setStatus(`${matching.length} strategic trade route(s) · ${names}`, "idle");
    toast(`Showing ${names}`);
  }

  function renderStrategicRoutesTab() {
    const out = $("studioRoutesOutput");
    const engine = getEngine();
    if (!out || !engine || !studio.network) return;
    const routes = engine.compareStrategicRoutes(studio.network);
    out.innerHTML = routes
      .map(
        (r) => `
      <div class="studio-row">
        <span>${esc(r.era)} · ~${esc(r.transit_days)} DAYS · CAP ${esc(r.capacity_index)}/100</span>
        <b>${esc(r.name)}</b>
        <small>Goods: ${esc(r.commodities.join(", "))}</small>
        <small>Resilience: ${esc(r.crisis_resilience)}</small>
        <small>Loss/Storage: ${esc(r.loss_profile)}</small>
        <button type="button" class="studio-mini-btn" data-draw-route="${esc(r.id)}">PLOT ROUTE ON LIVE MAP →</button>
      </div>`
      )
      .join("");
    out.querySelectorAll("[data-draw-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        drawStrategicRouteGroup(btn.getAttribute("data-draw-route"));
      });
    });
  }

  // ---------- 4. Linked Repo: Hardware-Box BOM Checker ----------
  function parseBomTextarea(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];
    if (raw.startsWith("[") || raw.startsWith("{")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (Array.isArray(parsed.components)) return parsed.components;
      } catch (_) {}
    }
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((name) => ({ name, quantity: 1 }));
  }

  function renderHardwareTab() {
    const out = $("studioHardwareOutput");
    const engine = getEngine();
    if (!out || !engine || !studio.network) return;
    const bom = parseBomTextarea($("studioBomInput") ? $("studioBomInput").value : "");
    const res = engine.evaluateHardwareBomAvailability(studio.network, bom, {
      destination: studio.sinkId,
      blockedChokepoints: studio.blockedChokepoints,
    });
    out.innerHTML =
      `<div class="studio-kpi-grid">
        <div class="studio-kpi"><span>VERDICT</span><b>${esc(res.verdict.replace(/_/g, " "))}</b><small>${esc(res.contract)}</small></div>
        <div class="studio-kpi"><span>AVAILABILITY</span><b>${esc(res.overall_availability_score)}/100</b><small>Dest: ${esc(studio.sinkId)}</small></div>
      </div>` +
      (res.components || [])
        .map(
          (c) =>
            `<div class="studio-row"><span>${esc(c.component)} (x${esc(c.quantity)})</span><b>${esc(c.status)} · ${esc(c.availability_score)}/100</b><small>Resources: ${esc(c.mapped_resources.join(", "))}</small></div>`
        )
        .join("");
  }

  // ---------- 5. Linked Repo: Data-Center-Planner + DeepMap + Flare-Hunt ----------
  function renderDataCenterTab() {
    const out = $("studioDcOutput");
    const engine = getEngine();
    if (!out || !engine || !studio.network) return;
    const dc = engine.evaluateDataCenterSite(studio.network, studio.dcHubId, {
      blockedChokepoints: studio.blockedChokepoints,
    });
    out.innerHTML = `
      <div class="studio-kpi-grid">
        <div class="studio-kpi"><span>SITING SCORE</span><b>${esc(dc.composite_score)}/100</b><small>${esc(dc.verdict.replace(/_/g, " "))}</small></div>
        <div class="studio-kpi"><span>AI GRID POWER</span><b>${esc(dc.power_gw)} GW</b><small>Redundancy ${esc(dc.grid_redundancy)}%</small></div>
        <div class="studio-kpi"><span>COOLING / WATER</span><b>${esc(dc.cooling_score)}/100</b><small>Water stress: ${esc(dc.water_stress)}</small></div>
        <div class="studio-kpi"><span>DEEPMAP HAZARD</span><b>${esc(dc.deepmap_hazard_index)}/100</b><small>Quake ${esc(dc.seismic_risk)} · Fire ${esc(dc.wildfire_risk)}</small></div>
      </div>
      <div class="studio-row"><span>HARDWARE-BOX GPU SUPPLY</span><b>${esc(dc.gpu_supply_score)}/100 · ~${esc(dc.storage_cover_days)}d reserve buffer</b><small>${esc(dc.siting_notes)}</small></div>
    `;
  }

  // ---------- 6. Instant '/' Search Box ----------
  function buildSearchIndex() {
    if (!studio.network) return [];
    const items = [];
    (studio.network.nodes || []).forEach((n) => {
      const resKeys = Object.keys(n.resources || {}).join(" ");
      const storageTxt = (n.storage_reserves || []).map((s) => s.facility).join(" ");
      items.push({
        kind: "HUB",
        title: n.name,
        sub: `${n.region} · ${Object.keys(n.resources || {}).length} resources · ~${Math.min(...(n.storage_reserves || [{ days_cover: 30 }]).map((s) => s.days_cover))}d reserve`,
        haystack: `${n.id} ${n.name} ${n.region} ${resKeys} ${storageTxt}`.toLowerCase(),
        action: () => {
          if (window.PipeWebLanding) window.PipeWebLanding.focusHub(n.id);
        },
      });
    });
    (studio.network.resource_catalog || []).forEach((r) => {
      items.push({
        kind: "RESOURCE",
        title: r.name,
        sub: `${r.category.replace(/_/g, " ").toUpperCase()} · Click to filter map & simulate`,
        haystack: `${r.id} ${r.name} ${r.category} ${(r.hardware_keywords || []).join(" ")}`.toLowerCase(),
        action: () => {
          studio.resourceId = r.id;
          if ($("studioResSel")) $("studioResSel").value = r.id;
          if (window.PipeWebLanding) window.PipeWebLanding.setResourceLens(r.category);
          setDrawerOpen(true, "flow");
        },
      });
    });
    (studio.network.historical_and_strategic_routes || []).forEach((rt) => {
      items.push({
        kind: "ROUTE",
        title: rt.name,
        sub: `${rt.era} · ~${rt.transit_days}d · ${(rt.commodities || []).slice(0, 4).join(", ")}`,
        haystack: `${rt.id} ${rt.name} ${rt.era} ${(rt.commodities || []).join(" ")} ${(rt.waypoints || []).map((w) => w.name).join(" ")}`.toLowerCase(),
        action: () => drawStrategicRouteGroup(rt.id),
      });
    });
    return items;
  }

  function wireSearchBox() {
    const input = $("atlasSearchInput");
    const box = $("atlasSearchResults");
    if (!input || !box) return;
    let index = [];
    const renderMatches = (query) => {
      const q = String(query || "").trim().toLowerCase();
      if (!q) {
        box.hidden = true;
        return;
      }
      if (!index.length) index = buildSearchIndex();
      const hits = index.filter((item) => item.haystack.includes(q)).slice(0, 8);
      if (!hits.length) {
        box.innerHTML = `<div class="search-empty">No matching hub, resource, or trade route for "${esc(query)}"</div>`;
        box.hidden = false;
        return;
      }
      box.innerHTML = hits
        .map(
          (h, idx) =>
            `<button type="button" class="search-hit" data-hit-idx="${idx}"><span class="search-kind">${esc(h.kind)}</span><div><strong>${esc(h.title)}</strong><small>${esc(h.sub)}</small></div></button>`
        )
        .join("");
      box.hidden = false;
      box.querySelectorAll(".search-hit").forEach((btn) => {
        btn.addEventListener("click", () => {
          const hit = hits[Number(btn.dataset.hitIdx)];
          box.hidden = true;
          input.value = "";
          if (hit) hit.action();
        });
      });
    };
    input.addEventListener("input", () => renderMatches(input.value));
    input.addEventListener("focus", () => {
      if (input.value.trim()) renderMatches(input.value);
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".atlas-search-wrap")) box.hidden = true;
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        input.focus();
      } else if (e.key === "Escape") {
        box.hidden = true;
        if (studio.open) setDrawerOpen(false);
      }
    });
  }

  // ---------- 7. Live Keyless Feeds: USGS Earthquakes (DeepMap) + Open-Meteo (Hydro-Glance) ----------
  async function toggleLiveQuakes() {
    const btn = $("liveHazardsBtn");
    const map = getMap();
    if (!map || !window.L) return;
    if (studio.quakesActive) {
      studio.quakesActive = false;
      clearLayer("quakeLayer");
      if (btn) btn.setAttribute("aria-pressed", "false");
      toast("Live USGS seismic layer hidden");
      return;
    }
    if (btn) btn.textContent = "LOADING…";
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson", {
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
      const geo = await res.json();
      const features = Array.isArray(geo.features) ? geo.features.slice(0, 60) : [];
      clearLayer("quakeLayer");
      const group = L.layerGroup().addTo(map);
      features.forEach((f) => {
        const coords = f.geometry && f.geometry.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return;
        const [lon, lat, depth] = coords;
        const mag = Number(f.properties?.mag || 4.5);
        const place = f.properties?.place || "Seismic event";
        const ring = L.circleMarker([lat, lon], {
          radius: Math.max(5, Math.min(18, (mag - 3.5) * 4.2)),
          color: "#ffffff",
          weight: 1.6,
          fillColor: "#ffffff",
          fillOpacity: 0.22,
          className: "live-quake-ring",
        }).addTo(group);
        ring.bindTooltip(`<b>M${mag.toFixed(1)} EARTHQUAKE (USGS LIVE)</b><br>${esc(place)} · Depth ${Math.round(depth || 0)} km`, {
          direction: "top",
        });
      });
      studio.quakeLayer = group;
      studio.quakesActive = true;
      if (btn) {
        btn.innerHTML = `<span>QUAKES (${features.length})</span>`;
        btn.setAttribute("aria-pressed", "true");
      }
      setStatus(`DeepMap Live: ${features.length} USGS M4.5+ earthquakes (24h)`, "live");
      toast(`Loaded ${features.length} live USGS M4.5+ earthquakes`);
    } catch (err) {
      if (btn) {
        btn.innerHTML = "<span>LIVE QUAKES</span>";
        btn.setAttribute("aria-pressed", "false");
      }
      toast("USGS live seismic feed unavailable offline");
    }
  }

  async function hydrateHydroTelemetry({ el, lat, lon, nodeId }) {
    if (!el || typeof fetch !== "function") return;
    if (studio.hydroCache.has(nodeId)) {
      el.innerHTML = studio.hydroCache.get(nodeId);
      return;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,wind_speed_10m,precipitation`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      const cur = json.current || {};
      const temp = cur.temperature_2m != null ? `${cur.temperature_2m}°C` : "—";
      const wind = cur.wind_speed_10m != null ? `${cur.wind_speed_10m} km/h` : "—";
      const rain = cur.precipitation != null ? `${cur.precipitation} mm` : "0 mm";
      const html = `<b>Hydro-Glance Live (Open-Meteo):</b> ${esc(temp)} · Wind ${esc(wind)} · Precip ${esc(rain)}`;
      studio.hydroCache.set(nodeId, html);
      el.innerHTML = html;
    } catch (_) {
      el.textContent = "Hydro-Glance live feed standby (offline or rate-limited)";
    }
  }

  // ---------- 8. Animated Monochrome Ships, Aircraft, Trains, Trucks, Caravans & Pulses ----------
  const vehicleState = {
    enabled: true,
    rafId: null,
    layer: null,
    fleet: [],
    lastTs: 0,
    activeStrategicGroup: null,
  };

  function vehicleSvg(kind) {
    if (kind === "sea" || kind === "ship") {
      return '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L16 8 L15.2 19 L12 22 L8.8 19 L8 8 Z" fill="#ffffff" stroke="#000000" stroke-width="1.3"/><rect x="10.4" y="10" width="3.2" height="5.2" fill="#000000"/></svg>';
    }
    if (kind === "air" || kind === "plane") {
      return '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L14 9 L21 12.5 L21 14.5 L14 13 L13.5 19 L16.5 20.5 L16.5 22 L12 21 L7.5 22 L7.5 20.5 L10.5 19 L10 13 L3 14.5 L3 12.5 L10 9 Z" fill="#ffffff" stroke="#000000" stroke-width="1"/></svg>';
    }
    if (kind === "rail" || kind === "train") {
      return '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="7" y="3" width="10" height="18" rx="2" fill="#ffffff" stroke="#000000" stroke-width="1.3"/><rect x="9" y="5.5" width="6" height="4" fill="#000000"/><circle cx="9.5" cy="17.5" r="1.2" fill="#000000"/><circle cx="14.5" cy="17.5" r="1.2" fill="#000000"/></svg>';
    }
    if (kind === "road" || kind === "truck") {
      return '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="7.5" y="3.5" width="9" height="17" rx="1.5" fill="#ffffff" stroke="#000000" stroke-width="1.3"/><rect x="9" y="5" width="6" height="3.2" fill="#000000"/><line x1="7.5" y1="10" x2="16.5" y2="10" stroke="#000000" stroke-width="1.2"/></svg>';
    }
    if (kind === "caravan") {
      return '<svg viewBox="0 0 24 24" width="18" height="18"><polygon points="12,3 20,12 12,21 4,12" fill="#ffffff" stroke="#000000" stroke-width="1.4"/><circle cx="12" cy="12" r="2.8" fill="#000000"/></svg>';
    }
    // pipe or digital optical pulse
    return '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="6" fill="#ffffff" stroke="#000000" stroke-width="1.6"/><circle cx="12" cy="12" r="2.2" fill="#000000"/></svg>';
  }

  function interpolatePolyline(pts, t) {
    if (!pts || pts.length < 2) return { lat: 0, lon: 0, angle: 0 };
    const segs = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const dLat = pts[i][0] - pts[i - 1][0];
      const dLon = pts[i][1] - pts[i - 1][1];
      const len = Math.hypot(dLat, dLon) || 0.001;
      segs.push({ a: pts[i - 1], b: pts[i], len });
      total += len;
    }
    let dist = ((t % 1) + 1) % 1 * total;
    for (const s of segs) {
      if (dist <= s.len || s === segs[segs.length - 1]) {
        const f = Math.max(0, Math.min(1, dist / s.len));
        const lat = s.a[0] + (s.b[0] - s.a[0]) * f;
        const lon = s.a[1] + (s.b[1] - s.a[1]) * f;
        const angle = (Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) * 180) / Math.PI;
        return { lat, lon, angle };
      }
      dist -= s.len;
    }
    return { lat: pts[0][0], lon: pts[0][1], angle: 0 };
  }

  function stopVehicleFleet() {
    if (vehicleState.rafId) cancelAnimationFrame(vehicleState.rafId);
    vehicleState.rafId = null;
    const map = getMap();
    if (vehicleState.layer && map && map.hasLayer(vehicleState.layer)) {
      map.removeLayer(vehicleState.layer);
    }
    vehicleState.layer = null;
    vehicleState.fleet = [];
  }

  function spawnVehicleFleet(routesSpec) {
    stopVehicleFleet();
    const map = getMap();
    if (!vehicleState.enabled || !map || !window.L || !routesSpec.length) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const group = L.layerGroup().addTo(map);
    const fleet = [];
    routesSpec.forEach((spec) => {
      const count = spec.count || 3;
      for (let i = 0; i < count; i++) {
        const phase = i / count;
        const pos = interpolatePolyline(spec.pts, phase);
        const icon = L.divIcon({
          className: "pipeweb-vehicle-icon",
          html: `<div class="pipeweb-vehicle-wrap" style="transform:rotate(${pos.angle.toFixed(1)}deg)">${vehicleSvg(spec.kind)}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        const marker = L.marker([pos.lat, pos.lon], { icon, zIndexOffset: 380 }).addTo(group);
        marker.bindTooltip(
          `<b>${esc(spec.vehicleLabel)}</b> · ${esc(spec.routeName)}<br><small>Modeled corridor traffic (illustrative) · Connect AIS/ADS-B in Settings for live transponders</small>`,
          { direction: "top", offset: [0, -10] }
        );
        fleet.push({ marker, pts: spec.pts, phase, speed: spec.speed || 0.028 });
      }
    });
    vehicleState.layer = group;
    vehicleState.fleet = fleet;
    vehicleState.lastTs = performance.now();
    if (reduce) return;

    function tick(ts) {
      const dt = Math.min(0.1, Math.max(0.001, (ts - vehicleState.lastTs) / 1000));
      vehicleState.lastTs = ts;
      for (const v of vehicleState.fleet) {
        v.phase = (v.phase + v.speed * dt) % 1;
        const pos = interpolatePolyline(v.pts, v.phase);
        v.marker.setLatLng([pos.lat, pos.lon]);
        const wrap = v.marker.getElement()?.querySelector(".pipeweb-vehicle-wrap");
        if (wrap) wrap.style.transform = `rotate(${pos.angle.toFixed(1)}deg)`;
      }
      vehicleState.rafId = requestAnimationFrame(tick);
    }
    vehicleState.rafId = requestAnimationFrame(tick);
  }

  function syncVehiclesForLayer(layerName) {
    vehicleState.activeStrategicGroup = null;
    const corridors = window.PipeWebLanding && window.PipeWebLanding.getCorridors ? window.PipeWebLanding.getCorridors() : null;
    if (!corridors || !corridors[layerName]) return;
    const labels = {
      sea: "CARGO VESSEL / TANKER",
      air: "FREIGHT AIRCRAFT",
      rail: "FREIGHT TRAIN",
      road: "LOGISTICS TRUCK",
      pipe: "HYDRAULIC FLOW PULSE",
      digital: "OPTICAL FIBER PACKET",
    };
    const speeds = { sea: 0.024, air: 0.055, rail: 0.032, road: 0.035, pipe: 0.045, digital: 0.075 };
    const specs = (corridors[layerName].routes || []).map((r) => ({
      pts: r.points,
      kind: layerName,
      routeName: r.name,
      vehicleLabel: labels[layerName] || "CORRIDOR VEHICLE",
      speed: speeds[layerName] || 0.03,
      count: 3,
    }));
    spawnVehicleFleet(specs);
  }

  function syncVehiclesForStrategicRoutes(matchingRoutes) {
    const specs = (matchingRoutes || []).map((r) => {
      const kind =
        r.id === "silk_road_land"
          ? "caravan"
          : r.id === "bri_rail" || r.id === "instc"
            ? "rail"
            : "ship";
      const label =
        kind === "caravan"
          ? "SILK ROAD CARAVAN"
          : kind === "rail"
            ? "EURASIAN FREIGHT TRAIN"
            : "STRATEGIC CARGO VESSEL";
      return {
        pts: (r.waypoints || []).map((w) => [w.lat, w.lon]),
        kind,
        routeName: r.name,
        vehicleLabel: label,
        speed: kind === "caravan" ? 0.022 : 0.034,
        count: 3,
      };
    });
    spawnVehicleFleet(specs);
  }

  // ---------- 9. 1-Click Crisis Playbooks ----------
  const PLAYBOOKS = {
    taiwan_gpu: {
      source: "tw-hsinchu",
      sink: "in-west-south",
      resource: "gpu_advanced_logic",
      chokes: ["taiwan_strait"],
      fly: [23.5, 108, 3],
      msg: "Playbook: Taiwan Strait GPU Blockade — 100% direct <5nm flow loss, checking reserve cover",
    },
    hormuz_oil: {
      source: "me-gulf-hormuz",
      sink: "in-west-south",
      resource: "crude_oil",
      chokes: ["hormuz"],
      fly: [23.5, 64, 4],
      msg: "Playbook: Strait of Hormuz Closure — crude shock vs India ISPRL caverns & Fujairah bypass",
    },
    suez_imec: {
      source: "in-west-south",
      sink: "eu-rotterdam-eindhoven",
      resource: "all",
      chokes: ["suez"],
      fly: [32, 38, 3],
      routeOverlay: "imec",
      msg: "Playbook: Suez Shutdown — plotting IMEC overland rail-sea bypass",
    },
    malacca_chips: {
      source: "cn-baotou-shenzhen",
      sink: "in-west-south",
      resource: "pcb_substrate",
      chokes: ["malacca"],
      fly: [14, 96, 3],
      msg: "Playbook: Malacca Strait Jam — PCB & electronics bottleneck stress",
    },
    panama_drought: {
      source: "sa-andes-brazil",
      sink: "us-west-gulf",
      resource: "copper",
      chokes: ["panama"],
      fly: [12, -82, 3],
      msg: "Playbook: Panama Canal Drought — Americas copper, lithium & grain reroute stress",
    },
    reset_normal: {
      source: "tw-hsinchu",
      sink: "in-west-south",
      resource: "gpu_advanced_logic",
      chokes: [],
      fly: [22, 15, 2],
      msg: "Reset to normal baseline global flows",
    },
  };

  function runCrisisPlaybook(key) {
    const pb = PLAYBOOKS[key];
    if (!pb) return;
    studio.sourceId = pb.source;
    studio.sinkId = pb.sink;
    studio.resourceId = pb.resource;
    studio.blockedChokepoints = [...pb.chokes];
    studio.upgradedPipes = {};
    if ($("studioSrcSel")) $("studioSrcSel").value = pb.source;
    if ($("studioDstSel")) $("studioDstSel").value = pb.sink;
    if ($("studioResSel")) $("studioResSel").value = pb.resource;
    document.querySelectorAll("[data-studio-choke]").forEach((cb) => {
      cb.checked = pb.chokes.includes(cb.dataset.studioChoke);
    });
    if (pb.routeOverlay) drawStrategicRouteGroup(pb.routeOverlay);
    else clearLayer("strategicRouteLayer");
    renderFlowAndMapArcs();
    const map = getMap();
    if (map && pb.fly) map.flyTo([pb.fly[0], pb.fly[1]], pb.fly[2], { duration: 0.7 });
    toast(pb.msg);
  }

  // ---------- 10. 2,000-Year Interactive Trade Timeline ----------
  const TIMELINE_ERAS = [
    {
      label: "130 BCE · ANCIENT LAND SILK ROAD",
      desc: "Han Dynasty to Rome: silk, paper, silver & horses carried by oasis caravans from Xi'an through Samarkand, Merv & Baghdad to Venice.",
      route: "silk_road_land",
    },
    {
      label: "1500 CE · MARITIME SILK & SPICE ERA",
      desc: "Monsoon-driven Indian Ocean sailing ships linking Quanzhou, Malacca, Calicut/Muziris, Hormuz & Aden to Europe.",
      route: "silk_road_maritime",
    },
    {
      label: "1950 · INDUSTRIAL OIL & CANAL ERA",
      desc: "Global crude oil tankers, bulk grain carriers & Suez/Panama maritime trunks power post-war industrial expansion.",
      layer: "sea",
    },
    {
      label: "2027 · AI GPU, HBM & CHOKEPOINT ERA",
      desc: "Leading-edge <5nm AI GPUs, HBM3E memory, EUV lithography & subsea fiber concentrated across Taiwan, Korea, Japan, US & Europe.",
      layer: "air",
    },
    {
      label: "2035 · IMEC, INSTC & ARCTIC RESILIENCE",
      desc: "Multi-corridor redundancy bypassing single-point maritime straits via IMEC rail, INSTC Caspian trunks, Eurasian rail & seasonal Arctic lanes.",
      route: "imec_instc",
    },
  ];

  function applyTimelineEra(index) {
    const era = TIMELINE_ERAS[Number(index)] || TIMELINE_ERAS[3];
    if ($("timelineEraLabel")) $("timelineEraLabel").textContent = era.label;
    if ($("timelineEraDesc")) $("timelineEraDesc").textContent = era.desc;
    if (era.route) {
      drawStrategicRouteGroup(era.route);
    } else if (era.layer && window.PipeWebLanding && window.PipeWebLanding.setLayer) {
      clearLayer("strategicRouteLayer");
      window.PipeWebLanding.setLayer(era.layer);
      syncVehiclesForLayer(era.layer);
    }
  }

  // ---------- 11. Keyless Live Hydro-Glance Flood & River Discharge Layer ----------
  const WATER_BASINS = [
    { name: "Indus / West India Shelf", lat: 21.1, lon: 72.8 },
    { name: "Yangtze / Shanghai Delta", lat: 31.2, lon: 121.4 },
    { name: "Rhine / Rotterdam Port", lat: 51.9, lon: 4.5 },
    { name: "Mississippi / US Gulf", lat: 29.9, lon: -90.1 },
    { name: "Panama Chagres Basin", lat: 9.1, lon: -79.7 },
    { name: "Nile / Suez Delta", lat: 30.1, lon: 31.2 },
    { name: "Amazon / Brazil Basin", lat: -3.1, lon: -60.0 },
    { name: "Mekong / SE Asia", lat: 10.5, lon: 105.6 },
  ];
  studio.waterLayer = null;
  studio.waterActive = false;

  async function toggleLiveWater() {
    const btn = $("liveWaterBtn");
    const map = getMap();
    if (!map || !window.L) return;
    if (studio.waterActive) {
      studio.waterActive = false;
      clearLayer("waterLayer");
      if (btn) {
        btn.innerHTML = "<span>WATER</span>";
        btn.setAttribute("aria-pressed", "false");
      }
      toast("Hydro-Glance live water layer hidden");
      return;
    }
    if (btn) btn.textContent = "LOADING…";
    try {
      const lats = WATER_BASINS.map((b) => b.lat).join(",");
      const lons = WATER_BASINS.map((b) => b.lon).join(",");
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(
        `https://flood-api.open-meteo.com/v1/flood?latitude=${lats}&longitude=${lons}&daily=river_discharge&forecast_days=1`,
        { signal: ctrl.signal }
      );
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Flood API HTTP ${res.status}`);
      const payload = await res.json();
      const list = Array.isArray(payload) ? payload : [payload];
      clearLayer("waterLayer");
      const group = L.layerGroup().addTo(map);
      list.forEach((item, idx) => {
        const b = WATER_BASINS[idx];
        if (!b) return;
        const discharge = item?.daily?.river_discharge?.[0];
        const val = discharge != null ? Number(discharge) : null;
        const badgeText = val != null ? `${Math.round(val).toLocaleString()} m³/s` : "N/A";
        const statusTag = val == null ? "STANDBY" : val > 8000 ? "HIGH DISCHARGE" : val < 40 ? "LOW FLOW / DROUGHT WATCH" : "NORMAL FLOW";
        const ring = L.circleMarker([b.lat, b.lon], {
          radius: val != null ? Math.max(6, Math.min(18, Math.log10(1 + val) * 4.2)) : 7,
          color: "#ffffff",
          weight: 1.8,
          dashArray: "3 3",
          fillColor: "#ffffff",
          fillOpacity: 0.16,
        }).addTo(group);
        ring.bindTooltip(
          `<b>HYDRO-GLANCE LIVE · ${esc(b.name)}</b><br>River discharge: ${esc(badgeText)} · ${esc(statusTag)}<br><small>Source: Open-Meteo Global Flood API (Keyless)</small>`,
          { direction: "top" }
        );
      });
      studio.waterLayer = group;
      studio.waterActive = true;
      if (btn) {
        btn.innerHTML = `<span>WATER (${list.length})</span>`;
        btn.setAttribute("aria-pressed", "true");
      }
      setStatus(`Hydro-Glance Live: ${list.length} global river/canal discharge basins`, "live");
      toast(`Loaded ${list.length} live Hydro-Glance river discharge basins`);
    } catch (_) {
      if (btn) {
        btn.innerHTML = "<span>WATER</span>";
        btn.setAttribute("aria-pressed", "false");
      }
      toast("Hydro-Glance live flood feed unavailable offline");
    }
  }

  // ---------- 12. 1-Click Research Brief JSON Export ----------
  function exportResearchReport() {
    const engine = getEngine();
    if (!engine || !studio.network) return;
    const params = {
      source: studio.sourceId,
      sink: studio.sinkId,
      resource: studio.resourceId,
      blockedChokepoints: studio.blockedChokepoints,
      upgradedPipes: studio.upgradedPipes,
    };
    const bom = parseBomTextarea($("studioBomInput") ? $("studioBomInput").value : "");
    const report = {
      generated_at: new Date().toISOString(),
      atlas: "Pipe-Web Unified Monochrome Atlas",
      scenario: params,
      max_flow_min_cut: engine.computeMaxFlowMinCut(studio.network, params),
      loss_and_damage: engine.computeDisruptionLossDamage(studio.network, params),
      ranked_paths: engine.rankResourcePaths(studio.network, params),
      hardware_box_bom_check: engine.evaluateHardwareBomAvailability(studio.network, bom, {
        destination: studio.sinkId,
        blockedChokepoints: studio.blockedChokepoints,
      }),
      data_center_planner_audit: engine.evaluateDataCenterSite(studio.network, studio.dcHubId, {
        blockedChokepoints: studio.blockedChokepoints,
      }),
      strategic_trade_routes: engine.compareStrategicRoutes(studio.network),
      sources: studio.network.almanac_sources || [],
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pipeweb-research-brief-${studio.sourceId}-to-${studio.sinkId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Exported Pipe-Web JSON research brief");
  }

  // ---------- 13. Wire Events ----------
  function initStudio(networkData) {
    studio.network = networkData;
    populateStudioSelectors();
    if (vehicleState.enabled) {
      const curLayer = window.PipeWebLanding && window.PipeWebLanding.getActiveLayer ? window.PipeWebLanding.getActiveLayer() : "sea";
      syncVehiclesForLayer(curLayer);
    }
  }

  if ($("studioToggleBtn")) $("studioToggleBtn").addEventListener("click", () => setDrawerOpen(!studio.open));
  if ($("studioCloseBtn")) $("studioCloseBtn").addEventListener("click", () => setDrawerOpen(false));
  if ($("studioExportBtn")) $("studioExportBtn").addEventListener("click", exportResearchReport);
  if ($("liveHazardsBtn")) $("liveHazardsBtn").addEventListener("click", toggleLiveQuakes);
  if ($("liveWaterBtn")) $("liveWaterBtn").addEventListener("click", toggleLiveWater);
  if ($("vehiclesToggleBtn")) {
    $("vehiclesToggleBtn").addEventListener("click", () => {
      vehicleState.enabled = !vehicleState.enabled;
      $("vehiclesToggleBtn").setAttribute("aria-pressed", String(vehicleState.enabled));
      if (!vehicleState.enabled) {
        stopVehicleFleet();
        toast("Modeled corridor vehicles hidden");
      } else if (vehicleState.activeStrategicGroup) {
        syncVehiclesForStrategicRoutes(vehicleState.activeStrategicGroup);
        toast("Modeled corridor vehicles enabled");
      } else {
        const curLayer = window.PipeWebLanding && window.PipeWebLanding.getActiveLayer ? window.PipeWebLanding.getActiveLayer() : "sea";
        syncVehiclesForLayer(curLayer);
        toast("Modeled corridor vehicles enabled");
      }
    });
  }
  if ($("tradeTimelineSlider")) {
    $("tradeTimelineSlider").addEventListener("input", (e) => applyTimelineEra(e.target.value));
  }
  document.querySelectorAll("[data-playbook]").forEach((btn) => {
    btn.addEventListener("click", () => runCrisisPlaybook(btn.dataset.playbook));
  });

  document.querySelectorAll(".studio-tab").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.studioTab));
  });
  document.querySelectorAll("[data-open-studio]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if ($("landingMenu")) $("landingMenu").hidden = true;
      setDrawerOpen(true, link.dataset.openStudio);
    });
  });

  if ($("studioSrcSel")) {
    $("studioSrcSel").addEventListener("change", (e) => {
      studio.sourceId = e.target.value;
      renderFlowAndMapArcs();
    });
  }
  if ($("studioDstSel")) {
    $("studioDstSel").addEventListener("change", (e) => {
      studio.sinkId = e.target.value;
      renderFlowAndMapArcs();
      if (studio.activeTab === "hardware") renderHardwareTab();
    });
  }
  if ($("studioResSel")) {
    $("studioResSel").addEventListener("change", (e) => {
      studio.resourceId = e.target.value;
      renderFlowAndMapArcs();
    });
  }
  if ($("studioDcHubSel")) {
    $("studioDcHubSel").addEventListener("change", (e) => {
      studio.dcHubId = e.target.value;
      renderDataCenterTab();
    });
  }
  if ($("studioRunBomBtn")) {
    $("studioRunBomBtn").addEventListener("click", renderHardwareTab);
  }
  document.querySelectorAll("[data-studio-choke]").forEach((cb) => {
    cb.addEventListener("change", () => {
      studio.blockedChokepoints = Array.from(document.querySelectorAll("[data-studio-choke]:checked")).map(
        (x) => x.dataset.studioChoke
      );
      if (studio.activeTab === "flow") renderFlowAndMapArcs();
      else if (studio.activeTab === "hardware") renderHardwareTab();
      else if (studio.activeTab === "datacenter") renderDataCenterTab();
    });
  });

  window.addEventListener("pipeweb:network-ready", (e) => {
    if (e.detail && e.detail.network) initStudio(e.detail.network);
  });
  window.addEventListener("pipeweb:layer-changed", (e) => {
    if (e.detail && e.detail.layer) syncVehiclesForLayer(e.detail.layer);
  });
  window.addEventListener("pipeweb:open-studio", (e) => {
    const { tab, nodeId } = e.detail || {};
    if (nodeId) {
      if (tab === "datacenter") {
        studio.dcHubId = nodeId;
        if ($("studioDcHubSel")) $("studioDcHubSel").value = nodeId;
      } else if (nodeId !== studio.sinkId) {
        studio.sourceId = nodeId;
        if ($("studioSrcSel")) $("studioSrcSel").value = nodeId;
      }
    }
    setDrawerOpen(true, tab || "flow");
  });
  window.addEventListener("pipeweb:strategic-route", (e) => {
    const { group, button } = e.detail || {};
    document.querySelectorAll("#layerTray .layer-pill").forEach((b) => {
      b.classList.toggle("active", b === button);
      b.setAttribute("aria-pressed", String(b === button));
    });
    drawStrategicRouteGroup(group);
    if (studio.network) {
      const matching = (studio.network.historical_and_strategic_routes || []).filter(
        (r) => r.group === group || r.id === group
      );
      vehicleState.activeStrategicGroup = matching;
      syncVehiclesForStrategicRoutes(matching);
    }
  });
  window.addEventListener("pipeweb:clear-strategic-route", () => {
    clearLayer("strategicRouteLayer");
    vehicleState.activeStrategicGroup = null;
  });
  window.addEventListener("pipeweb:hydrate-hydro", (e) => {
    if (e.detail) hydrateHydroTelemetry(e.detail);
  });

  wireSearchBox();
  if (window.PipeWebLanding && window.PipeWebLanding.getNetwork()) {
    initStudio(window.PipeWebLanding.getNetwork());
  }
})();
