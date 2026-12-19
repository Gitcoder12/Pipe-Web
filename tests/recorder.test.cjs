const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("src/feeds/recorder.js", "utf8");
const window = {};
vm.runInNewContext(source, { window, indexedDB: undefined, Date, Promise, Set, TypeError, Error, JSON });

async function run() {
  assert.equal(typeof window.PipeWebRecorder.record, "function");
  await assert.rejects(window.PipeWebRecorder.record("train", {}), /Observation type/);
  await assert.rejects(window.PipeWebRecorder.record("ship", null), /Observation data/);
  await assert.rejects(
    window.PipeWebRecorder.record("ship", { payload: "x".repeat(64 * 1024) }),
    /exceeds the 65536-character storage limit/
  );
  const circular = {};
  circular.self = circular;
  await assert.rejects(
    window.PipeWebRecorder.record("ship", circular),
    /JSON-serializable/
  );
  await assert.rejects(
    window.PipeWebRecorder.record("ship", { mmsi: "123456789" }),
    /storage is unavailable/
  );
  console.log("Recorder tests passed: API, validation and graceful no-IndexedDB failure.");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
