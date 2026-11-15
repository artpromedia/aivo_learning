/**
 * Repository sweep: no sender presents the PUBLIC dev token / key as a
 * credential outside local development (deferred item X9).
 *
 * family-svc sent "aivo-internal-dev-token" to brain-svc whenever
 * INTERNAL_SERVICE_TOKEN was unset, in every environment. The same shape sat
 * in ~70 other senders (INTERNAL_SERVICE_TOKEN, INTERNAL_SERVICE_KEY and
 * INTERNAL_AI_TOKEN), and the guarded ones only checked
 * NODE_ENV === "production", so staging sent the public value too. Senders
 * now resolve the secret with
 *
 *   TypeScript  internalSenderSecret(name) / internalServiceToken()
 *               (@aivo/security/internal-service-token)
 *   Python      internal_sender_secret(name) / is_deployed_environment()
 *               (ai_svc.internal_secret, brain_svc.internal_secret)
 *
 * which send the configured value, the dev value only in local development,
 * else "" (production and staging, NODE_ENV or ENV), so an unset secret fails
 * the call at the receiver.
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
  ".venv", "venv", "__pycache__",
]);

function sourceFiles(dir: string, exts: RegExp, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, exts, out);
    else if (exts.test(name) && !/(?:\.(?:test|spec)\.[cm]?[jt]sx?|^test_.*\.py)$/.test(name)) out.push(full);
  }
  return out;
}

const DEV = String.raw`"(?:aivo-internal-dev-(?:token|key)|dev-tutor-svc-internal)"`;

/** TypeScript shapes that present the public value outside local development. */
const TS_PATTERNS: Array<[string, RegExp]> = [
  ["unguarded fallback", new RegExp(String.raw`(?:\|\||\?\?)\s*${DEV}`)],
  ["production-only guard", new RegExp(String.raw`(?:"production"|\bIS_PROD|\bisProd\(\))\s*\?\s*(?:""|null)\s*:\s*(?:${DEV}|DEV_\w*(?:TOKEN|KEY)\b)`)],
  ["production-only early return", new RegExp(String.raw`===\s*"production"\)\s*return[^;]*;\s*return\s+${DEV}`)],
];

/** Python shapes: an unguarded `or`, or a production-only guard before the dev literal. */
const PY_PATTERNS: Array<[string, RegExp]> = [
  ["unguarded fallback", new RegExp(String.raw`\bor\s*(?:_?DEV_\w*TOKEN\b|${DEV})`)],
  // `== "production"` (or `!= "production"`) guarding the dev literal, on the
  // same line or up to five lines before / after it.
  ["production-only guard", new RegExp(String.raw`[!=]=\s*"production"[^\n]*(?:\n[^\n]*){0,5}?${DEV}`)],
  ["production-only guard", new RegExp(String.raw`${DEV}[^\n]*(?:\n[^\n]*){0,2}?[!=]=\s*"production"`)],
  // A production-only helper (`_is_production()`) choosing the dev value.
  ["production-only guard", new RegExp(String.raw`_is_production\(\)[^\n]*(?:\n[^\n]*){0,5}?(?:${DEV}|_?DEV_\w*TOKEN\b)`)],
];

function offenders(root: string, files: string[], patterns: Array<[string, RegExp]>, comment: RegExp): string[] {
  const out: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.replace(comment, ""))
      .join("\n");
    for (const [label, pattern] of patterns) {
      const match = pattern.exec(src);
      if (match) {
        const line = src.slice(0, match.index).split("\n").length;
        out.push(`${path.relative(root, file)}:${line} (${label})`);
      }
    }
  }
  return out;
}

describe("no sender presents the public dev secret outside local development (X9)", () => {
  const root = repoRoot();
  const tops = ["services", "packages", "apps"].map((d) => path.join(root, d)).filter((d) => existsSync(d));

  it("TypeScript services, packages and apps", () => {
    const files = tops
      .flatMap((d) => sourceFiles(d, /\.(?:ts|tsx|mts)$/))
      .filter((f) => !f.includes(`${path.sep}packages${path.sep}security${path.sep}src${path.sep}`));
    assert.ok(files.length > 500, `the sweep saw the source tree (${files.length} files)`);
    assert.deepEqual(
      offenders(root, files, TS_PATTERNS, /\/\/.*$|^\s*\*.*$/),
      [],
      "resolve the secret with internalSenderSecret / internalServiceToken from @aivo/security/internal-service-token",
    );
  });

  it("Python services", () => {
    const files = tops
      .flatMap((d) => sourceFiles(d, /\.py$/))
      .filter((f) => !/internal_secret\.py$/.test(f));
    assert.ok(files.length > 50, `the sweep saw the Python services (${files.length} files)`);
    assert.deepEqual(
      offenders(root, files, PY_PATTERNS, /#.*$/),
      [],
      "resolve the secret with internal_sender_secret / is_deployed_environment",
    );
  });

  it("recognises the shapes it exists to catch", () => {
    for (const sample of [
      'const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token";',
      'return process.env.INTERNAL_SERVICE_TOKEN ?? "aivo-internal-dev-token";',
      'key: process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key",',
      '  (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");',
      'const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");',
      'const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || "dev-tutor-svc-internal";',
      "  return IS_PROD ? \"\" : DEV_INTERNAL_AI_TOKEN;",
      '  process.env.INTERNAL_SERVICE_KEY || (isProd() ? "" : "aivo-internal-dev-key");',
      "  return IS_PROD ? \"\" : DEV_TOKEN;",
      'if (process.env.NODE_ENV === "production") return "\\0X\\0";\n  return "aivo-internal-dev-token";',
    ]) {
      assert.ok(TS_PATTERNS.some(([, p]) => p.test(sample)), sample);
    }
    for (const sample of [
      'return {"X-Service-Token": os.environ.get("INTERNAL_SERVICE_TOKEN") or _DEV_SERVICE_TOKEN}',
      '    "" if os.environ.get("NODE_ENV") == "production" else "aivo-internal-dev-token"',
      '    if os.environ.get("NODE_ENV") == "production":\n        return None\n    return "aivo-internal-dev-key"',
      '    "dev-tutor-svc-internal" if os.environ.get("NODE_ENV", "development") != "production" else None',
      '    return None if _is_production() else DEV_SERVICE_TOKEN',
      '    if _is_production():\n        return "\\0X\\0"\n    return _DEV_FALLBACK_TOKEN',
      '    "dev-tutor-svc-internal"\n    if os.environ.get("NODE_ENV", "development") != "production"\n    else None',
    ]) {
      assert.ok(PY_PATTERNS.some(([, p]) => p.test(sample)), sample);
    }
    // The fixed forms pass.
    for (const sample of [
      'const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");',
      'return runtimeEnv === "production" || runtimeEnv === "staging" ? "" : "aivo-internal-dev-key";',
      'return IS_PROD ? "" : "http://localhost:3004";',
      'return env.NODE_ENV === "production" ? null : DEV_LEARNING_SVC_URL;',
    ]) {
      assert.ok(!TS_PATTERNS.some(([, p]) => p.test(sample)), sample);
    }
  });
});
