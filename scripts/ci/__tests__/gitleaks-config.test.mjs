// X1 (and SEC-3, red team 2026-11-04): .gitleaks.toml loads the default
// ruleset of a digest-pinned gitleaks, and every allowlist is scoped to the
// rules it was triaged for: test paths and data directories silence only
// generic-api-key, high-confidence rules (Stripe, JWT, AWS, private key, ...)
// are allowlisted file by file, and prose matches by file AND exact words.
//
// Run: node --test scripts/ci/__tests__/gitleaks-config.test.mjs
// With GITLEAKS_BIN=/path/to/gitleaks the canary scans also run the real
// binary against the committed config (gitleaks.yml does this with the
// binary copied out of the pinned image).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONFIG_PATH = join(ROOT, ".gitleaks.toml");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadToml(file) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,tomllib;print(json.dumps(tomllib.load(open(sys.argv[1],'rb'))))", file], { encoding: "utf8" });
  assert.equal(res.status, 0, `${file} is not valid TOML: ${res.stderr}`);
  return JSON.parse(res.stdout);
}
function loadYaml(rel) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${rel} is not valid YAML: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

const CONFIG = loadToml(CONFIG_PATH);
const ALLOWLISTS = CONFIG.allowlists ?? [];
const forRule = (rule) => ALLOWLISTS.filter((a) => (a.targetRules ?? []).includes(rule));
/** Would `rule` be silenced at `file` for `secret` by the committed allowlists? */
function allowed(rule, file, secret) {
  return forRule(rule).some((a) => {
    const checks = [];
    if (a.paths) checks.push(a.paths.some((p) => new RegExp(p).test(file)));
    if (a.regexes) checks.push(a.regexes.some((r) => new RegExp(r).test(secret)));
    return (a.condition ?? "OR").toUpperCase() === "AND" ? checks.every(Boolean) : checks.some(Boolean);
  });
}
const genericPathAllowed = (file) => allowed("generic-api-key", file, "\u0000no-regex-matches-this\u0000");

export const GITLEAKS_IMAGE = "zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f";

test("the default ruleset is loaded (a custom config without it has NO rules)", () => {
  assert.equal(CONFIG.extend?.useDefault, true);
  assert.equal(CONFIG.extend?.disabledRules, undefined, "no default rule is switched off");
  assert.equal(CONFIG.rules, undefined, "no rule is overridden");
});

test("no allowlist is global: each names the rules it was triaged for, and has a reason", () => {
  assert.equal(CONFIG.allowlist, undefined, "the legacy global [allowlist] table is gone");
  assert.ok(ALLOWLISTS.length > 0);
  for (const a of ALLOWLISTS) {
    assert.ok(Array.isArray(a.targetRules) && a.targetRules.length === 1, `one target rule per allowlist: ${a.description}`);
    assert.ok(String(a.description ?? "").length > 20, "every allowlist says why");
    assert.equal(a.commits, undefined, "no commit is skipped wholesale");
    assert.equal(a.stopwords, undefined);
    assert.ok(a.regexTarget === undefined || a.regexTarget === "secret", "regexes judge the secret, not the line");
  }
  const raw = readFileSync(CONFIG_PATH, "utf8");
  assert.ok(!raw.includes("(.*?)(test|spec|fixture|seed|demo)(.*?)"), "the old substring allowlist is gone");
});

test("generic-api-key: source files that merely CONTAIN test/spec/fixture/seed/demo are scanned", () => {
  for (const p of [
    "apps/web/src/lib/latest-release.ts",
    "services/identity-svc/src/routes/inspect.ts",
    "apps/web/src/components/contest/board.tsx",
    "docs/research/demographics.md",
    "packages/db/src/seed-demo.ts",
    "packages/db/src/seed.ts",
    "apps/web/src/server/db/seed.ts",
    "services/comms-svc/src/lib/attestation.ts",
    "infra/helm/aivo-service/values-production.yaml",
    "scripts/ops/vault-seed-paths.sh",
    "apps/mobile/eas.json",
    "/repo/services/billing-svc/src/stripe.ts",
  ]) {
    assert.equal(genericPathAllowed(p), false, `${p} must be scanned`);
  }
});

