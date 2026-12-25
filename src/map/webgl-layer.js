/* Pipe-Web WebGL (MapLibre GL JS + deck.gl) scalable layer adapter & provenance badges.
 * Designed for 50,000+ static PMTiles infrastructure segments with reduced-motion fallback
 * and strict LIVE / STALE / OFFLINE / DEMO provenance labels.
 */
"use strict";

(function initWebGLLayer(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PipeWebWebGL = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createWebGLApi() {
  const PROVENANCE_STATES = Object.freeze({
    LIVE: { code: "LIVE", label: "Live verified feed", color: "#22c55e" },
    STALE: { code: "STALE", label: "Cached / stale telemetry", color: "#f59e0b" },
    OFFLINE: { code: "OFFLINE", label: "Offline static archive (PMTiles)", color: "#38bdf8" },
    DEMO: { code: "DEMO", label: "Illustrative corridor model", color: "#a855f7" },
  });

  function resolveProvenanceBadge({
    isDemo = false,
    isStaticArchive = false,
    lastUpdatedMs = null,
    nowMs = Date.now(),
    staleAfterMs = 15 * 60 * 1000,
  } = {}) {
    if (isDemo) return { ...PROVENANCE_STATES.DEMO };
    if (isStaticArchive) return { ...PROVENANCE_STATES.OFFLINE };
    if (typeof lastUpdatedMs !== "number" || !Number.isFinite(lastUpdatedMs)) {
      return { ...PROVENANCE_STATES.OFFLINE };
    }
    const ageMs = Math.max(0, nowMs - lastUpdatedMs);
    if (ageMs <= staleAfterMs) {
      return { ...PROVENANCE_STATES.LIVE, ageMs };
    }
    return { ...PROVENANCE_STATES.STALE, ageMs };
  }

  function createWebGLLayerSpec({
    pmtilesUrl,
    layerId = "pipeweb-infrastructure",
    sourceLayer = "infrastructure",
    reducedMotion = false,
    maxSegments = 100000,
  }) {
    if (typeof pmtilesUrl !== "string" || !pmtilesUrl.trim()) {
      throw new Error("pmtilesUrl must be a non-empty string");
    }
    return {
      engine: "maplibre-gl+deck.gl",
      protocol: "pmtiles",
      pmtilesUrl: pmtilesUrl.trim(),
      layerId,
      sourceLayer,
      maxSegments,
      reducedMotion: Boolean(reducedMotion),
      animationsEnabled: !reducedMotion,
      provenance: resolveProvenanceBadge({ isStaticArchive: true }),
      attribution:
        "© OpenStreetMap contributors (ODbL) · Submarine cables: TeleGeography (CC BY-SA 4.0)",
      maplibreLayer: {
        id: layerId,
        type: "line",
        source: "pipeweb-pmtiles",
        "source-layer": sourceLayer,
        paint: {
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 1.0, 10, 2.5],
          "line-opacity": reducedMotion ? 0.9 : 0.82,
        },
      },
    };
  }

  function probeWebGLSupport() {
    if (typeof document === "undefined") {
      return { supported: false, reason: "non-browser runtime" };
    }
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      return gl
        ? { supported: true, reason: "webgl-context-available" }
        : { supported: false, reason: "webgl-context-unavailable" };
    } catch (_err) {
      return { supported: false, reason: "webgl-probe-error" };
    }
  }

  function mountWebGLStatusBadge(elementId = "webglStatusNote", pmtilesUrl = "") {
    if (typeof document === "undefined") return null;
    const el = document.getElementById(elementId);
    if (!el) return null;
    const probe = probeWebGLSupport();
    const hasArchive = typeof pmtilesUrl === "string" && pmtilesUrl.trim().length > 0;
    const badge = resolveProvenanceBadge({
      isDemo: !hasArchive,
      isStaticArchive: hasArchive,
    });
    el.textContent = hasArchive && probe.supported
      ? `RENDERER: WebGL (${badge.code}) · PMTiles configured`
      : `RENDERER: 2D Leaflet fallback (${badge.code}) · ${
          hasArchive ? "WebGL unavailable" : "No .pmtiles archive configured"
        }`;
    return { probe, badge, hasArchive };
  }

  return {
    PROVENANCE_STATES,
    resolveProvenanceBadge,
    createWebGLLayerSpec,
    probeWebGLSupport,
    mountWebGLStatusBadge,
  };
});
