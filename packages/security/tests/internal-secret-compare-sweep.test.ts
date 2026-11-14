/**
 * Repository sweep: no service or shared package compares the internal
 * service secret with an equality operator (red team 2026-11-04, SEC-2).
 *
 * `===` / `!==` (and Python `==` / `!=`) return at the first differing byte,
 * so response time leaks how much of a guessed secret was right. Receivers
 * use the shared constant-time checks instead:
 *
 *   TypeScript  matchesInternalServiceToken(presented)            every configured name
 *               matchesLegacyInternalSecret(presented, expected)  one specific value
 *               (packages that cannot depend on @aivo/security: SHA-256
 *               digests + crypto.timingSafeEqual)
 *   Python      hmac.compare_digest(presented.encode(), expected.encode())
 *
 * The sweep is deliberately narrow: it looks for the header-derived and
 * env-derived names these checks use, not for every `===` in the tree.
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

const SKIP_DIRS = new Set(["node_modules", "dist", "dist-test", "build", "__tests__", "tests", "test", ".venv", "venv", "__pycache__"]);

function sourceFiles(dir: string, exts: string[], out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) sourceFiles(full, exts, out);
    else if (exts.some((ext) => name.endsWith(ext)) && !/\.(test|spec)\.[cm]?[jt]s$/.test(name)) out.push(full);
  }
  return out;
}

/** Names that hold the configured secret or the value a caller presented for it. */
const SECRET = String.raw`(?:INTERNAL_SERVICE_TOKEN|INTERNAL_SERVICE_KEY|INTERNAL_KEY|INTERNAL_TOKEN|EXPECTED_SERVICE_TOKEN|expectedServiceToken|expectedToken|expectedKey|internalToken|internalKey|serviceToken)`;
const TS_PATTERNS: RegExp[] = [
  // <anything> === SECRET   /   SECRET === <anything>
  new RegExp(String.raw`[!=]==\s*(?:process\.env\.)?${SECRET}\b`),
  new RegExp(String.raw`\b${SECRET}\s*[!=]==(?!\s*(?:undefined\b|null\b|""|''))`),
  // the bearer form and the generic presented/expected form
  /auth\.slice\(7\)\s*[!=]==/,
  /\bpresented\s*[!=]==\s*expected\b/,
  /\bheaderValue\s*[!=]==\s*expected/,
  /\bprovided\s*[!=]==\s*internalKey\b/,
  // a secret in a membership test
  new RegExp(String.raw`\.includes\(\s*(?:presented|provided|${SECRET})\s*\)`),
  /req(?:uest)?\.headers\[\s*["']x-(?:service-token|internal-key)["']\s*\]\s*[!=]==/,
];
const PY_PATTERNS: RegExp[] = [
  /\b(?:x_service_token|x_internal_auth|x_internal_key)\s*(?:==|!=)/,
  /(?:==|!=)\s*(?:INTERNAL_SERVICE_TOKEN|_INTERNAL_TOKEN|INTERNAL_KEY)\b/,
  /\bprovided\s*!=\s*expected\b/,
];

/** A `typeof x === "string"` guard is a type check, not a comparison of the secret. */
const TYPEOF_GUARD = /typeof\s+[\w$.[\]"'-]+\s*[!=]==\s*["'][a-z]+["']/g;

function caught(code: string, patterns: RegExp[]): boolean {
  const stripped = code.replace(TYPEOF_GUARD, "");
  return patterns.some((pattern) => pattern.test(stripped));
}

function sweep(files: string[], patterns: RegExp[], comment: RegExp, root: string): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (caught(line.replace(comment, ""), patterns)) {
        offenders.push(`${path.relative(root, file)}:${index + 1}: ${line.trim()}`);
      }
    });
  }
  return offenders;
}

describe("internal secret comparisons are constant time everywhere", () => {
  const root = repoRoot();
  const roots = ["services", "packages"].map((dir) => path.join(root, dir)).filter((dir) => existsSync(dir));

  it("no TypeScript service or package source compares the secret with === / !== / includes", () => {
    const files = roots.flatMap((dir) => sourceFiles(dir, [".ts", ".mts", ".mjs", ".js"]));
    assert.ok(files.length > 500, `the sweep saw the source tree (${files.length} files)`);
    const offenders = sweep(files, TS_PATTERNS, /\/\/.*$|^\s*\*.*$/, root);
    assert.deepEqual(
      offenders,
      [],
      "compare the internal secret with matchesInternalServiceToken / matchesLegacyInternalSecret from @aivo/security",
    );
  });

  it("no Python service source compares the secret with == / !=", () => {
    const files = roots.flatMap((dir) => sourceFiles(dir, [".py"]));
    assert.ok(files.length > 50, `the sweep saw the Python services (${files.length} files)`);
    const offenders = sweep(files, PY_PATTERNS, /#.*$/, root);
    assert.deepEqual(offenders, [], "compare the internal secret with hmac.compare_digest");
  });

  it("the sweep recognises the comparisons it exists to catch", () => {
    for (const line of [
      'if (!INTERNAL_KEY || key !== INTERNAL_KEY) {',
      'if (token && req.headers["x-service-token"] !== token) {',
      'if (serviceToken && expected && serviceToken === expected) {',
      'if (!auth?.startsWith("Bearer ") || auth.slice(7) !== expected) {',
      'if (typeof presented !== "string" || presented !== expected) {',
      "return internalServiceTokenCandidates().includes(presented);",
      "return provided === internalKey;",
      "if (token === internalToken) {",
      "serviceToken === INTERNAL_SERVICE_TOKEN",
    ]) {
      assert.ok(caught(line, TS_PATTERNS), line);
    }
    for (const line of [
      "if x_internal_auth != _INTERNAL_TOKEN:",
      "if INTERNAL_SERVICE_TOKEN and x_service_token == INTERNAL_SERVICE_TOKEN:",
      "if not provided or provided != expected:",
    ]) {
      assert.ok(caught(line, PY_PATTERNS), line);
    }
    // ...and leaves the constant-time forms and ordinary presence checks alone.
    for (const line of [
      "if (!matchesLegacyInternalSecret(presented, expected)) {",
      'if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {',
      "if (!internalToken) return reply.code(503).send({});",
      'if (typeof serviceToken !== "string") return null;',
      'typeof serviceToken === "string" &&',
      "if (expectedToken === undefined) return;",
    ]) {
      assert.ok(!caught(line, TS_PATTERNS), line);
    }
    assert.ok(!caught("or not hmac.compare_digest(x_internal_auth.encode(), _INTERNAL_TOKEN.encode())", PY_PATTERNS));
  });
});