test("generic-api-key: real test sources and the named data directories are allowlisted", () => {
  for (const p of [
    "services/billing-svc/tests/boot-env.test.ts",
    "apps/web/src/server/__tests__/bff-rate-limit-headers.test.ts",
    "apps/web/src/components/learner/home/missionAnalytics.test.ts",
    "e2e/tests/staging/canonical-host.spec.ts",
    "ml/tests/test_runpod_qualification.py",
    "/repo/scripts/ci/__tests__/db-certification.test.mjs",
    "docs/aivo-model-program/evidence/cc-14/retrieval-log.json",
    "/repo/packages/item-bank/data/assessment-bank-v2.json",
    "pnpm-lock.yaml",
  ]) {
    assert.equal(genericPathAllowed(p), true, `${p} is a test source / named data file`);
  }
});

test("high-confidence rules are allowlisted for named files only, never for a test directory", () => {
  const highConfidence = [...new Set(ALLOWLISTS.flatMap((a) => a.targetRules))].filter((r) => r !== "generic-api-key");
  assert.deepEqual(highConfidence.sort(), ["aws-access-token", "hashicorp-tf-password", "jwt", "private-key", "stripe-access-token"]);
  for (const rule of highConfidence) {
    for (const a of forRule(rule)) {
      for (const p of a.paths ?? []) {
        assert.match(p, /^\(\^\|\/\)[A-Za-z0-9_./\\-]+\$$/, `${rule}: '${p}' names one file (no wildcard)`);
      }
    }
    // A real-looking value in a test file nobody reviewed is still a finding.
    assert.equal(allowed(rule, "/repo/services/new-svc/tests/new.test.ts", "anything"), false, `${rule} is not silenced in an unreviewed test`);
  }
  for (const rule of ["github-pat", "gcp-api-key", "slack-bot-token", "generic-api-key-but-not"]) assert.equal(forRule(rule).length, 0, `${rule} has no allowlist`);
});

test("prose entries match one file AND the exact words", () => {
  const scoped = ALLOWLISTS.filter((a) => a.condition !== undefined);
  assert.ok(scoped.length >= 6);
  for (const a of scoped) {
    assert.equal(a.condition, "AND", a.description);
    assert.equal(a.paths?.length, 1, a.description);
    assert.ok(a.regexes?.length >= 1, a.description);
    for (const r of a.regexes) assert.match(r, /^\^.*\$$/, `${a.description}: '${r}' is anchored`);
  }
  assert.equal(allowed("generic-api-key", "/repo/apps/web/src/lib/auth/session.ts", "foreign/absent"), true);
  assert.equal(allowed("generic-api-key", "/repo/apps/web/src/lib/auth/session.ts", "9f2c4e6a8b0d1f3e5a7c"), false, "the same file still reports a real value");
  assert.equal(allowed("generic-api-key", "/repo/apps/web/src/lib/auth/other.ts", "foreign/absent"), false, "the words are allowed in that file only");
});

test("value allowlist regexes do not swallow real credential shapes", () => {
  // Credential shapes are assembled at runtime so this file trips no rule.
  const j = (...parts) => parts.join("");
  for (const secret of [
    j("sk_", "live_", "4eC39HqLyjWDarjtT1zdp7dcAbCd"),
    j("sk_", "test_", "4eC39HqLyjWDarjtT1zdp7dc"),
    j("ghp", "_0123456789abcdefghijABCDEFGHIJ012345"),
    j("AKIA", "QWERTYUIOPASDFGH"),
    j("whsec", "_8f2b1c9d4e7a605b3f1d2c8a9e4b7d61"),
    "9f2c4e6a8b0d1f3e5a7c9e1b3d5f7a9c0e2b4d6f8a1c3e5b7d9f0a2c4e6b8d0f",
    "Demo123!x",
  ]) {
    assert.equal(allowed("generic-api-key", "/repo/apps/web/src/lib/x.ts", secret), false, `${secret.slice(0, 8)}... must not be allowlisted`);
  }
  for (const v of ["pk_live_Y2xlcmsuYWl2b2xlYXJuaW5nLmNvbSQ", "aivo.focus.schedule.v1", "aivo-comms-unsubscribe-v1", '"redis-password"']) {
    assert.equal(allowed("generic-api-key", "/repo/apps/web/src/lib/x.ts", v), true, v);
  }
});

