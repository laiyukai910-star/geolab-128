const { createServer } = require("node:http");
const { createReadStream } = require("node:fs");
const { stat, realpath } = require("node:fs/promises");
const { pipeline } = require("node:stream");
const path = require("node:path");

const PREFERRED_LOCAL_PORT = 48128;
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".csv": "text/csv; charset=utf-8"
};

async function startLocalServer(root, { port = PREFERRED_LOCAL_PORT, fallback = true, identity = "", handleApi } = {}) {
  const resolvedRoot = await realpath(root);
  if (!(await stat(path.join(resolvedRoot, "index.html"))).isFile()) throw new Error("GeoLab index.html is missing");
  const server = createServer(async (request, response) => {
    try {
      const origin = `http://127.0.0.1:${server.address().port}`;
      if (request.headers.host !== new URL(origin).host) {
        response.writeHead(403).end();
        return;
      }
      const url = new URL(request.url || "/", origin);
      if (identity && request.method === "GET" && url.pathname === "/__geolab_ready") {
        response.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end(identity);
        return;
      }
      if (handleApi?.(request, response, url, origin)) return;
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" }).end();
        return;
      }
      const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
      const filename = await realpath(path.resolve(resolvedRoot, `.${pathname}`));
      const relative = path.relative(resolvedRoot, filename);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        response.writeHead(403).end();
        return;
      }
      const info = await stat(filename);
      if (!info.isFile()) throw new Error("not a file");
      const etag = `"${info.size.toString(16)}-${Math.round(info.mtimeMs).toString(16)}"`;
      const headers = {
        "Content-Type": MIME_TYPES[path.extname(filename).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "ETag": etag,
        "Cross-Origin-Resource-Policy": "same-origin"
      };
      if (request.headers["if-none-match"] === etag) {
        response.writeHead(304, headers).end();
      } else if (request.method === "HEAD") {
        response.writeHead(200, { ...headers, "Content-Length": info.size }).end();
      } else {
        const stream = createReadStream(filename);
        await new Promise((resolve, reject) => {
          stream.once("open", resolve);
          stream.once("error", reject);
        });
        response.writeHead(200, { ...headers, "Content-Length": info.size });
        pipeline(stream, response, () => {});
      }
    } catch {
      if (!response.headersSent) response.writeHead(404).end("not found");
      else response.destroy();
    }
  });
  const listen = (targetPort) => new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(targetPort, "127.0.0.1");
  });
  try {
    await listen(port);
  } catch (error) {
    if (!fallback || error.code !== "EADDRINUSE") throw error;
    await listen(0);
  }
  const activePort = server.address().port;
  return { server, url: `http://127.0.0.1:${activePort}/`, port: activePort };
}

module.exports = { startLocalServer, PREFERRED_LOCAL_PORT };
