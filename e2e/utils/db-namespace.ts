import fs from "node:fs";
import path from "node:path";

/**
 * Where this Playwright invocation's PGlite database lives.
 *
 * The BFF runs on in-process PGlite and auto-migrates + seeds the demo tenant on first
 * request, so a data directory IS the test database. Before this module every invocation
 * — all four API shards, all eight UI shards, the isolated heavy files, the district
 * certification step — was pinned to ONE fixed directory (`e2e/.aivo-e2e-data`). Each
 * invocation boots a fresh dev server, which reads as isolation but is not: a row written
 * by shard 3 is still there when shard 8 starts.
 *
 * That is not hypothetical. `language-picker.ui.spec.ts` changed the seeded teacher's
 * account language to Spanish; six shards later `teacher-parity.ui.spec.ts` signed in as
 * the same teacher and asserted English chrome, and the account-language tier outranks the
 * cookie in `EffectiveLanguageResolver`, so the pages server-rendered in Spanish. The
 * failure surfaced in UI shard 8 of the `api-e2e` job — nowhere near the shard that caused
 * it. See docs/e2e/teacher-locale-contamination-reproduction.md.
 *
 * Resolution order, most explicit first:
 *
 *   1. `PGLITE_DATA_DIR` — an exact directory. Wins outright; nothing here second-guesses
 *      an operator who named a path. (Previously this variable was accepted from the
 *      environment and then silently overwritten by the config, which is why a CI step
 *      could not opt out of the shared directory.)
 *   2. `E2E_DB_NAMESPACE` — a logical name; the directory is derived under
 *      `e2e/.aivo-e2e-runs/<namespace>`. CI assigns one per independent invocation from
 *      run id + run attempt + a stable step id, so no two invocations (or two concurrent
 *      runs of the same workflow) can share mutable state.
 *   3. Neither set — `e2e/.aivo-e2e-data`, the documented stable local default. A
 *      developer running `npx playwright test` keeps one warm database across runs and
 *      pays the migrate+seed cost once; nothing about local ergonomics changes.
 *
 * Namespaced directories deliberately live under `.aivo-e2e-runs/`, a SIBLING of the local
 * default rather than a child of it, so cleaning up one namespace can never delete the
 * developer's database — or a concurrently running job's.
 */

const E2E_ROOT = path.join(__dirname, "..");

/** The stable local default, used when neither environment variable is set. */
export const DEFAULT_LOCAL_DATA_DIR = path.join(E2E_ROOT, ".aivo-e2e-data");

/** Parent of every namespaced directory. Never itself a database. */
export const NAMESPACE_ROOT = path.join(E2E_ROOT, ".aivo-e2e-runs");

/** The namespace reported when none was requested — evidence must never print an empty field. */
export const DEFAULT_NAMESPACE = "local-default";

/**
 * Reduce a namespace to a single safe path segment.
 *
 * A namespace is interpolated from workflow context (`github.run_id`, a step id), so it is
 * not attacker-controlled — but it IS used to build a path that gets recursively deleted,
 * and "not attacker-controlled today" is not a property worth betting a `rm -rf` on.
 * Separators and dot segments cannot survive this, so the result is always exactly one
 * directory below NAMESPACE_ROOT.
 */
export function sanitizeNamespace(raw: string): string {
  const flattened = raw.trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "");
  const bounded = flattened.slice(0, 120).replace(/[.-]+$/, "");
  return bounded.length > 0 ? bounded : DEFAULT_NAMESPACE;
}

/** The namespace label for evidence/manifests — the logical name, not the path. */
export function e2eDbNamespace(): string {
  const explicitNamespace = process.env.E2E_DB_NAMESPACE?.trim();
  if (explicitNamespace) return sanitizeNamespace(explicitNamespace);
  // An explicit directory has no logical name; report the leaf so evidence stays legible.
  const explicitDir = process.env.PGLITE_DATA_DIR?.trim();
  if (explicitDir) return sanitizeNamespace(path.basename(path.resolve(explicitDir)));
  return DEFAULT_NAMESPACE;
}

/**
 * The absolute PGlite data directory this invocation must use.
 *
 * The PARENT is created here, deliberately, and the leaf is not: PGlite creates its own data
 * directory with a NON-recursive mkdir, so a nested path whose parent is missing fails at
 * migration time with `ENOENT: no such file or directory, mkdir …`, the web server never
 * reports healthy, and the run dies as "Timed out waiting 180000ms from config.webServer" —
 * an error that says nothing about the real cause. The old fixed directory never hit this
 * because its parent was `e2e/` itself. Creating the LEAF instead would take that decision
 * away from PGlite for no benefit.
 */
export function e2eDbDataDir(): string {
  const dir = resolveDataDir();
  try {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
  } catch {
    // A parent that cannot be created is a real failure, but it belongs to the web server's
    // health check, which reports it with the migration context attached.
  }
  return dir;
}

function resolveDataDir(): string {
  const explicitDir = process.env.PGLITE_DATA_DIR?.trim();
  if (explicitDir) return path.resolve(explicitDir);
  const explicitNamespace = process.env.E2E_DB_NAMESPACE?.trim();
  if (explicitNamespace) return path.join(NAMESPACE_ROOT, sanitizeNamespace(explicitNamespace));
  return DEFAULT_LOCAL_DATA_DIR;
}
