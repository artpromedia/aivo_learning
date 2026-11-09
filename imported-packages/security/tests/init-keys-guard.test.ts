import { test } from "node:test";
import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as path from "node:path";
import * as os from "node:os";
import * as fs from "node:fs";

/**
 * initKeys must never silently auto-generate an ephemeral RS256 keypair in
 * production: that would sign tokens with a throwaway key that dies on restart
 * and is rejected by other replicas. It must fail closed instead. In
 * non-production it may generate keys for developer convenience.
 *
 * Each case runs in its own child process so NODE_ENV / JWT_* env is fully
 * isolated (top-level node:test cases share process.env and run concurrently),
 * and each gets a FRESH empty JWT_KEY_DIR so the non-production case's persisted
 * keys can never be found by the production case.
 */

// The test build (tsconfig.test.json) compiles src → dist-test/src, so this
// test file at dist-test/tests/*.js sees the freshly-built module one dir up.
const builtIndex = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "index.js",
);
const builtIndexUrl = pathToFileURL(builtIndex).href;

/** Run initKeys() in a child with the given NODE_ENV, no JWT env keys, and a
 *  fresh empty key dir. Returns the child's last output line. */
function runInitKeysInChild(nodeEnv: string): { threw: boolean; message: string } {
  const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-jwt-guard-"));
  const script = `
    import { initKeys } from ${JSON.stringify(builtIndexUrl)};
    initKeys().then(
      () => { console.log("RESOLVED"); },
      (err) => { console.log("THREW:" + (err && err.message ? err.message : String(err))); },
    );
  `;
  // Build the child env WITHOUT the JWT env keys (deleting is more reliable than
  // setting "" across platforms) so initKeys reaches the generate-or-throw path.
  const childEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (typeof v === "string") childEnv[k] = v;
  delete childEnv.JWT_PRIVATE_KEY;
  delete childEnv.JWT_PUBLIC_KEY;
  childEnv.NODE_ENV = nodeEnv;
  childEnv.JWT_KEY_DIR = keyDir; // fresh + empty for this case
  try {
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      env: childEnv,
      encoding: "utf8",
    });
    const line = out.trim().split(/\r?\n/).pop() ?? "";
    return { threw: line.startsWith("THREW:"), message: line };
  } finally {
    fs.rmSync(keyDir, { recursive: true, force: true });
  }
}

test("initKeys throws in production when no JWT keys are configured", () => {
  const r = runInitKeysInChild("production");
  assert.equal(r.threw, true, `expected a throw, got: ${r.message}`);
  assert.match(r.message, /JWT signing keys are not configured/);
});

test("initKeys generates an ephemeral keypair outside production", () => {
  const r = runInitKeysInChild("development");
  assert.equal(r.threw, false, `expected no throw, got: ${r.message}`);
  assert.match(r.message, /RESOLVED/);
});
