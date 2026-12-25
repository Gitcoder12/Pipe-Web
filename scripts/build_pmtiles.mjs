#!/usr/bin/env node
/**
 * Pipe-Web Offline PMTiles Ingestion & Archive Builder (PW-Prompt 2).
 *
 * 1. Normalizes input GeoJSON FeatureCollections with ODbL / CC BY-SA 4.0 attribution.
 * 2. Writes normalized GeoJSON + SHA-256 build manifest artifacts when --out-geojson / --manifest
 *    are supplied.
 * 3. When `--execute` is passed, invokes `tippecanoe` via `execFileSync` (no shell) to generate a
 *    real binary `.pmtiles` archive and validates the 7-byte `PMTiles` magic header. Fails closed
 *    with an honest diagnostic if `tippecanoe` is not installed (never fabricates fake archives).
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

export const PMTILES_MAGIC = Buffer.from("PMTiles", "ascii");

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
  if (
    !collection ||
    collection.type !== "FeatureCollection" ||
    !Array.isArray(collection.features)
  ) {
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

export function validatePmtilesHeader(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return { valid: false, reason: "PMTiles buffer shorter than 8-byte header" };
  }
  if (!buffer.subarray(0, 7).equals(PMTILES_MAGIC)) {
    return { valid: false, reason: "Missing PMTiles magic bytes" };
  }
  const version = buffer[7];
  if (version !== 3) {
    return { valid: false, reason: `Unsupported PMTiles version ${version} (expected v3)` };
  }
  return { valid: true, version };
}

export function buildPmtilesPlan({ inputPath, outputPath, minZoom = 2, maxZoom = 12 }) {
  const out = outputPath || "dist/pipeweb-infrastructure.pmtiles";
  const tippecanoeArgs = [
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
    schemaVersion: "1.1",
    provenance: "OFFLINE",
    outputPmtiles: out,
    minZoom,
    maxZoom,
    tippecanoeCommand: ["tippecanoe", ...tippecanoeArgs],
    attributions: ATTRIBUTION_RECORDS,
    notes: [
      "Static .pmtiles archives eliminate live browser Overpass API rate-limit failures.",
      "Pass --execute with tippecanoe (v2.17+) installed to generate & header-verify a binary .pmtiles archive.",
    ],
  };
}

export function runPmtilesPipeline({
  inputPath,
  outputPath = "dist/pipeweb-infrastructure.pmtiles",
  normalizedOutPath = null,
  manifestOutPath = null,
  execute = false,
  minZoom = 2,
  maxZoom = 12,
}) {
  const resolvedNorm =
    normalizedOutPath ||
    path.join(path.dirname(outputPath), "normalized-infrastructure.geojson");
  const plan = buildPmtilesPlan({
    inputPath: inputPath ? resolvedNorm : null,
    outputPath,
    minZoom,
    maxZoom,
  });

  if (inputPath) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(inputPath), "utf8"));
    const normalized = normalizeGeoJsonCollection(raw);
    const serialized = JSON.stringify(normalized, null, 2) + "\n";
    plan.inputFeatures = normalized.features.length;
    plan.normalizedSha256 = crypto.createHash("sha256").update(serialized).digest("hex");

    if (normalizedOutPath || execute) {
      fs.mkdirSync(path.dirname(path.resolve(resolvedNorm)), { recursive: true });
      fs.writeFileSync(path.resolve(resolvedNorm), serialized, "utf8");
      plan.normalizedGeoJsonPath = resolvedNorm;
    }
  }

  plan.binaryBuilt = false;
  if (execute) {
    if (!inputPath) {
      throw new Error("--execute requires --input <geojson>");
    }
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    try {
      execFileSync("tippecanoe", plan.tippecanoeCommand.slice(1), {
        stdio: "pipe",
        timeout: 120_000,
      });
    } catch (err) {
      plan.binaryError =
        err && err.code === "ENOENT"
          ? "tippecanoe CLI not found on PATH; normalized GeoJSON written but binary .pmtiles not built"
          : `tippecanoe failed: ${err && err.message ? err.message : String(err)}`;
      if (manifestOutPath) {
        fs.mkdirSync(path.dirname(path.resolve(manifestOutPath)), { recursive: true });
        fs.writeFileSync(path.resolve(manifestOutPath), JSON.stringify(plan, null, 2) + "\n", "utf8");
      }
      return plan;
    }
    const headerBuf = fs.readFileSync(path.resolve(outputPath));
    const check = validatePmtilesHeader(headerBuf);
    if (!check.valid) {
      throw new Error(`Generated PMTiles failed header validation: ${check.reason}`);
    }
    plan.binaryBuilt = true;
    plan.pmtilesBytes = headerBuf.length;
    plan.pmtilesSha256 = crypto.createHash("sha256").update(headerBuf).digest("hex");
    plan.pmtilesVersion = check.version;
  }

  if (manifestOutPath) {
    fs.mkdirSync(path.dirname(path.resolve(manifestOutPath)), { recursive: true });
    fs.writeFileSync(path.resolve(manifestOutPath), JSON.stringify(plan, null, 2) + "\n", "utf8");
  }
  return plan;
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("build_pmtiles.mjs")
) {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const getFlag = (name) => {
    const idx = args.indexOf(name);
    return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null;
  };
  const plan = runPmtilesPipeline({
    inputPath: getFlag("--input"),
    outputPath: getFlag("--output") || "dist/pipeweb-infrastructure.pmtiles",
    normalizedOutPath: getFlag("--out-geojson"),
    manifestOutPath: getFlag("--manifest"),
    execute,
  });
  console.log(JSON.stringify(plan, null, 2));
  if (execute && !plan.binaryBuilt) {
    process.exitCode = 2;
  }
}
