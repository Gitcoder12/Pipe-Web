/* Pipe-Web Monochrome Global Resource, GPU & Hydraulic Flow Engine
 * Frostpunk / Strategy-map aesthetic: pure Black & White contrast, numbers on every region,
 * water-in-pipes Max-Flow / Min-Cut bottleneck detection, Fastest/Widest/Resilient path ranking,
 * 1-click Pipe Upgrade simulator, Hardware-Box BOM check, and in-app Almanac.
 */
(() => {
  "use strict";
  const root = document.getElementById("worldEngine");
  if (!root || typeof window === "undefined") return;
  const engine = window.PipeWebResourceEngine;
  if (!engine) return;

  const $ = (id) => root.querySelector("#" + id);
  const NS = "http://www.w3.org/2000/svg";

  const LENS_ORDER = ["all", "gpus_hardware", "energy", "critical_minerals", "food_water"];
  const LENS_LABELS = {
    all: "ALL RESOURCES",
    gpus_hardware: "GPUs & HARDWARE",
    energy: "ENERGY",
    critical_minerals: "MINERALS",
    food_water: "FOOD & WATER",
  };

  let network = null;
  let activeLens = "all";
  let selectedNodeId = "tw-hsinchu";
  let sourceId = "tw-hsinchu";
  let sinkId = "in-west-south";
  let activeResource = "gpu_advanced_logic";
  let paused = false;
  let showNumbers = true;
  let bottlenecksOnly = false;
  let blockedChokepoints = [];
  let upgradedPipes = {};

  const mapBox = $("worldMap");
  if (!mapBox) return;
  const svg = el("svg", {
    viewBox: "0 0 960 520",
    role: "img",
    "aria-label": "Monochrome global resource, GPU, and hydraulic pipe flow map",
  });
  mapBox.replaceChildren(svg);

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
    if (parent) parent.appendChild(n);
    return n;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function resourcesInLens(lens) {
    if (!network) return [];
    return (network.resource_catalog || []).filter((r) => lens === "all" || r.category === lens);
  }

  function nodePrimaryBadge(node) {
    const resMap = node.resources || {};
    if (activeResource !== "all" && resMap[activeResource]) {
      return `${activeResource.replace(/_/g, " ").slice(0, 8).toUpperCase()} ${resMap[activeResource].approx}`;
    }
    const allowed = new Set(resourcesInLens(activeLens).map((r) => r.id));
    for (const [rid, info] of Object.entries(resMap)) {
      if (allowed.has(rid)) {
        return info.approx;
      }
    }
    const first = Object.values(resMap)[0];
    return first ? first.approx : "HUB";
  }

  function drawWorldContinents() {
    el("rect", { x: 0, y: 0, width: 960, height: 520, fill: "#070707" }, svg);
    // Subtle monochrome cartographic graticule
    for (let x = 40; x < 960; x += 60) {
      el("path", { d: `M${x} 0V520`, stroke: "#ffffff", "stroke-opacity": ".05", "stroke-width": 1 }, svg);
    }
    for (let y = 40; y < 520; y += 60) {
      el("path", { d: `M0 ${y}H960`, stroke: "#ffffff", "stroke-opacity": ".05", "stroke-width": 1 }, svg);
    }
    // Crisp minimalist monochrome continent silhouettes
    const continents = [
      "M75 95 L235 80 280 150 235 235 165 250 110 205 70 155Z", // North America
      "M225 275 L315 280 340 345 295 450 255 460 235 375 215 315Z", // South America
      "M410 95 L515 80 545 145 500 185 430 180 400 140Z", // Europe
      "M415 205 L535 210 565 285 520 420 465 415 435 320 400 265Z", // Africa
      "M535 110 L765 95 855 155 835 245 755 295 660 290 565 245 530 175Z", // Asia + Middle East + India
      "M755 355 L865 350 885 425 820 455 750 425Z", // Australia
    ];
    continents.forEach((d) =>
      el(
        "path",
        {
          d,
          fill: "#141414",
          stroke: "#525252",
          "stroke-width": 1.3,
        },
        svg
      )
    );
  }

  function renderAll() {
    if (!network) return;
    svg.replaceChildren();
    drawWorldContinents();

    const flowRes = engine.computeMaxFlowMinCut(network, {
      source: sourceId,
      sink: sinkId,
      resource: activeResource,
      blockedChokepoints,
      upgradedPipes,
    });
    const ranked = engine.rankResourcePaths(network, {
      source: sourceId,
      sink: sinkId,
      resource: activeResource,
      blockedChokepoints,
      upgradedPipes,
    });
    const upgrades = engine.recommendPipeUpgrades(network, {
      source: sourceId,
      sink: sinkId,
      resource: activeResource,
      blockedChokepoints,
    });

    const nodeById = new Map((network.nodes || []).map((n) => [n.id, n]));
    const flowById = new Map(flowRes.edge_flows.map((e) => [e.id, e]));
    const activeEdges = engine.filterCorridors(network, {
      resource: activeResource,
      blockedChokepoints,
      upgradedPipes,
    });

    const lossRes = typeof engine.computeDisruptionLossDamage === "function"
      ? engine.computeDisruptionLossDamage(network, {
          source: sourceId,
          sink: sinkId,
          resource: activeResource,
          blockedChokepoints,
          upgradedPipes,
        })
      : null;

    // Update monochrome HUD
    if ($("worldHudFlow")) $("worldHudFlow").textContent = `${flowRes.max_flow} units`;
    if ($("worldHudBottlenecks")) $("worldHudBottlenecks").textContent = String(flowRes.bottleneck_pipes.length);
    if ($("worldHudFastest")) {
      $("worldHudFastest").textContent = lossRes
        ? `${lossRes.flow_loss_pct}% loss · ~${lossRes.estimated_transit_loss_pct}% dmg`
        : ranked.fastest
          ? `${ranked.fastest.total_days}d`
          : "SEVERED";
    }
    if ($("worldHudWidest")) {
      $("worldHudWidest").textContent = lossRes
        ? `~${lossRes.destination_min_cover_days}d reserve`
        : ranked.widest
          ? `${ranked.widest.bottleneck_capacity} cap`
          : "0";
    }

    // Draw pipes (width = capacity; dashed bright white = Min-Cut bottleneck)
    activeEdges.forEach((c, idx) => {
      const a = nodeById.get(c.from);
      const b = nodeById.get(c.to);
      if (!a || !b) return;
      const f = flowById.get(c.id);
      const isBottleneck = Boolean(f && f.is_bottleneck);
      const isFlowing = Boolean(f && f.flow > 0);
      if (bottlenecksOnly && !isBottleneck && !isFlowing) return;

      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - (idx % 2 === 0 ? 22 : -18);
      const d = `M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}`;
      const width = Math.max(1.4, Math.min(6.5, c.effective_capacity / 22));

      el(
        "path",
        {
          d,
          fill: "none",
          stroke: isBottleneck ? "#ffffff" : isFlowing ? "#d4d4d4" : "#4a4a4a",
          "stroke-width": isBottleneck ? width + 1.4 : width,
          "stroke-opacity": isBottleneck ? "1" : isFlowing ? ".9" : ".42",
          class: "world-route" + (isBottleneck ? " is-bottleneck" : ""),
        },
        svg
      );

      if (isFlowing && !paused) {
        const dot = el("circle", { r: isBottleneck ? 4.2 : 3.0, fill: "#ffffff" }, svg);
        dot.appendChild(
          el("animateMotion", {
            dur: `${Math.max(1.8, Math.min(6, Number(c.transit_days || 6) * 0.35))}s`,
            repeatCount: "indefinite",
            path: d,
          })
        );
      }

      if (showNumbers && (isBottleneck || isFlowing)) {
        const labelText = isBottleneck
          ? `BOTTLENECK ${f.flow}/${f.capacity}`
          : `${f.flow}/${f.capacity} · ${c.transit_days}d`;
        el(
          "text",
          {
            x: mx,
            y: my - 5,
            "text-anchor": "middle",
            fill: isBottleneck ? "#ffffff" : "#d0d0d0",
            "font-size": isBottleneck ? 11 : 10,
            "font-family": "monospace",
            "font-weight": isBottleneck ? "700" : "500",
          },
          svg
        ).textContent = labelText;
      }
    });

    // Draw nodes with readable SpaceX monochrome numeric badges
    (network.nodes || []).forEach((n) => {
      const isSrc = n.id === sourceId;
      const isSink = n.id === sinkId;
      const isSel = n.id === selectedNodeId;
      const g = el(
        "g",
        {
          class: "world-node" + (isSel ? " selected" : ""),
          tabindex: "0",
          role: "button",
          "aria-label": n.name,
          "data-node": n.id,
        },
        svg
      );
      el(
        "circle",
        {
          cx: n.x,
          cy: n.y,
          r: isSrc || isSink ? 20 : 15,
          fill: isSrc ? "#ffffff" : "#000000",
          stroke: "#ffffff",
          "stroke-width": isSel || isSrc || isSink ? 2.4 : 1.2,
          class: "node-ring",
        },
        g
      );
      el(
        "circle",
        {
          cx: n.x,
          cy: n.y,
          r: 4.5,
          fill: isSrc ? "#000000" : "#ffffff",
        },
        g
      );
      el(
        "text",
        {
          x: n.x,
          y: n.y + 33,
          "text-anchor": "middle",
          fill: "#ffffff",
          "font-size": 11,
          "font-family": "monospace",
          "font-weight": isSrc || isSink || isSel ? "700" : "500",
        },
        g
      ).textContent = n.region.toUpperCase();

      if (showNumbers) {
        const badge = nodePrimaryBadge(n);
        el(
          "text",
          {
            x: n.x,
            y: n.y - 25,
            "text-anchor": "middle",
            fill: "#ffffff",
            "font-size": 10,
            "font-family": "monospace",
          },
          g
        ).textContent = badge;
      }

      g.addEventListener("click", () => {
        selectedNodeId = n.id;
        renderAll();
      });
      g.addEventListener("mouseenter", () => {
        if (selectedNodeId !== n.id) {
          selectedNodeId = n.id;
          renderInspector(nodeById.get(selectedNodeId), flowRes, ranked, upgrades, lossRes);
        }
      });
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectedNodeId = n.id;
          renderAll();
        }
      });
    });

    el("text", { x: 18, y: 24, fill: "#e0e0e0", "font-size": 11, "font-family": "monospace", "letter-spacing": 1.4 }, svg).textContent =
      `MONOCHROME FLOW & STORAGE ATLAS · ${LENS_LABELS[activeLens]} · HOVER OR CLICK ANY HUB`;
    el("text", { x: 18, y: 504, fill: "#9e9e9e", "font-size": 10.5, "font-family": "monospace" }, svg).textContent =
      "PIPE WIDTH = CAPACITY · DASHED = MIN-CUT BOTTLENECK · TOGGLE CHOKEPOINTS ABOVE TO SIMULATE CRISIS LOSS & STORAGE BUFFER";

    renderInspector(nodeById.get(selectedNodeId), flowRes, ranked, upgrades, lossRes);
    renderPathAndHardwarePanels(ranked, lossRes);
  }

  function renderInspector(node, flowRes, ranked, upgrades, lossRes) {
    if (!node) return;
    if ($("worldSelectedName")) $("worldSelectedName").textContent = node.name;
    if ($("worldSelectedRole")) $("worldSelectedRole").textContent = `${node.region} · ${node.role.replace(/_/g, " ")}`;
    if ($("worldSelectedStatus")) {
      const exp = node.loss_and_damage ? `EXPOSURE: ${node.loss_and_damage.crisis_exposure}` : flowRes.status.toUpperCase();
      $("worldSelectedStatus").textContent = exp;
    }
    if ($("worldSelectedSupply")) $("worldSelectedSupply").textContent = `${Object.keys(node.resources || {}).length} resources`;
    if ($("worldSelectedDemand")) $("worldSelectedDemand").textContent = `${flowRes.max_flow} max flow`;

    const resEntries = Object.entries(node.resources || {});
    const reserves = Array.isArray(node.storage_reserves) ? node.storage_reserves : [];
    const ld = node.loss_and_damage || null;
    if ($("worldSelectedDetail")) {
      const resHtml = resEntries
        .map(
          ([rid, r]) =>
            `<div class="world-route-row"><span>${escapeHtml(rid.replace(/_/g, " ").toUpperCase())}</span><b>${escapeHtml(r.approx)}</b><small>Cited: ${escapeHtml(r.exact_cited)} ${escapeHtml(r.unit)} (±${escapeHtml(r.uncertainty_pct)}%, ${escapeHtml(r.year)} · ${escapeHtml(r.source)})</small></div>`
        )
        .join("");
      const storageHtml = reserves.length
        ? `<div class="world-routes-title">STRATEGIC STORAGE AREAS</div>` +
          reserves
            .map(
              (s) =>
                `<div class="world-route-row"><span>${escapeHtml(s.type.toUpperCase())}</span><b>${escapeHtml(s.facility)}</b><small>${escapeHtml(s.capacity)} · ~${escapeHtml(s.days_cover)} days cover (${escapeHtml(s.source)})</small></div>`
            )
            .join("")
        : "";
      const lossHtml = ld
        ? `<div class="world-routes-title">LOSS, DAMAGE &amp; CRISIS PREVENTION</div>` +
          `<div class="world-route-row"><span>TRANSIT LOSS · CRISIS EXPOSURE</span><b>~${escapeHtml(ld.transit_loss_pct)}% loss · ${escapeHtml(ld.crisis_exposure)}</b><small>${escapeHtml(ld.primary_risk)}</small></div>` +
          (ld.prevention_measures || [])
            .map((m) => `<div class="world-route-row"><small>• ${escapeHtml(m)}</small></div>`)
            .join("")
        : "";
      $("worldSelectedDetail").innerHTML = (resHtml + storageHtml + lossHtml) || "Select any region node on the map.";
    }

    const routesBox = $("worldSelectedRoutes");
    if (routesBox) {
      if (!upgrades.recommendations.length) {
        routesBox.innerHTML = `<p>No active Min-Cut bottleneck upgrades (${flowRes.status}).</p>`;
      } else {
        routesBox.innerHTML = upgrades.recommendations
          .map((u) => {
            const isUp = Boolean(upgradedPipes[u.pipe_id]);
            return `<div class="world-route-row">
              <span>${escapeHtml(u.label)}</span>
              <b>+${escapeHtml(u.flow_gain)} MAX FLOW (${escapeHtml(u.base_max_flow)} → ${escapeHtml(u.upgraded_max_flow)})</b>
              <small>${escapeHtml(u.upgrade_label)}</small>
              <button type="button" class="world-upgrade-btn${isUp ? " active" : ""}" data-upgrade-pipe="${escapeHtml(u.pipe_id)}" data-upgrade-pct="${escapeHtml(u.boost_pct)}">${isUp ? "✓ UPGRADE ACTIVE (RESET)" : `SIMULATE +${escapeHtml(u.boost_pct)}% PIPE WIDENING`}</button>
            </div>`;
          })
          .join("");
        routesBox.querySelectorAll("[data-upgrade-pipe]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const pid = btn.getAttribute("data-upgrade-pipe");
            const pct = Number(btn.getAttribute("data-upgrade-pct") || 30);
            if (upgradedPipes[pid]) {
              delete upgradedPipes[pid];
            } else {
              upgradedPipes[pid] = pct;
            }
            renderAll();
          });
        });
      }
    }
  }

  function renderPathAndHardwarePanels(ranked, lossRes) {
    const lossEl = $("worldLossDamage");
    if (lossEl && lossRes) {
      const delayTxt = lossRes.added_delay_days != null ? `+${lossRes.added_delay_days} days reroute delay` : "Direct routes severed";
      const reservesHtml = (lossRes.destination_storage_reserves || [])
        .map((r) => `<div class="world-route-row"><span>DESTINATION STORAGE RESERVE</span><b>${escapeHtml(r.facility)}</b><small>${escapeHtml(r.capacity)} · ~${escapeHtml(r.days_cover)} days buffer</small></div>`)
        .join("");
      const prevHtml = (lossRes.prevention_measures || [])
        .map((p) => `<div class="world-route-row"><small>• ${escapeHtml(p)}</small></div>`)
        .join("");
      lossEl.innerHTML =
        `<div class="world-route-row"><span>DISRUPTION SEVERITY (${escapeHtml(lossRes.source.toUpperCase())} → ${escapeHtml(lossRes.sink.toUpperCase())})</span><b>${escapeHtml(lossRes.severity)} · -${escapeHtml(lossRes.flow_loss_pct)}% FLOW (${escapeHtml(lossRes.baseline_max_flow)} → ${escapeHtml(lossRes.current_max_flow)})</b><small>Est. transit/spoilage loss: ~${escapeHtml(lossRes.estimated_transit_loss_pct)}% · ${escapeHtml(delayTxt)} · Buffer under shock: ~${escapeHtml(lossRes.effective_buffer_days_under_shock)} days</small></div>` +
        reservesHtml +
        prevHtml;
    }

    const pathEl = $("worldPathCompare");
    if (pathEl) {
      if (!ranked.fastest) {
        pathEl.innerHTML = "<p>All corridors severed under current chokepoint outage. Unblock a chokepoint or activate overland/storage bypass.</p>";
      } else {
        const cards = [
          ["FASTEST PATH (MIN DAYS)", ranked.fastest],
          ["WIDEST PIPE (MAX CAPACITY)", ranked.widest],
          ["MOST RESILIENT (LOWEST CHOKEPOINT RISK)", ranked.most_resilient],
        ];
        pathEl.innerHTML = cards
          .map(
            ([title, p]) =>
              `<div class="world-route-row"><span>${title}</span><b>${p.total_days} days · ${p.bottleneck_capacity} cap · ${p.risk_exposure} chokepoints</b><small>${escapeHtml(p.labels.join(" → "))}</small></div>`
          )
          .join("");
      }
    }

    const hwEl = $("worldHardwareCheck");
    if (hwEl) {
      const sampleBom = [
        { name: "AI GPU 3nm Accelerator Die", quantity: 1 },
        { name: "HBM3E 12-Hi Memory Stack", quantity: 8 },
        { name: "ABF Interposer & 16-Layer PCB", quantity: 1 },
        { name: "Copper Vapor Chamber Heatsink", quantity: 1 },
        { name: "GaN Power VRM & Rare Earth Cooling Fan", quantity: 2 },
      ];
      const evalRes = engine.evaluateHardwareBomAvailability(network, sampleBom, {
        destination: sinkId,
        blockedChokepoints,
      });
      hwEl.innerHTML =
        `<div class="world-route-row"><span>HARDWARE-BOX DESIGN CHECK -> ${escapeHtml(sinkId.toUpperCase())}</span><b>${escapeHtml(evalRes.verdict)} (${evalRes.overall_availability_score}/100)</b><small>Live contract: ${escapeHtml(evalRes.contract)}</small></div>` +
        evalRes.components
          .map(
            (c) =>
              `<div class="world-route-row"><span>${escapeHtml(c.component)} (x${c.quantity})</span><b>${escapeHtml(c.status)} · ${c.availability_score}/100</b><small>Resources: ${escapeHtml(c.mapped_resources.join(", "))}</small></div>`
          )
          .join("");
    }

    const almEl = $("worldAlmanac");
    if (almEl && !almEl.dataset.populated) {
      almEl.dataset.populated = "1";
      almEl.innerHTML = (network.almanac_sources || [])
        .map(
          (s) =>
            `<div class="world-route-row"><span>${escapeHtml(s.name)}</span><small>${escapeHtml(s.scope)}</small></div>`
        )
        .join("");
    }
  }

  function populateSelectors() {
    const srcSel = $("worldSourceSel");
    const dstSel = $("worldSinkSel");
    const resSel = $("worldResourceSel");
    if (srcSel && dstSel) {
      const opts = (network.nodes || [])
        .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`)
        .join("");
      srcSel.innerHTML = opts;
      dstSel.innerHTML = opts;
      srcSel.value = sourceId;
      dstSel.value = sinkId;
      srcSel.addEventListener("change", () => {
        sourceId = srcSel.value;
        selectedNodeId = sourceId;
        upgradedPipes = {};
        renderAll();
      });
      dstSel.addEventListener("change", () => {
        sinkId = dstSel.value;
        upgradedPipes = {};
        renderAll();
      });
    }
    if (resSel) {
      resSel.innerHTML =
        '<option value="all">All Resources (Combined Pipes)</option>' +
        (network.resource_catalog || [])
          .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`)
          .join("");
      resSel.value = activeResource;
      resSel.addEventListener("change", () => {
        activeResource = resSel.value;
        upgradedPipes = {};
        renderAll();
      });
    }

    root.querySelectorAll("[data-world-choke]").forEach((cb) => {
      cb.addEventListener("change", () => {
        blockedChokepoints = Array.from(root.querySelectorAll("[data-world-choke]:checked")).map(
          (x) => x.getAttribute("data-world-choke")
        );
        renderAll();
      });
    });

    root.querySelectorAll("[data-world-layer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeLens = btn.getAttribute("data-world-layer") || "all";
        root.querySelectorAll("[data-world-layer]").forEach((x) => x.classList.toggle("active", x === btn));
        renderAll();
      });
    });

    if ($("worldPause")) {
      $("worldPause").addEventListener("click", () => {
        paused = !paused;
        $("worldPause").textContent = paused ? "RESUME FLOW" : "PAUSE FLOW";
        renderAll();
      });
    }
    if ($("worldReset")) {
      $("worldReset").addEventListener("click", () => {
        activeLens = "all";
        paused = false;
        showNumbers = true;
        bottlenecksOnly = false;
        blockedChokepoints = [];
        upgradedPipes = {};
        root.querySelectorAll("[data-world-choke]").forEach((cb) => {
          cb.checked = false;
        });
        root.querySelectorAll("[data-world-layer]").forEach((x) =>
          x.classList.toggle("active", x.getAttribute("data-world-layer") === "all")
        );
        if ($("worldPause")) $("worldPause").textContent = "PAUSE FLOW";
        renderAll();
      });
    }

    window.addEventListener("keydown", (e) => {
      if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "l") {
        activeLens = LENS_ORDER[(LENS_ORDER.indexOf(activeLens) + 1) % LENS_ORDER.length];
        root.querySelectorAll("[data-world-layer]").forEach((x) =>
          x.classList.toggle("active", x.getAttribute("data-world-layer") === activeLens)
        );
        renderAll();
      } else if (k === "r") {
        showNumbers = !showNumbers;
        renderAll();
      } else if (k === "b") {
        bottlenecksOnly = !bottlenecksOnly;
        renderAll();
      }
    });
  }

  window.addEventListener("pipeweb:focus-node", (e) => {
    const nid = e && e.detail && e.detail.nodeId;
    if (!nid || !network) return;
    selectedNodeId = nid;
    if (nid !== sinkId) {
      sourceId = nid;
      if ($("worldSourceSel")) $("worldSourceSel").value = sourceId;
    }
    renderAll();
  });

  fetch("data/global-resource-network.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
    .then((data) => {
      network = data;
      populateSelectors();
      renderAll();
    })
    .catch(() => {
      if ($("worldSelectedDetail")) {
        $("worldSelectedDetail").textContent =
          "Load Pipe-Web over HTTP (e.g., python -m http.server) to fetch data/global-resource-network.json.";
      }
    });
})();