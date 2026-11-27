const { execFile, spawn } = require("node:child_process");
const { realpathSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const path = require("node:path");
const { startLocalServer } = require("./local-server.cjs");

const root = realpathSync(path.join(__dirname, "..", "geo-sim"));
const identity = createHash("sha256").update(root.toLowerCase()).digest("hex");
const ports = [5179, 5180, 5181, 5182];
const servePort = process.argv[2] === "--serve" ? Number(process.argv[3]) : null;

async function servesGeoLab(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/__geolab_ready`, {
      redirect: "error",
      signal: AbortSignal.timeout(350)
    });
    return response.ok && (await response.text()) === identity;
  } catch {
    return false;
  }
}

async function launch() {
  let port = null;
  for (const candidate of ports) {
    if (await servesGeoLab(candidate)) {
      port = candidate;
      break;
    }
  }
  if (port === null) {
    for (const candidate of ports) {
      const child = spawn(process.execPath, [__filename, "--serve", String(candidate)], {
        detached: true, windowsHide: true, stdio: "ignore"
      });
      let stopped = false;
      child.on("error", () => { stopped = true; });
      child.on("exit", () => { stopped = true; });
      child.unref();
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (await servesGeoLab(candidate)) {
          port = candidate;
          break;
        }
        if (stopped) {
          // A concurrent launcher can win the bind just as this child exits.
          if (await servesGeoLab(candidate)) port = candidate;
          break;
        }
        await delay(100);
      }
      if (port !== null) break;
      if (!stopped) child.kill();
    }
  }
  if (port === null) throw new Error("Unable to start GeoLab on ports 5179-5182.");
  const url = `http://127.0.0.1:${port}/`;
  console.log(url);
  if (!process.argv.includes("--no-open")) {
    await new Promise((resolve, reject) => {
      execFile("cmd.exe", ["/d", "/s", "/c", `"start "" ${url}"`], {
        windowsHide: true, windowsVerbatimArguments: true
      }, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
}

const task = servePort === null ? launch() : ports.includes(servePort)
  ? startLocalServer(root, { port: servePort, fallback: false, identity })
  : Promise.reject(new Error("Invalid GeoLab port."));
task.catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
