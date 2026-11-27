const assert = require("node:assert/strict");
const path = require("node:path");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { test } = require("node:test");
const { startLocalServer } = require("./local-server.cjs");

const root = path.join(__dirname, "..", "geo-sim");

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
}

test("waits for GeoLab content and uses another port when the requested one is busy", async () => {
  const occupied = createServer((request, response) => response.end("other service"));
  occupied.listen(0, "127.0.0.1");
  await once(occupied, "listening");
  const port = occupied.address().port;
  try {
    await assert.rejects(startLocalServer(root, { port, fallback: false }), { code: "EADDRINUSE" });
    const local = await startLocalServer(root, { port, identity: "test-installation" });
    try {
      assert.notEqual(local.port, port);
      assert.equal(local.server.address().address, "127.0.0.1");
      const ready = await fetch(new URL("/__geolab_ready", local.url));
      assert.equal(await ready.text(), "test-installation");
      const page = await fetch(local.url);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /GeoLab 128/);
      const wasmUrl = new URL("vendor/geolab/geolab_core.wasm", local.url);
      const head = await fetch(wasmUrl, { method: "HEAD" });
      assert.equal(head.headers.get("Content-Type"), "application/wasm");
      const cached = await fetch(wasmUrl, { headers: { "If-None-Match": head.headers.get("ETag") } });
      assert.equal(cached.status, 304);
    } finally {
      await close(local.server);
    }
  } finally {
    await close(occupied);
  }
});
