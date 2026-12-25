/* Pipe-Web Interactive Chokepoint Disruption & Pareto Frontier UI Controller.
 * Binds `src/routing/disruption.js` to the #disruption-lab section in index.html
 * and exports pure helper functions for Node.js unit testing.
 */
"use strict";

(function initDisruptionPanel(root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PipeWebDisruptionPanel = api;
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => api.mountDisruptionPanel());
      } else {
        api.mountDisruptionPanel();
      }
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createDisruptionPanel(root) {
  const GLOBAL_CORRIDOR_GRAPH = {
    nodes: [
      "Shanghai",
      "Singapore",
      "Malacca",
      "Mumbai",
      "Hormuz",
      "Suez",
      "CapeOfGoodHope",
      "Rotterdam",
      "Panama",
      "CapeHorn",
      "NewYork",
      "TransSiberianRail",
    ],
    edges: [
      { id: "shanghai-singapore", from: "Shanghai", to: "Singapore", mode: "maritime", time: 5, distance: 3800, cost: 180, energy: 140 },
      { id: "singapore-malacca", from: "Singapore", to: "Malacca", mode: "maritime", time: 1.5, distance: 900, cost: 60, energy: 45 },
      { id: "malacca-mumbai", from: "Malacca", to: "Mumbai", mode: "maritime", time: 4.5, distance: 3400, cost: 160, energy: 120 },
      { id: "mumbai-suez", from: "Mumbai", to: "Suez", mode: "maritime", time: 6, distance: 4700, cost: 240, energy: 170 },
      { id: "mumbai-hormuz", from: "Mumbai", to: "Hormuz", mode: "maritime", time: 2.5, distance: 1850, cost: 95, energy: 70 },
      { id: "hormuz-suez", from: "Hormuz", to: "Suez", mode: "maritime", time: 5.5, distance: 4100, cost: 220, energy: 155 },
      { id: "suez-rotterdam", from: "Suez", to: "Rotterdam", mode: "maritime", time: 9, distance: 6100, cost: 310, energy: 220 },
      { id: "singapore-cape", from: "Singapore", to: "CapeOfGoodHope", mode: "maritime", time: 14, distance: 10500, cost: 430, energy: 390 },
      { id: "mumbai-cape", from: "Mumbai", to: "CapeOfGoodHope", mode: "maritime", time: 12, distance: 8600, cost: 370, energy: 320 },
      { id: "cape-rotterdam", from: "CapeOfGoodHope", to: "Rotterdam", mode: "maritime", time: 15, distance: 11200, cost: 460, energy: 410 },
      { id: "shanghai-rail", from: "Shanghai", to: "TransSiberianRail", mode: "rail", time: 11, distance: 6400, cost: 690, energy: 260 },
      { id: "rail-rotterdam", from: "TransSiberianRail", to: "Rotterdam", mode: "rail", time: 8, distance: 4900, cost: 540, energy: 205 },
      { id: "shanghai-panama", from: "Shanghai", to: "Panama", mode: "maritime", time: 18, distance: 15900, cost: 540, energy: 490 },
      { id: "panama-newyork", from: "Panama", to: "NewYork", mode: "maritime", time: 5, distance: 3700, cost: 190, energy: 145 },
      { id: "shanghai-capehorn", from: "Shanghai", to: "CapeHorn", mode: "maritime", time: 23, distance: 19600, cost: 680, energy: 630 },
      { id: "capehorn-newyork", from: "CapeHorn", to: "NewYork", mode: "maritime", time: 14, distance: 12400, cost: 450, energy: 420 },
      { id: "rotterdam-newyork", from: "Rotterdam", to: "NewYork", mode: "maritime", time: 8, distance: 6300, cost: 290, energy: 230 },
      { id: "singapore-panama", from: "Singapore", to: "Panama", mode: "maritime", time: 22, distance: 19400, cost: 640, energy: 590 },
    ],
  };

  const CHOKEPOINTS = [
    { id: "Suez", label: "Suez Canal", region: "Red Sea / Mediterranean" },
    { id: "Panama", label: "Panama Canal", region: "Central America" },
    { id: "Malacca", label: "Strait of Malacca", region: "Southeast Asia" },
    { id: "Hormuz", label: "Strait of Hormuz", region: "Persian Gulf" },
  ];

  function getEngine() {
    if (root && root.PipeWebDisruption) return root.PipeWebDisruption;
    if (typeof require === "function") {
      try {
        return require("../routing/disruption.js");
      } catch (_err) {
        return null;
      }
    }
    return null;
  }

  function runChokepointScenario({ start, end, objective, blockedChokepoints }) {
    const engine = getEngine();
    if (!engine) {
      throw new Error("PipeWebDisruption engine is not loaded");
    }
    const blockedNodes = Array.isArray(blockedChokepoints) ? blockedChokepoints : [];
    const simulation = engine.simulateDisruption(GLOBAL_CORRIDOR_GRAPH, {
      start,
      end,
      objective: objective || "time",
      blockedNodes,
    });
    const pareto = engine.computeParetoFrontier(GLOBAL_CORRIDOR_GRAPH, {
      start,
      end,
      blockedNodes,
    });
    return {
      provenance: {
        status: "DEMO",
        source: "Static global corridor model (illustrative weights; not live AIS/freight telemetry)",
      },
      simulation,
      pareto,
    };
  }

  function formatDelta(deltaObj) {
    if (!deltaObj) return "—";
    const sign = deltaObj.percent > 0 ? "+" : "";
    return `${sign}${deltaObj.percent}% (${sign}${deltaObj.absolute})`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function mountDisruptionPanel() {
    if (typeof document === "undefined") return false;
    const container = document.getElementById("disruption-lab");
    if (!container) return false;

    const originEl = document.getElementById("disruptionOrigin");
    const destEl = document.getElementById("disruptionDest");
    const objEl = document.getElementById("disruptionObjective");
    const runBtn = document.getElementById("runDisruptionBtn");
    const outEl = document.getElementById("disruptionOutput");
    const checks = Array.from(container.querySelectorAll('input[name="chokepoint"]'));
    if (!originEl || !destEl || !objEl || !runBtn || !outEl) return false;

    function render() {
      const blockedChokepoints = checks.filter((c) => c.checked).map((c) => c.value);
      const res = runChokepointScenario({
        start: originEl.value,
        end: destEl.value,
        objective: objEl.value,
        blockedChokepoints,
      });
      const sim = res.simulation;
      const baseRoute = sim.baseline ? sim.baseline.nodes.map(escapeHtml).join(" → ") : "Unavailable";
      const nextRoute = sim.rerouted ? sim.rerouted.nodes.map(escapeHtml).join(" → ") : "Disconnected";

      const paretoRows = res.pareto
        .map(
          (r) =>
            `<li><strong>${escapeHtml(r.objective.toUpperCase())}</strong>: ${r.nodes.map(escapeHtml).join(" → ")} ` +
            `(time ${escapeHtml(r.metrics.time)}d · dist ${escapeHtml(r.metrics.distance)}km · cost $${escapeHtml(r.metrics.cost)} · energy ${escapeHtml(r.metrics.energy)})</li>`
        )
        .join("");

      outEl.innerHTML = `
        <div class="disruption-summary">
          <div><span>STATUS</span><strong>${escapeHtml(sim.status.toUpperCase())}</strong></div>
          <div><span>TIME DELTA</span><strong>${sim.delta ? escapeHtml(formatDelta(sim.delta.time)) : "DISCONNECTED"}</strong></div>
          <div><span>COST DELTA</span><strong>${sim.delta ? escapeHtml(formatDelta(sim.delta.cost)) : "DISCONNECTED"}</strong></div>
          <div><span>DISTANCE DELTA</span><strong>${sim.delta ? escapeHtml(formatDelta(sim.delta.distance)) : "DISCONNECTED"}</strong></div>
          <div><span>ENERGY DELTA</span><strong>${sim.delta ? escapeHtml(formatDelta(sim.delta.energy)) : "DISCONNECTED"}</strong></div>
        </div>
        <p class="disruption-path"><strong>Baseline:</strong> ${baseRoute}</p>
        <p class="disruption-path"><strong>Rerouted:</strong> ${nextRoute}</p>
        <div class="disruption-pareto">
          <strong>Pareto Frontier (${res.pareto.length} non-dominated route${res.pareto.length === 1 ? "" : "s"}):</strong>
          <ul>${paretoRows || "<li>No viable route under selected chokepoint closures.</li>"}</ul>
        </div>
        <small class="disruption-provenance">PROVENANCE: ${escapeHtml(res.provenance.status)} — ${escapeHtml(res.provenance.source)}</small>
      `;
    }

    runBtn.addEventListener("click", render);
    checks.forEach((c) => c.addEventListener("change", render));
    originEl.addEventListener("change", render);
    destEl.addEventListener("change", render);
    objEl.addEventListener("change", render);
    render();
    if (root && root.PipeWebWebGL && typeof root.PipeWebWebGL.mountWebGLStatusBadge === "function") {
      root.PipeWebWebGL.mountWebGLStatusBadge("webglStatusNote", "");
    }
    return true;
  }

  return {
    GLOBAL_CORRIDOR_GRAPH,
    CHOKEPOINTS,
    runChokepointScenario,
    formatDelta,
    escapeHtml,
    mountDisruptionPanel,
  };
});