test("both workflows run the same digest-pinned image with the committed config", () => {
  assert.match(GITLEAKS_IMAGE, /^zricethezav\/gitleaks:v\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
  const steps = [
    ...loadYaml(".github/workflows/gitleaks.yml").jobs.scan.steps,
    ...loadYaml(".github/workflows/security.yml").jobs.gitleaks.steps,
  ];
  const scans = steps.filter((s) => /docker run[\s\S]*detect/.test(String(s.run ?? "")));
  assert.equal(scans.length, 2);
  for (const s of scans) {
    assert.equal(s.env?.GITLEAKS_IMAGE, GITLEAKS_IMAGE);
    assert.match(s.run, /docker run --rm -v "\$PWD:\/repo" "\$\{GITLEAKS_IMAGE\}"/);
    assert.match(s.run, /detect --no-git --source \/repo --no-banner --redact -c \/repo\/\.gitleaks\.toml/);
    assert.equal(s["continue-on-error"], undefined);
  }
  const canary = steps.find((s) => /gitleaks-config\.test\.mjs/.test(String(s.run ?? "")));
  assert.ok(canary, "gitleaks.yml runs this suite with the pinned binary");
  assert.equal(canary.env?.GITLEAKS_IMAGE, GITLEAKS_IMAGE);
  assert.match(canary.run, /GITLEAKS_BIN=/);
  for (const rel of [".github/workflows/gitleaks.yml", ".github/workflows/security.yml"]) {
    assert.ok(!readFileSync(join(ROOT, rel), "utf8").includes("gitleaks:latest"), `${rel} has no unpinned image`);
  }
});

const BIN = process.env.GITLEAKS_BIN;
test("canary: the committed config finds what it must and stays quiet on the reviewed fixtures", { skip: !BIN && "GITLEAKS_BIN not set" }, () => {
  const version = spawnSync(BIN, ["version"], { encoding: "utf8" });
  assert.equal(version.stdout.trim(), GITLEAKS_IMAGE.match(/:(v[\d.]+)@/)[1], "the binary is the pinned version");
  const dir = mkdtempSync(join(tmpdir(), "gitleaks-canary-"));
  try {
    // Assembled at runtime so this file never carries a token itself.
    const ghToken = ["ghp", "_", "R4nd0mCanaryT0ken", "x".repeat(19)].join("");
    const stripeKey = ["sk", "_live_", "51Hc", "Q7pLmN2vX9", "kT4rW8yZ3b", "J6dF1gS5hA0", "uE"].join("");
    const genericValue = ["9f2c4e6a8b0d", "1f3e5a7c9e1b"].join("");
    const put = (rel, body) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), body);
    };
    put("apps/web/src/lib/latest-release.ts", `export const t = "${ghToken}";\n`);
    put("services/x/tests/fixture.test.ts", `export const t = "${ghToken}";\nexport const api_key = "${genericValue}";\n`);
    put("services/billing-svc/tests/new-shape.test.ts", `process.env.STRIPE_SECRET_KEY = "${stripeKey}";\n`);
    put("services/billing-svc/tests/boot-env.test.ts", `process.env.STRIPE_SECRET_KEY = "${stripeKey}";\n`);
    put("apps/web/src/lib/auth/session.ts", `// Expired token, foreign/absent binding\nconst api_key = "${genericValue}";\n`);
    const r = spawnSync(BIN, ["detect", "--no-git", "--source", dir, "--no-banner", "--redact", "-c", CONFIG_PATH, "-f", "json", "-r", join(dir, "report.json")], { encoding: "utf8" });
    assert.equal(r.status, 1, r.stderr);
    const found = JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).map((f) => `${f.RuleID} ${f.File.slice(dir.length + 1)}:${f.StartLine}`);
    const has = (s) => found.some((f) => f.startsWith(s));
    assert.ok(found.some((f) => /^github-pat apps\/web\/src\/lib\/latest-release\.ts:1$/.test(f)), found.join("\n"));
    assert.ok(has("github-pat services/x/tests/fixture.test.ts:1"), "a GitHub token is a finding even in a test file");
    assert.ok(!has("generic-api-key services/x/tests/fixture.test.ts"), "a generic match in a test file stays allowlisted");
    assert.ok(has("stripe-access-token services/billing-svc/tests/new-shape.test.ts:1"), "a Stripe key in an unreviewed test file is a finding");
    assert.ok(!has("stripe-access-token services/billing-svc/tests/boot-env.test.ts"), "the reviewed fixture file stays allowlisted");
    assert.ok(has("generic-api-key apps/web/src/lib/auth/session.ts:2"), "a real value in a prose-allowlisted file is still found");
    assert.ok(!has("generic-api-key apps/web/src/lib/auth/session.ts:1"), "the reviewed prose stays allowlisted");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
