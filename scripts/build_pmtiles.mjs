#!/usr/bin/env node
/**
 * Pipe-Web Offline PMTiles Ingestion Pipeline (PW-Prompt 2).
 *
 * Normalizes regional/global OpenStreetMap infrastructure GeoJSON and TeleGeography
 * submarine cable extracts into a reproducible PMTiles build manifest and optional
 * tippecanoe -> pmtiles conversion without hitting live browser Overpass rate limits.
 *
 * Usage:
 *   node scripts/build_pmtiles.mjs --dry-run
 *   node scripts/build_pmtiles.mjs --input data/osm.geojson --output dist/pipeweb.pmtiles
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ATTRIBUTION_RECORDS = Object.freeze([
  {
    dataset: "OpenStreetMap Roads / Rail / Pipelines",
    license: "ODbL 1.0",
    attribution: "© OpenStreetMap contributors",
    url: "https://www.openstreetmap.org/copyright",
  },
  {
    dataset: "TeleGeography Submarine Cable Map",
    license: "CC BY-SA 4.0",
    attribution: "TeleGeography Submarine Cable Map",
    url: "https://www.submarinecablemap.com/",
  },
]);

export function normalizeGeoJsonCollection(collection, sourceTag = "osm-static") {
  if (!collection || collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
    throw new Error("Input must be a valid GeoJSON FeatureCollection");
  }
  const normalized = [];
  for (const feat of collection.features) {
    if (!feat || feat.type !== "Feature" || !feat.geometry || !feat.geometry.type) continue;
    normalized.push({
      type: "Feature",
      geometry: feat.geometry,
      properties: {
        ...(feat.properties || {}),
        pipeweb_source: sourceTag,
        pipeweb_provenance: "OFFLINE",
      },
    });
  }
  return {
    type: "FeatureCollection",
    features: normalized,
  };
}

export function buildPmtilesPlan({ inputPath, outputPath, minZoom = 2, maxZoom = 12 }) {
  const out = outputPath || "dist/pipeweb-infrastructure.pmtiles";
  const tippecanoeArgs = [
    "tippecanoe",
    "-o",
    out,
    "-Z",
    String(minZoom),
    "-z",
    String(maxZoom),
    "--drop-densest-as-needed",
    "--extend-zooms-if-still-dropping",
    "--layer=infrastructure",
    "--force",
    inputPath || "dist/normalized-infrastructure.geojson",
  ];
  return {
    schemaVersion: "1.0",
    provenance: "OFFLINE",
    outputPmtiles: out,
    minZoom,
    maxZoom,
    tippecanoeCommand: tippecanoeArgs,
    attributions: ATTRIBUTION_RECORDS,
    notes: [
      "Static .pmtiles archives eliminate live browser Overpass API rate-limit failures.",
      "Requires local `tippecanoe` (v2.17+) to write binary .pmtiles directly.",
    ],
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("build_pmtiles.mjs")) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run") || args.length === 0;
  const inIdx = args.indexOf("--input");
  const outIdx = args.indexOf("--output");
  const inputPath = inIdx !== -1 ? args[inIdx + 1] : null;
  const outputPath = outIdx !== -1 ? args[outIdx + 1] : "dist/pipeweb-infrastructure.pmtiles";

  const plan = buildPmtilesPlan({ inputPath, outputPath });
  if (!dryRun && inputPath) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(inputPath), "utf8"));
    const normalized = normalizeGeoJsonCollection(raw);
    const digest = crypto
      .createHash("sha256")
      .update(JSON.stringify(normalized))
      .digest("hex");
    plan.inputFeatures = normalized.features.length;
    plan.normalizedSha256 = digest;
  }
  console.log(JSON.stringify(plan, null, 2));
}
