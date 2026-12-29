import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = path.join(projectRoot, "scripts", "terrain", "server.py");
const requirementsPath = path.join(projectRoot, "scripts", "terrain", "requirements.txt");
const pythonProbe = "import numpy, rasterio; print('NumPy and Rasterio are available')";
const vitePath = path.join(projectRoot, "node_modules", "vite", "bin", "vite.js");
const setupCommand =
  process.platform === "win32"
    ? "py -m venv .venv && .venv\\Scripts\\python.exe -m pip install -r scripts/terrain/requirements.txt"
    : "python3 -m venv .venv && .venv/bin/python -m pip install -r scripts/terrain/requirements.txt";
const children = new Set();
let shuttingDown = false;
let shutdownTimer;

function log(message) {
  process.stderr.write(`[dev] ${message}\n`);
}

function pythonCandidates() {
  const configured = process.env.GEDTM30_PYTHON?.trim();
  if (configured) return [{ command: configured, source: "GEDTM30_PYTHON" }];

  const localPaths =
    process.platform === "win32"
      ? [
          path.join(projectRoot, ".venv", "Scripts", "python.exe"),
          path.join(projectRoot, "venv", "Scripts", "python.exe"),
        ]
      : [path.join(projectRoot, ".venv", "bin", "python"), path.join(projectRoot, "venv", "bin", "python")];
  const local = localPaths.find(existsSync);
  const candidates = [];
  if (local) candidates.push({ command: local, source: "project-local virtual environment" });
  candidates.push({ command: process.platform === "win32" ? "python" : "python3", source: "PATH" });
  return candidates;
}

function checkPython(candidate) {
  const result = spawnSync(candidate.command, ["-c", pythonProbe], {
    cwd: projectRoot,
    encoding: "utf8",
    timeout: 5_000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    return {
      ok: false,
      details: (result.stderr || result.error?.message || `Python exited with code ${result.status}`).trim(),
    };
  }
  return { ok: true };
}

function spawnChild(label, command, args) {
  let child;
  try {
    child = spawn(command, args, {
      cwd: projectRoot,
      env: process.env,
      stdio: "inherit",
      windowsHide: true,
    });
  } catch (error) {
    log(`Could not start ${label}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }

  children.add(child);
  child.once("error", (error) => {
    log(`Could not start ${label}: ${error.message}`);
    children.delete(child);
    if (label === "Vite") shutdown(1);
    else log("Vite will remain available; terrain preparation needs the local API.");
  });
  child.once("exit", (code, signal) => {
    children.delete(child);
    if (shuttingDown) {
      if (children.size === 0) finishShutdown();
      return;
    }
    if (label === "Vite") {
      shutdown(code ?? 1);
    } else {
      log(`Terrain service stopped${signal ? ` after ${signal}` : ` with exit code ${code}`}. Vite remains available.`);
      if (code && code !== 0) {
        log(
          "Check the Python traceback above and GEDTM30_HOST/GEDTM30_PORT if the service could not bind its address.",
        );
      }
    }
  });
  return child;
}

function finishShutdown() {
  if (shutdownTimer) clearTimeout(shutdownTimer);
  process.exitCode = process.exitCode ?? 0;
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  }
  shutdownTimer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    finishShutdown();
  }, 2_000);
  shutdownTimer.unref();
  if (children.size === 0) finishShutdown();
}

process.once("SIGINT", () => shutdown(130));
process.once("SIGTERM", () => shutdown(143));

if (!existsSync(vitePath)) {
  log("Vite is not installed. Run `npm ci` in the Mission Studio project, then run `npm run dev`.");
  process.exit(1);
}

const candidates = pythonCandidates();
let python;
const failures = [];
for (const candidate of candidates) {
  const result = checkPython(candidate);
  if (result.ok) {
    python = candidate;
    break;
  }
  failures.push(`${candidate.source} (${candidate.command}): ${result.details}`);
}

if (python) {
  log(`Starting terrain service with ${python.source} (${python.command}).`);
  const terrain = spawnChild("terrain service", python.command, [serverPath]);
  if (!terrain) log("Vite will remain available; terrain preparation needs the local API.");
} else {
  log("Terrain service is unavailable; Vite will still start.");
  if (process.env.GEDTM30_PYTHON?.trim()) {
    log(`GEDTM30_PYTHON is set to ${process.env.GEDTM30_PYTHON}, but its Python environment is not ready.`);
  }
  for (const failure of failures) log(failure);
  log(`Install the service dependencies once with: ${setupCommand}`);
  log(`Requirements: ${requirementsPath}`);
}

log("Starting Vite.");
spawnChild("Vite", process.execPath, [vitePath, ...process.argv.slice(2)]);
