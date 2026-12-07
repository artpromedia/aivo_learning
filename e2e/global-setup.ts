import fs from "node:fs";
import path from "node:path";
import { e2eDbDataDir, e2eDbNamespace } from "./utils/db-namespace";
import { mintCookie, mintTenantCookie, SEEDED, type Role } from "./utils/session";

const WARMUP_ROLES = new Set<Role>(Object.keys(SEEDED) as Role[]);

/**
 * Compile first-hit `next dev` routes before Playwright starts test #1's timer.
 *
 * Across 15 consecutive CI E2E runs, all 36 flaky retries had one cause: the
 * first test in a fresh `ui-journeys` shard hit an uncompiled route on a 2-core
 * runner (45-65 s Turbopack compile), exhausting the 60 s test budget on
 * attempt #1 and passing in seconds on retry #1. Warming the lane's entry
 * routes via read-only GETs with an isolated warmup actor moves compilation out
 * of test #1 without raising timeouts or weakening assertions.
 */
async function warmupDevRoutes(): Promise<void> {
  if (process.env.E2E_BASE_URL) return;
  const raw = process.env.E2E_WARMUP_ROUTES?.trim();
  if (!raw) return;
  const port = Number(process.env.E2E_PORT ?? 3000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const entries = raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  for (const entry of entries) {
    const colon = entry.indexOf(":");
    const roleToken = colon > 0 ? entry.slice(0, colon) : "anon";
    const routePath = colon > 0 ? entry.slice(colon + 1) : entry;
    if (!routePath.startsWith("/")) continue;
    const headers: Record<string, string> = {};
    if (roleToken !== "anon" && WARMUP_ROLES.has(roleToken as Role)) {
      const role = roleToken as Role;
      const cookie =
        role === "district_admin" || role === "school_admin" || role === "sped_lead"
          ? mintTenantCookie(role, "tenant-demo", `e2e-warmup-${role}`)
          : mintCookie(role, `e2e-warmup-${role}`);
      headers.cookie = `${cookie}; aivo_locale=en`;
    } else {
      headers.cookie = "aivo_locale=en";
    }
    const started = Date.now();
    try {
      const res = await fetch(`${baseUrl}${routePath}`, {
        method: "GET",
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(150_000),
      });
      await res.arrayBuffer();
      console.log(`[e2e-warmup] GET ${routePath} (${roleToken}) -> ${res.status} in ${Date.now() - started}ms`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[e2e-warmup] GET ${routePath} (${roleToken}) failed after ${Date.now() - started}ms: ${msg}`);
    }
  }
}

/**
 * Invocation-level state manifest (CI evidence).
 *
 * One small JSON file per Playwright invocation, written before any test runs, so EVERY
 * invocation — green, red, or killed mid-run — leaves a record of WHICH database namespace it
 * ran against and under which run/attempt/SHA. This is the file that would have answered
 * "which shard wrote the Spanish row?" in minutes instead of a bisection: the failed run's
 * artifact showed teacher pages in Spanish but nothing tied the eight sequential UI shards to
 * the one PGlite directory they all shared.
 *
 * Locale-specific rows (actor id, expected vs effective locale, source) are appended to the
 * side-car `locale-state-<namespace>.jsonl` by utils/locale-fixture.ts as tests provision and
 * verify languages. Everything in both files is redacted by construction: run identifiers,
 * namespace, actor ids and locale codes only — no cookies, tokens, PINs, emails or passwords.
 */
export default async function globalSetup(): Promise<void> {
  const namespace = e2eDbNamespace();
  const dir = process.env.E2E_STATE_MANIFEST_DIR?.trim() || path.join(__dirname, "state-manifest");
  const file = path.join(dir, `invocation-${namespace}.json`);
  const manifest = {
    runId: process.env.GITHUB_RUN_ID ?? "local",
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? "local",
    sha: process.env.GITHUB_SHA ?? "local",
    namespace,
    pgliteDataDir: e2eDbDataDir(),
    startedAt: new Date().toISOString(),
  };
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  } catch {
    // Evidence is additive — a manifest that cannot be written must not fail the invocation.
  }
  await warmupDevRoutes();
}
