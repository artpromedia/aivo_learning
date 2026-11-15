/**
 * Repository sweep: no source compares a configured secret with a
 * length-checked crypto.timingSafeEqual (deferred item X10).
 *
 *   a.length === b.length && timingSafeEqual(a, b)
 *
 * is constant time only once the lengths agree: a wrong-length guess returns
 * at once, so the response time tells a caller the configured secret's
 * length. Receivers compare SHA-256 digests instead (fixed length, so the
 * compare never short-circuits):
 *
 *   matchesLegacyInternalSecret / matchesInternalServiceToken  the internal secret
 *   timingSafeEqualString                                       any other secret
 *   createHash("sha256") on both sides + timingSafeEqual        packages without @aivo/security
 *
 * A length check is harmless where both sides are already digests, HMACs or
 * KDF outputs of a public, fixed length: the length says nothing about any
 * secret. Those sites are listed below with the reason; every other match
 * fails the sweep.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function repoRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("repository root (pnpm-workspace.yaml) not found");
}

const SKIP_DIRS = new Set([
  "node_modules", "dist", "dist-test", "build", ".next", ".turbo", "__tests__", "tests", "test", "e2e",
]);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) sourceFiles(full, out);
    else if (/\.(?:ts|tsx|mts|mjs|js)$/.test(name) && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(name)) out.push(full);
  }
  return out;
}

/** A length comparison followed (within a couple of lines) by timingSafeEqual. */
const LENGTH_CHECKED_COMPARE =
  /\.length\s*[!=]==?\s*[\w.[\]()]+\.length[\s\S]{0,120}?timingSafeEqual\(/g;

/**
 * Sites whose two sides have a public, fixed length (digest / HMAC / KDF
 * output), so the length check reveals nothing about a secret. Path → reason.
 */
const PUBLIC_LENGTH_SITES: Record<string, string> = {
  "services/learning-svc/src/services/projects/sharing.ts": "HMAC-SHA256 tags",
  "services/family-svc/src/lib/language-cascade.ts": "hex SHA-256 of the undo token vs the stored hash",
  "services/reports-svc/src/routes/role-exports.ts": "SHA-256 digest vs stored hex digest",
  "services/comms-svc/src/lib/unsubscribe.ts": "HMAC-SHA256 tags",
  "services/identity-svc/src/services/learner-pin.ts": "scrypt outputs of the stored key length",
  "services/billing-svc/src/lib/household-billing.ts": "hex HMAC-SHA256 signatures",
  "services/data-governance-svc/src/services/export-artifact-store.ts": "SHA-256 digest vs stored hex digest",
  "packages/security/src/mfa-crypto.ts": "hex SHA-256 OTP hashes",
  "packages/security/src/receipt-signing.ts": "hex HMAC-SHA256 signatures",
  "apps/web/src/server/services/focus/release.ts": "HMAC tags",
  "apps/web/src/server/services/billing/gateways.ts": "hex HMAC digests",
  "apps/web/src/server/services/devices/policy.ts": "SHA-256 digests",
  "apps/web/src/server/core/learner-pin.ts": "scrypt outputs of the stored key length",
  "apps/shop/src/lib/order-status.mjs": "HMAC tags",
};

function offenders(root: string): string[] {
  const out: string[] = [];
  for (const top of ["services", "packages", "apps"]) {
    const dir = path.join(root, top);
    if (!existsSync(dir)) continue;
    for (const file of sourceFiles(dir)) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      const src = readFileSync(file, "utf8");
      for (const match of src.matchAll(LENGTH_CHECKED_COMPARE)) {
        if (PUBLIC_LENGTH_SITES[rel]) continue;
        const line = src.slice(0, match.index).split("\n").length;
        out.push(`${rel}:${line}`);
      }
    }
  }
  return out;
}

describe("secret compares do not reveal the secret's length (X10)", () => {
  const root = repoRoot();

  it("no source compares a configured secret with a length-checked timingSafeEqual", () => {
    assert.deepEqual(
      offenders(root),
      [],
      "compare SHA-256 digests (matchesLegacyInternalSecret / timingSafeEqualString from @aivo/security)",
    );
  });

  it("every allow-listed public-length site still exists and still matches", () => {
    for (const rel of Object.keys(PUBLIC_LENGTH_SITES)) {
      const file = path.join(root, rel);
      assert.ok(existsSync(file), `${rel} moved: update the allow list`);
      LENGTH_CHECKED_COMPARE.lastIndex = 0;
      assert.match(readFileSync(file, "utf8"), LENGTH_CHECKED_COMPARE, `${rel} no longer length-checks: drop it`);
    }
  });

  it("recognises the helpers it exists to catch", () => {
    for (const sample of [
      "  return a.length === b.length && timingSafeEqual(a, b);",
      "    return a.length === b.length && crypto.timingSafeEqual(a, b);",
      "  return ab.length === bb.length && timingSafeEqual(ab, bb);",
      "  if (a.length !== b.length) return false;\n  return timingSafeEqual(a, b);",
      "  if (aBuf.length !== bBuf.length) return false;\n  return timingSafeEqual(aBuf, bBuf);",
      "  return supplied.length === token.length && timingSafeEqual(supplied, token);",
    ]) {
      LENGTH_CHECKED_COMPARE.lastIndex = 0;
      assert.match(sample, LENGTH_CHECKED_COMPARE, sample);
    }
    LENGTH_CHECKED_COMPARE.lastIndex = 0;
    assert.doesNotMatch("return timingSafeEqual(digest(presented), digest(expected));", LENGTH_CHECKED_COMPARE);
  });
});
