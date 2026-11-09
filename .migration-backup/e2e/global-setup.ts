import fs from "node:fs";
import path from "node:path";
import { e2eDbDataDir, e2eDbNamespace } from "./utils/db-namespace";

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
}
