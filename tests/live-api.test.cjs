"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("workers/live-api.js", "utf8").replace(
  "export default {",
  "const worker = {"
) + "\nglobalThis.__worker = worker;";

function loadWorker(upstreamFetch, cacheOverrides = {}) {
  const cache = {
    async match() { return null; },
    async put() { return true; },
    ...cacheOverrides
  };
  const context = {
    Request,
    Response,
    Headers,
    URL,
    Date,
    Number,
    Array,
    Boolean,
    String,
    JSON,
    TextDecoder,
    Uint8Array,
    ReadableStream,
    Promise,
    fetch: upstreamFetch,
    caches: { default: cache }
  };
  vm.runInNewContext(source, context);
  return {
    worker: context.__worker,
    context: { waitUntil() {} }
  };
}

async function run() {
  const payload = {
    time: 123,
    states: [["abc123", "TEST", "Example", 0, 123, 77.2, 12.5, 1000, false, 10, 90, 0]]
  };
  const good = loadWorker(async () => new Response(JSON.stringify(payload), { status: 200 }));
  const live = await good.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    good.context
  );
  const liveBody = await live.json();
  assert.equal(live.status, 200);
  assert.equal(liveBody.status, "LIVE");
  assert.equal(liveBody.count, 1);

  const cacheReadFailure = loadWorker(
    async () => new Response(JSON.stringify(payload), { status: 200 }),
    { async match() { throw new Error("cache unavailable"); } }
  );
  const cacheFallback = await cacheReadFailure.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    cacheReadFailure.context
  );
  assert.equal(cacheFallback.status, 200);
  assert.equal(cacheFallback.headers.get("x-pipeweb-cache"), "MISS");
  assert.equal((await cacheFallback.json()).status, "LIVE");

  const cacheWriteFailure = loadWorker(
    async () => new Response(JSON.stringify(payload), { status: 200 }),
    {
      async put() { throw new Error("cache write unavailable"); }
    }
  );
  const cacheWriteFallback = await cacheWriteFailure.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    cacheWriteFailure.context
  );
  assert.equal(cacheWriteFallback.status, 200);
  assert.equal((await cacheWriteFallback.json()).status, "LIVE");

  const tooLarge = loadWorker(async () => new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(8 * 1024 * 1024 + 1));
        controller.close();
      }
    }),
    { status: 200 }
  ));
  const rejected = await tooLarge.worker.fetch(
    new Request("https://worker.example/api/aircraft"),
    {},
    tooLarge.context
  );
  const rejectedBody = await rejected.json();
  assert.equal(rejected.status, 502);
  assert.equal(rejectedBody.status, "OFFLINE");
  assert.match(rejectedBody.detail, /8 MiB size limit/);
  console.log("Live API tests passed: valid feed, cache failures, and bounded upstream body.");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
