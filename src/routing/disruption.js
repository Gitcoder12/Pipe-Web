/* Pipe-Web Multi-Modal Disruption Simulator & Pareto Frontier Engine.
 * Works identically in browser scripts and Node.js CommonJS tests.
 */
"use strict";

(function initPipeWebDisruption(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PipeWebDisruption = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createDisruptionApi() {
  const OBJECTIVES = ["time", "distance", "cost", "energy"];

  function edgeKey(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }

  function edgeWeight(edge, objective) {
    const val = Number(edge[objective]);
    return Number.isFinite(val) && val >= 0 ? val : Infinity;
  }

  function buildAdjacency(nodes, edges, blockedEdges, blockedNodes) {
    const adj = Object.create(null);
    for (const id of nodes) {
      if (!blockedNodes.has(id)) {
        adj[id] = [];
      }
    }
    for (const edge of edges) {
      if (blockedNodes.has(edge.from) || blockedNodes.has(edge.to)) continue;
      if (!adj[edge.from] || !adj[edge.to]) continue;
      const key = edgeKey(edge.from, edge.to);
      if (blockedEdges.has(key) || (edge.id && blockedEdges.has(edge.id))) continue;
      adj[edge.from].push({ to: edge.to, edge });
      if (!edge.directed) {
        adj[edge.to].push({ to: edge.from, edge });
      }
    }
    return adj;
  }

  function shortestPath(graph, start, end, objective, blockedEdges, blockedNodes) {
    const adj = buildAdjacency(graph.nodes || [], graph.edges || [], blockedEdges, blockedNodes);
    if (!adj[start] || !adj[end]) return null;

    const dist = new Map([[start, 0]]);
    const prev = new Map();
    const visited = new Set();

    while (true) {
      let bestNode = null;
      let bestCost = Infinity;
      for (const [node, cost] of dist.entries()) {
        if (!visited.has(node) && cost < bestCost) {
          bestCost = cost;
          bestNode = node;
        }
      }
      if (bestNode === null || bestNode === end) break;
      visited.add(bestNode);

      for (const neighbor of adj[bestNode]) {
        const w = edgeWeight(neighbor.edge, objective);
        if (!Number.isFinite(w)) continue;
        const nextCost = bestCost + w;
        if (nextCost < (dist.get(neighbor.to) ?? Infinity)) {
          dist.set(neighbor.to, nextCost);
          prev.set(neighbor.to, { from: bestNode, edge: neighbor.edge });
        }
      }
    }

    if (!Number.isFinite(dist.get(end))) return null;
    const nodePath = [end];
    const usedEdges = [];
    const metrics = { time: 0, distance: 0, cost: 0, energy: 0 };
    let cursor = end;
    while (cursor !== start) {
      const step = prev.get(cursor);
      if (!step) return null;
      usedEdges.unshift(step.edge);
      for (const obj of OBJECTIVES) {
        metrics[obj] = Number((metrics[obj] + Number(step.edge[obj] || 0)).toFixed(4));
      }
      cursor = step.from;
      nodePath.unshift(cursor);
    }
    return {
      objective,
      nodes: nodePath,
      edges: usedEdges.map((e) => e.id || edgeKey(e.from, e.to)),
      modes: [...new Set(usedEdges.map((e) => e.mode || "unknown"))],
      metrics,
    };
  }

  function dominates(a, b) {
    let strictlyBetter = false;
    for (const obj of OBJECTIVES) {
      if (a.metrics[obj] > b.metrics[obj]) return false;
      if (a.metrics[obj] < b.metrics[obj]) strictlyBetter = true;
    }
    return strictlyBetter;
  }

  function computeParetoFrontier(graph, options) {
    const start = options.start;
    const end = options.end;
    const blockedEdges = new Set(options.blockedEdges || []);
    const blockedNodes = new Set(options.blockedNodes || []);
    const bySignature = new Map();

    for (const obj of OBJECTIVES) {
      const route = shortestPath(graph, start, end, obj, blockedEdges, blockedNodes);
      if (!route) continue;
      const sig = route.nodes.join("->");
      if (!bySignature.has(sig)) {
        bySignature.set(sig, route);
      }
    }

    const candidates = [...bySignature.values()];
    return candidates.filter((cand) => !candidates.some((other) => other !== cand && dominates(other, cand)));
  }

  function simulateDisruption(graph, options) {
    const start = options.start;
    const end = options.end;
    const objective = OBJECTIVES.includes(options.objective) ? options.objective : "time";
    const blockedEdges = new Set(options.blockedEdges || []);
    const blockedNodes = new Set(options.blockedNodes || []);

    const baseline = shortestPath(graph, start, end, objective, new Set(), new Set());
    const rerouted = shortestPath(graph, start, end, objective, blockedEdges, blockedNodes);

    if (!baseline) {
      return {
        status: "no_baseline_route",
        objective,
        baseline: null,
        rerouted: null,
        delta: null,
      };
    }

    if (!rerouted) {
      return {
        status: "disconnected",
        objective,
        baseline,
        rerouted: null,
        delta: null,
        blockedEdges: [...blockedEdges],
        blockedNodes: [...blockedNodes],
      };
    }

    const delta = {};
    for (const obj of OBJECTIVES) {
      const diff = Number((rerouted.metrics[obj] - baseline.metrics[obj]).toFixed(4));
      const pct =
        baseline.metrics[obj] > 0
          ? Number(((diff / baseline.metrics[obj]) * 100).toFixed(2))
          : 0;
      delta[obj] = { absolute: diff, percent: pct };
    }

    const changed = baseline.nodes.join("->") !== rerouted.nodes.join("->");
    return {
      status: changed ? "rerouted" : "unaffected",
      objective,
      baseline,
      rerouted,
      delta,
      blockedEdges: [...blockedEdges],
      blockedNodes: [...blockedNodes],
    };
  }

  return {
    OBJECTIVES,
    edgeKey,
    shortestPath,
    computeParetoFrontier,
    simulateDisruption,
  };
});
