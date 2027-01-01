/* Pipe-Web Water-in-Pipes Global Resource & Hardware Flow Engine
 * Implements exact Edmonds-Karp Max-Flow / Min-Cut bottleneck detection,
 * Fastest / Widest / Most-Resilient path comparison, Pipe Upgrade simulation,
 * and the Hardware-Box BOM availability bridge (`hardware-box-pipeweb-v1`).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PipeWebResourceEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const HIGH_RISK_CHOKEPOINTS = new Set(["hormuz", "suez", "malacca", "taiwan_strait", "panama"]);

  function filterCorridors(network, { resource = "all", blockedChokepoints = [], upgradedPipes = {} } = {}) {
    const blocked = new Set((blockedChokepoints || []).map((c) => String(c).toLowerCase()));
    const out = [];
    for (const c of network.corridors || []) {
      if (resource !== "all" && !(c.resources || []).includes(resource)) continue;
      const cp = String(c.chokepoint || "none").toLowerCase();
      if (cp !== "none" && blocked.has(cp)) continue;
      const boostPct = Number(upgradedPipes[c.id] || 0);
      const effectiveCapacity = Math.max(0, Math.round(Number(c.capacity || 0) * (1 + boostPct / 100)));
      if (effectiveCapacity <= 0) continue;
      out.push({
        ...c,
        effective_capacity: effectiveCapacity,
        boost_pct: boostPct,
        utilization_pct: Math.min(100, Math.round((Number(c.baseline_flow || 0) / effectiveCapacity) * 100)),
      });
    }
    return out;
  }

  function computeMaxFlowMinCut(
    network,
    { source, sink, resource = "all", blockedChokepoints = [], upgradedPipes = {} } = {}
  ) {
    if (!source || !sink) {
      throw new Error("source and sink node IDs are required");
    }
    if (source === sink) {
      return {
        source,
        sink,
        resource,
        max_flow: 0,
        bottleneck_pipes: [],
        edge_flows: [],
        reachable_from_source: [source],
        status: "self_loop",
      };
    }

    const activeEdges = filterCorridors(network, { resource, blockedChokepoints, upgradedPipes });
    const adj = new Map();
    const edgeRecords = [];

    function ensureNode(id) {
      if (!adj.has(id)) adj.set(id, []);
    }
    ensureNode(source);
    ensureNode(sink);

    for (const c of activeEdges) {
      ensureNode(c.from);
      ensureNode(c.to);
      const fwdIdx = edgeRecords.length;
      const revIdx = fwdIdx + 1;
      edgeRecords.push({
        id: c.id,
        from: c.from,
        to: c.to,
        cap: c.effective_capacity,
        flow: 0,
        rev: revIdx,
        isForward: true,
        meta: c,
      });
      edgeRecords.push({
        id: `${c.id}__rev`,
        from: c.to,
        to: c.from,
        cap: 0,
        flow: 0,
        rev: fwdIdx,
        isForward: false,
        meta: c,
      });
      adj.get(c.from).push(fwdIdx);
      adj.get(c.to).push(revIdx);
    }

    let maxFlow = 0;
    while (true) {
      const parentEdge = new Map();
      const queue = [source];
      parentEdge.set(source, -1);

      while (queue.length > 0 && !parentEdge.has(sink)) {
        const u = queue.shift();
        for (const eIdx of adj.get(u) || []) {
          const e = edgeRecords[eIdx];
          if (!parentEdge.has(e.to) && e.cap - e.flow > 0) {
            parentEdge.set(e.to, eIdx);
            queue.push(e.to);
          }
        }
      }

      if (!parentEdge.has(sink)) break;

      let bottleneck = Infinity;
      let cur = sink;
      while (cur !== source) {
        const eIdx = parentEdge.get(cur);
        const e = edgeRecords[eIdx];
        bottleneck = Math.min(bottleneck, e.cap - e.flow);
        cur = e.from;
      }

      cur = sink;
      while (cur !== source) {
        const eIdx = parentEdge.get(cur);
        const e = edgeRecords[eIdx];
        e.flow += bottleneck;
        edgeRecords[e.rev].flow -= bottleneck;
        cur = e.from;
      }
      maxFlow += bottleneck;
    }

    // BFS on residual graph to find Min-Cut saturated bottleneck pipes
    const reachable = new Set([source]);
    const q = [source];
    while (q.length > 0) {
      const u = q.shift();
      for (const eIdx of adj.get(u) || []) {
        const e = edgeRecords[eIdx];
        if (!reachable.has(e.to) && e.cap - e.flow > 0) {
          reachable.add(e.to);
          q.push(e.to);
        }
      }
    }

    const bottleneckPipes = [];
    const edgeFlows = [];
    for (const e of edgeRecords) {
      if (!e.isForward) continue;
      const isMinCut = maxFlow > 0 && reachable.has(e.from) && !reachable.has(e.to);
      const utilPct = e.cap > 0 ? Math.round((e.flow / e.cap) * 100) : 0;
      const entry = {
        id: e.id,
        from: e.from,
        to: e.to,
        label: e.meta.label,
        mode: e.meta.mode,
        chokepoint: e.meta.chokepoint,
        capacity: e.cap,
        flow: e.flow,
        utilization_pct: utilPct,
        transit_days: e.meta.transit_days,
        is_bottleneck: isMinCut,
        upgradeable_by_pct: e.meta.upgradeable_by_pct || 25,
        upgrade_label: e.meta.upgrade_label || `Expand ${e.meta.label}`,
      };
      edgeFlows.push(entry);
      if (isMinCut) bottleneckPipes.push(entry);
    }

    return {
      source,
      sink,
      resource,
      max_flow: maxFlow,
      bottleneck_pipes: bottleneckPipes,
      edge_flows: edgeFlows,
      reachable_from_source: Array.from(reachable),
      status: maxFlow > 0 ? "flowing" : "severed",
    };
  }

  function rankResourcePaths(
    network,
    { source, sink, resource = "all", blockedChokepoints = [], upgradedPipes = {}, maxHops = 4 } = {}
  ) {
    const activeEdges = filterCorridors(network, { resource, blockedChokepoints, upgradedPipes });
    const adj = new Map();
    for (const e of activeEdges) {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push(e);
    }

    const paths = [];
    function dfs(node, visited, edgesTaken) {
      if (edgesTaken.length > maxHops) return;
      if (node === sink && edgesTaken.length > 0) {
        const totalDays = edgesTaken.reduce((acc, e) => acc + Number(e.transit_days || 0), 0);
        const bottleneckCap = Math.min(...edgesTaken.map((e) => e.effective_capacity));
        const chokepoints = Array.from(
          new Set(
            edgesTaken
              .map((e) => String(e.chokepoint || "none").toLowerCase())
              .filter((cp) => cp !== "none")
          )
        );
        const riskExposure = chokepoints.filter((cp) => HIGH_RISK_CHOKEPOINTS.has(cp)).length;
        paths.push({
          nodes: [source, ...edgesTaken.map((e) => e.to)],
          pipe_ids: edgesTaken.map((e) => e.id),
          labels: edgesTaken.map((e) => e.label),
          modes: edgesTaken.map((e) => e.mode),
          total_days: totalDays,
          bottleneck_capacity: bottleneckCap,
          chokepoints,
          risk_exposure: riskExposure,
          hops: edgesTaken.length,
        });
        return;
      }
      for (const e of adj.get(node) || []) {
        if (visited.has(e.to)) continue;
        visited.add(e.to);
        edgesTaken.push(e);
        dfs(e.to, visited, edgesTaken);
        edgesTaken.pop();
        visited.delete(e.to);
      }
    }

    dfs(source, new Set([source]), []);
    if (paths.length === 0) {
      return { fastest: null, widest: null, most_resilient: null, all_paths: [] };
    }

    const fastest = [...paths].sort((a, b) => a.total_days - b.total_days || b.bottleneck_capacity - a.bottleneck_capacity)[0];
    const widest = [...paths].sort((a, b) => b.bottleneck_capacity - a.bottleneck_capacity || a.total_days - b.total_days)[0];
    const mostResilient = [...paths].sort(
      (a, b) => a.risk_exposure - b.risk_exposure || a.total_days - b.total_days || b.bottleneck_capacity - a.bottleneck_capacity
    )[0];

    return {
      fastest,
      widest,
      most_resilient: mostResilient,
      all_paths: paths.sort((a, b) => a.total_days - b.total_days).slice(0, 6),
    };
  }

  function recommendPipeUpgrades(
    network,
    { source, sink, resource = "all", blockedChokepoints = [] } = {}
  ) {
    const base = computeMaxFlowMinCut(network, { source, sink, resource, blockedChokepoints });
    const recommendations = [];

    for (const bp of base.bottleneck_pipes) {
      const boost = bp.upgradeable_by_pct || 30;
      const upgraded = computeMaxFlowMinCut(network, {
        source,
        sink,
        resource,
        blockedChokepoints,
        upgradedPipes: { [bp.id]: boost },
      });
      const flowGain = upgraded.max_flow - base.max_flow;
      recommendations.push({
        pipe_id: bp.id,
        label: bp.label,
        upgrade_label: bp.upgrade_label,
        boost_pct: boost,
        base_max_flow: base.max_flow,
        upgraded_max_flow: upgraded.max_flow,
        flow_gain: flowGain,
        chokepoint: bp.chokepoint,
      });
    }

    recommendations.sort((a, b) => b.flow_gain - a.flow_gain);
    return {
      base_max_flow: base.max_flow,
      bottleneck_count: base.bottleneck_pipes.length,
      recommendations,
    };
  }

  function classifyHardwareComponent(network, componentName) {
    const text = String(componentName || "").toLowerCase();
    const matched = [];
    for (const item of network.resource_catalog || []) {
      const kws = item.hardware_keywords || [];
      if (kws.some((kw) => text.includes(String(kw).toLowerCase()))) {
        matched.push(item.id);
      }
    }
    if (matched.length === 0) {
      return ["pcb_substrate", "mcu_silicon"];
    }
    return matched;
  }

  function findProducersForResource(network, resourceId) {
    return (network.nodes || []).filter(
      (n) => n.resources && Object.prototype.hasOwnProperty.call(n.resources, resourceId)
    );
  }

  function evaluateHardwareBomAvailability(
    network,
    bomItems,
    { destination = "in-west-south", blockedChokepoints = [] } = {}
  ) {
    const items = Array.isArray(bomItems) ? bomItems : [];
    const results = [];

    for (const comp of items) {
      const name = String(comp.name || comp.component || "Unknown component");
      const qty = Number(comp.quantity || 1);
      const resourceIds = classifyHardwareComponent(network, name);
      const resourceReports = [];

      for (const resId of resourceIds) {
        const producers = findProducersForResource(network, resId);
        let bestFlow = 0;
        let bestDays = Infinity;
        let primaryHub = null;
        let bottlenecks = [];
        let upgrades = [];

        for (const p of producers) {
          if (p.id === destination) {
            bestFlow += 100;
            bestDays = Math.min(bestDays, 1);
            primaryHub = primaryHub || p.name;
            continue;
          }
          const flowRes = computeMaxFlowMinCut(network, {
            source: p.id,
            sink: destination,
            resource: resId,
            blockedChokepoints,
          });
          if (flowRes.max_flow > 0) {
            bestFlow += flowRes.max_flow;
            const ranked = rankResourcePaths(network, {
              source: p.id,
              sink: destination,
              resource: resId,
              blockedChokepoints,
            });
            if (ranked.fastest && ranked.fastest.total_days < bestDays) {
              bestDays = ranked.fastest.total_days;
              primaryHub = p.name;
            }
            if (flowRes.bottleneck_pipes.length) {
              bottlenecks.push(...flowRes.bottleneck_pipes.map((b) => b.label));
            }
            const up = recommendPipeUpgrades(network, {
              source: p.id,
              sink: destination,
              resource: resId,
              blockedChokepoints,
            });
            if (up.recommendations.length) {
              upgrades.push(up.recommendations[0].upgrade_label);
            }
          }
        }

        const score =
          bestFlow <= 0
            ? 0
            : Math.min(100, Math.round(35 + Math.min(45, bestFlow * 0.4) + (producers.length >= 2 ? 20 : 5)));
        resourceReports.push({
          resource_id: resId,
          producer_count: producers.length,
          primary_hub: primaryHub,
          aggregate_max_flow: bestFlow,
          fastest_days: Number.isFinite(bestDays) ? bestDays : null,
          availability_score: score,
          bottlenecks: Array.from(new Set(bottlenecks)).slice(0, 3),
          recommended_upgrades: Array.from(new Set(upgrades)).slice(0, 2),
        });
      }

      const compScore = resourceReports.length
        ? Math.min(...resourceReports.map((r) => r.availability_score))
        : 0;
      results.push({
        component: name,
        quantity: qty,
        mapped_resources: resourceIds,
        availability_score: compScore,
        status: compScore === 0 ? "SEVERED" : compScore < 55 ? "BOTTLENECKED" : compScore < 80 ? "CONSTRAINED" : "AVAILABLE",
        resource_details: resourceReports,
      });
    }

    const overall = results.length
      ? Math.round(results.reduce((acc, r) => acc + r.availability_score, 0) / results.length)
      : 0;
    const hasSevered = results.some((r) => r.status === "SEVERED");
    const hasBottleneck = results.some((r) => r.status === "BOTTLENECKED");
    const verdict = hasSevered
      ? "CRITICAL_SINGLE_POINT_FAILURE"
      : hasBottleneck
        ? "BOTTLENECKED"
        : overall < 80
          ? "CONSTRAINED"
          : "AVAILABLE";

    return {
      contract: "hardware-box-pipeweb-v1",
      destination,
      blocked_chokepoints: blockedChokepoints,
      overall_availability_score: overall,
      verdict,
      component_count: results.length,
      components: results,
    };
  }

  function computeDisruptionLossDamage(
    network,
    { source, sink, resource = "all", blockedChokepoints = [], upgradedPipes = {} } = {}
  ) {
    const nodeById = new Map((network.nodes || []).map((n) => [n.id, n]));
    const srcNode = nodeById.get(source) || {};
    const sinkNode = nodeById.get(sink) || {};

    const baselineFlow = computeMaxFlowMinCut(network, {
      source,
      sink,
      resource,
      blockedChokepoints: [],
      upgradedPipes: {},
    });
    const currentFlow = computeMaxFlowMinCut(network, {
      source,
      sink,
      resource,
      blockedChokepoints,
      upgradedPipes,
    });
    const baselinePaths = rankResourcePaths(network, { source, sink, resource, blockedChokepoints: [] });
    const currentPaths = rankResourcePaths(network, { source, sink, resource, blockedChokepoints, upgradedPipes });

    const lostFlowUnits = Math.max(0, baselineFlow.max_flow - currentFlow.max_flow);
    const flowLossPct =
      baselineFlow.max_flow > 0
        ? Math.round((lostFlowUnits / baselineFlow.max_flow) * 100)
        : 0;
    const baseDays = baselinePaths.fastest ? baselinePaths.fastest.total_days : null;
    const curDays = currentPaths.fastest ? currentPaths.fastest.total_days : null;
    const addedDelayDays =
      baseDays != null && curDays != null ? Math.max(0, curDays - baseDays) : null;

    const baseTransitLoss =
      Number((srcNode.loss_and_damage && srcNode.loss_and_damage.transit_loss_pct) || 0.8);
    const rerouteDamagePenalty = addedDelayDays != null ? addedDelayDays * 0.15 : flowLossPct > 0 ? 4.5 : 0;
    const estimatedTransitLossPct = Number((baseTransitLoss + rerouteDamagePenalty).toFixed(2));

    const sinkReserves = Array.isArray(sinkNode.storage_reserves) ? sinkNode.storage_reserves : [];
    const srcReserves = Array.isArray(srcNode.storage_reserves) ? srcNode.storage_reserves : [];
    const minCoverDays = sinkReserves.length
      ? Math.min(...sinkReserves.map((r) => Number(r.days_cover || 0)))
      : 30;
    const effectiveBufferDays =
      flowLossPct >= 100
        ? minCoverDays
        : flowLossPct > 0
          ? Math.round(minCoverDays / (flowLossPct / 100))
          : minCoverDays;

    const severity =
      currentFlow.max_flow === 0
        ? "CRITICAL_SEVERED"
        : flowLossPct >= 50
          ? "SEVERE_LOSS"
          : flowLossPct > 0
            ? "DEGRADED_FLOW"
            : "NOMINAL";

    const prevention = Array.from(
      new Set([
        ...((srcNode.loss_and_damage && srcNode.loss_and_damage.prevention_measures) || []),
        ...((sinkNode.loss_and_damage && sinkNode.loss_and_damage.prevention_measures) || []),
      ])
    ).slice(0, 4);

    return {
      source,
      sink,
      resource,
      blocked_chokepoints: blockedChokepoints,
      baseline_max_flow: baselineFlow.max_flow,
      current_max_flow: currentFlow.max_flow,
      lost_flow_units: lostFlowUnits,
      flow_loss_pct: flowLossPct,
      added_delay_days: addedDelayDays,
      estimated_transit_loss_pct: estimatedTransitLossPct,
      severity,
      destination_storage_reserves: sinkReserves,
      origin_storage_reserves: srcReserves,
      destination_min_cover_days: minCoverDays,
      effective_buffer_days_under_shock: effectiveBufferDays,
      prevention_measures: prevention,
    };
  }

  function evaluateDataCenterSite(network, hubId, { blockedChokepoints = [] } = {}) {
    const node = (network.nodes || []).find((n) => n.id === hubId);
    if (!node) throw new Error(`Unknown hub: ${hubId}`);
    const dc = node.datacenter_profile || { power_gw: 1, cooling_score: 65, water_stress: "MODERATE", grid_redundancy: 70, siting_notes: "" };
    const haz = node.deepmap_hazard || { hazard_index: 50, seismic_risk: "MODERATE", wildfire_risk: "MODERATE", terrain: "Mixed", notes: "" };
    const reserves = Array.isArray(node.storage_reserves) ? node.storage_reserves : [];
    const minReserveDays = reserves.length ? Math.min(...reserves.map((r) => Number(r.days_cover || 30))) : 30;

    // Evaluate AI GPU + HBM + PCB hardware availability into this hub via Hardware-Box bridge
    const dcBom = [
      { name: "AI GPU 3nm Accelerator Cluster", quantity: 8 },
      { name: "HBM3E High-Bandwidth Memory", quantity: 32 },
      { name: "Optical Fiber Transceiver & Switch", quantity: 16 },
      { name: "Industrial Power Supply Transformer", quantity: 4 },
    ];
    const hwAvail = evaluateHardwareBomAvailability(network, dcBom, {
      destination: hubId,
      blockedChokepoints,
    });

    const powerScore = Math.min(100, Math.round(45 + Math.log2(1 + Number(dc.power_gw || 1)) * 11));
    const thermalScore = Number(dc.cooling_score || 65);
    const waterPenalty = dc.water_stress === "CRITICAL" ? 22 : dc.water_stress === "HIGH" ? 12 : dc.water_stress === "ELEVATED" ? 6 : 0;
    const hazardSafety = Math.max(10, 100 - Number(haz.hazard_index || 50));
    const reserveScore = Math.min(100, Math.round(35 + minReserveDays * 0.65));

    const composite = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          powerScore * 0.22 +
            thermalScore * 0.18 +
            Number(dc.grid_redundancy || 70) * 0.18 +
            hwAvail.overall_availability_score * 0.22 +
            hazardSafety * 0.12 +
            reserveScore * 0.08 -
            waterPenalty * 0.4
        )
      )
    );

    const verdict =
      composite >= 74 && hwAvail.verdict !== "CRITICAL_SINGLE_POINT_FAILURE"
        ? "APPROVED_AI_CLUSTER"
        : composite >= 56
          ? "CONDITIONAL_LIQUID_COOLING"
          : "HIGH_RISK_CONSTRAINED";

    return {
      contract: "data-center-planner-pipeweb-v1",
      hub_id: hubId,
      hub_name: node.name,
      verdict,
      composite_score: composite,
      power_gw: dc.power_gw,
      cooling_score: thermalScore,
      water_stress: dc.water_stress,
      grid_redundancy: dc.grid_redundancy,
      gpu_supply_score: hwAvail.overall_availability_score,
      deepmap_hazard_index: haz.hazard_index,
      seismic_risk: haz.seismic_risk,
      wildfire_risk: haz.wildfire_risk,
      storage_cover_days: minReserveDays,
      siting_notes: dc.siting_notes,
      blocked_chokepoints: blockedChokepoints,
    };
  }

  function compareStrategicRoutes(network) {
    const routes = Array.isArray(network.historical_and_strategic_routes)
      ? network.historical_and_strategic_routes
      : [];
    return routes
      .map((r) => ({
        id: r.id,
        group: r.group,
        name: r.name,
        era: r.era,
        transit_days: r.transit_days,
        capacity_index: r.capacity_index,
        chokepoints: r.chokepoints || [],
        crisis_resilience: r.crisis_resilience,
        commodities: r.commodities || [],
        loss_profile: r.loss_profile,
        waypoint_count: (r.waypoints || []).length,
      }))
      .sort((a, b) => a.transit_days - b.transit_days);
  }

  return {
    filterCorridors,
    computeMaxFlowMinCut,
    rankResourcePaths,
    recommendPipeUpgrades,
    classifyHardwareComponent,
    evaluateHardwareBomAvailability,
    computeDisruptionLossDamage,
    evaluateDataCenterSite,
    compareStrategicRoutes,
  };
});
