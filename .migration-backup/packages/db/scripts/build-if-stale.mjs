#!/usr/bin/env node
/**
 * Build @aivo/db's dist at most once per source state, safely under
 * concurrency.
 *
 * Why: service test scripts pre-build this package inline
 * (`pnpm --filter @aivo/db run build && …`) so `pnpm test` works standalone
 * in any service. Under `turbo test` those inline builds run in PARALLEL
 * with other services' already-running tests — and a raw `tsc` rewrites
 * every file in dist/, so a test that imports (or dynamically imports) a
 * dist file mid-rewrite crashes on a truncated module. That is the
 * intermittent CI "verify" failure: `Parse error …/db/dist/<file>.js:1:1`
 * from tsx inside an unrelated service's suite.
 *
 * How:
 *   - Freshness stamp: dist/.build-stamp. When the stamp is newer than every
 *     input (src/**, tsconfig.json, package.json), the build is skipped —
 *     so by the time turbo's test phase runs (turbo already built this
 *     package via `^build`, which stamps), the inline pre-builds become
 *     no-ops and dist is never rewritten while tests are running.
 *   - Lock: .build-lock directory (atomic mkdir). Concurrent invocations
 *     wait for the winner, then skip via the fresh stamp. A crashed build's
 *     lock is stolen after LOCK_STALE_MS.
 *   - `--force` (used by the package's `build` script itself) always
 *     rebuilds, but still under the lock and still stamps.
 *
 * The stamp lives inside dist/ so turbo's `outputs: ["dist/**"]` caches and
 * restores it together with the build it describes.
 */
import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(pkgRoot, "dist");
const stampFile = path.join(distDir, ".build-stamp");
const lockDir = path.join(pkgRoot, ".build-lock");
const force = process.argv.includes("--force");

const LOCK_STALE_MS = 180_000;
const WAIT_POLL_MS = 250;
const WAIT_MAX_MS = 300_000;

function newestInputMtime() {
  let newest = 0;
  const walk = (p) => {
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) {
      for (const entry of fs.readdirSync(p)) walk(path.join(p, entry));
    } else if (st.mtimeMs > newest) {
      newest = st.mtimeMs;
    }
  };
  walk(path.join(pkgRoot, "src"));
  walk(path.join(pkgRoot, "tsconfig.json"));
  walk(path.join(pkgRoot, "package.json"));
  return newest;
}

function isFresh() {
  try {
    return fs.statSync(stampFile).mtimeMs >= newestInputMtime();
  } catch {
    return false;
  }
}

function tryLock() {
  try {
    fs.mkdirSync(lockDir);
    return true;
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    try {
      if (Date.now() - fs.statSync(lockDir).mtimeMs > LOCK_STALE_MS) {
        fs.rmSync(lockDir, { recursive: true, force: true });
        return tryLock();
      }
    } catch {
      // lock vanished between stat and rm — retry on the next poll
    }
    return false;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  if (!force && isFresh()) return;

  const waitStart = Date.now();
  while (!tryLock()) {
    await sleep(WAIT_POLL_MS);
    // The lock holder may have produced exactly the build we need.
    if (!force && isFresh()) return;
    if (Date.now() - waitStart > WAIT_MAX_MS) {
      throw new Error("timed out waiting for the @aivo/db build lock");
    }
  }
  try {
    // Re-check after winning the lock — the previous holder may have built.
    if (!force && isFresh()) return;
    execSync("pnpm exec tsc", { cwd: pkgRoot, stdio: "inherit" });
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(stampFile, new Date().toISOString());
  } finally {
    fs.rmSync(lockDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
