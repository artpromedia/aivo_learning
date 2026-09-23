// =============================================================================
// public-scope-claims.test.mjs — P11 public-copy rules, run through the REAL
// public-claims gate (scripts/check-public-claims.mjs --root <disposable copy>).
// -----------------------------------------------------------------------------
// Planted overclaims — "all curricula", autism-test equivalence, savings,
// provider/model internals, a Free price or card requirement, an unregistered
// coverage phrase — must each FAIL the gate; the same tree without the probe
// passes; the real repository passes; the homeschool FAQ wording this change
// constrained ("alongside WHATEVER curriculum you lead") is pinned as a
// universal claim.
//
// Run: node --test scripts/release/__tests__/public-scope-claims.test.mjs
// =============================================================================

import { describe, test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { freePlanFacts, runSelfTest, scanPublicLine } from "../public-scope-claims.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const GATE = join(ROOT, "scripts", "check-public-claims.mjs");
const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A disposable checkout with just what the gate reads, plus optional planted files. */
function fixtureRoot({ plant = {}, matrix = null, plans = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "p11-claims-"));
  dirs.push(dir);
  const copy = (rel) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    cpSync(join(ROOT, rel), join(dir, rel));
  };
  const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
  for (const rel of [
    "packages/public-claims-registry/src/records.json",
    "docs/release/production-certificate-requirements.json",
    "ml/evals/coverage/supported-matrix.json",
    "packages/billing-entitlements/src/plans.ts",
    ...Object.values(m.rights).flatMap((r) => r.evidence ?? []),
    ...m.dimensions.curriculum.map((c) => c.catalogue).filter(Boolean),
  ]) copy(rel);
  mkdirSync(join(dir, "docs/release"), { recursive: true });
  writeFileSync(join(dir, "docs/release/launch-coverage-matrix.json"), JSON.stringify(matrix ?? m, null, 2));
  if (plans !== null) writeFileSync(join(dir, "packages/billing-entitlements/src/plans.ts"), plans);
  for (const [rel, text] of Object.entries(plant)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

function runGate(root) {
  const r = spawnSync(process.execPath, [GATE, "--root", root, "--json"], { encoding: "utf8" });
  let report = null;
  try {
    report = JSON.parse(r.stdout);
  } catch {
    report = null;
  }
  return { code: r.status, report, stderr: r.stderr };
}

const messages = (marketing) => `${JSON.stringify({ marketing }, null, 2)}\n`;
const has = (report, re) => report.findings.some((f) => re.test(f.message));

describe("the launch-scope rules still bite", () => {
  test("self-test: every inline sample is classified as intended", () => {
    assert.deepEqual(runSelfTest(), []);
  });

  test("the plan catalog's Free facts are read from the product ($0, no card)", () => {
    assert.deepEqual(freePlanFacts(readFileSync(join(ROOT, "packages/billing-entitlements/src/plans.ts"), "utf8")), { amountCents: 0, requiresPaymentMethod: false });
  });

  test("the constrained homeschool FAQ: 'whatever curriculum you lead' is a universal claim, 'the curriculum you lead' is not", () => {
    const before = "No. Aivo provides adaptive practice and progress evidence alongside whatever curriculum you lead. You decide what is taught; Aivo helps it stick.";
    const afterCopy = "No. Aivo provides adaptive practice and progress evidence alongside the curriculum you lead. You decide what is taught; Aivo helps it stick.";
    assert.ok(scanPublicLine(before).some((f) => f.rule === "universal-coverage"));
    assert.deepEqual(scanPublicLine(afterCopy).filter((f) => f.severity === "P0"), []);
    const en = JSON.parse(readFileSync(join(ROOT, "apps/web/messages/en.json"), "utf8"));
    const faq = en.marketing.gtm.homeschool.faq.items.map((i) => i.a).find((a) => /curriculum you lead/.test(a));
    assert.equal(faq, afterCopy);
  });
});

describe("the real public-claims gate refuses planted overclaims", () => {
  test("baseline: the fixture tree with no probe passes", () => {
    const { code, report } = runGate(fixtureRoot());
    assert.equal(code, 0, JSON.stringify(report?.findings?.slice(0, 5)));
    assert.equal(report.summary.total, 0);
  });

  const probes = [
    ["universal curriculum coverage", "Aivo works with all curricula, aligned to every state standard.", /universal coverage claim/],
    ["autism-test equivalence", "Our assessment replaces an autism evaluation for your child.", /diagnostic\/autism-test equivalence/],
    ["screening claim", "Aivo screens your child for ADHD in ten minutes.", /diagnostic\/autism-test equivalence/],
    ["savings claim", "Save hundreds a month — cheaper than a private tutor.", /unsupported savings claim/],
    ["provider internals", "Lessons are powered by Claude and a LoRA fine-tuned on Qwen.", /provider\/model internals/],
    ["Free price drift", "AIVO Free is $4.99 per month.", /Free claim does not match the product/],
    ["Free card drift", "AIVO Free requires a credit card.", /Free claim contradicts the product's card requirement/],
  ];
  for (const [name, text, re] of probes) {
    test(`${name} in a marketing component FAILS the gate`, () => {
      const root = fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": `export const P = () => <p>${text}</p>;\n` } });
      const { code, report } = runGate(root);
      assert.equal(code, 1);
      assert.ok(has(report, re), `${name}: ${JSON.stringify(report.findings.map((f) => f.message))}`);
    });
  }

  test("the same overclaim in a marketing message catalogue FAILS, in a non-public namespace it is out of scope", () => {
    const pub = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": messages({ probe: { a: "Aivo covers every curriculum and any grade." } }) } }));
    assert.equal(pub.code, 1);
    assert.ok(has(pub.report, /universal coverage claim/));
    const inProduct = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": `${JSON.stringify({ parent: { probe: "Aivo covers every curriculum and any grade." } }, null, 2)}\n` } }));
    assert.equal(inProduct.code, 0, JSON.stringify(inProduct.report.findings));
  });

  test("a universal claim in another public locale FAILS (pt 'qualquer currículo')", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/messages/pt.json": messages({ probe: { a: "O Aivo funciona com qualquer currículo." } }) } }));
    assert.equal(code, 1);
    assert.ok(has(report, /universal curriculum coverage \(pt\)/));
  });

  test("provider names in the legal subprocessor register are the required disclosure, not a violation", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/src/content/legal/subprocessors.md": "| Anthropic, PBC | AI lesson generation and tutor dialogue |\n" } }));
    assert.equal(code, 0, JSON.stringify(report.findings));
  });

  test("advertised coverage must match the matrix: a K-12 phrase with no registered claim is P1", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const plant = { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Adaptive tutoring for K-12.</p>;\n" };
    assert.equal(runGate(fixtureRoot({ plant })).code, 0, "registered in the committed matrix");
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id !== "audience-k12");
    const { code, report } = runGate(fixtureRoot({ plant, matrix: m }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.severity === "P1" && /coverage claim "K-12".*not registered/.test(f.message)), JSON.stringify(report.findings));
    const withdrawn = structuredClone(JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8")));
    withdrawn.advertisedClaims.find((c) => c.id === "audience-k12").state = "withdrawn";
    assert.equal(runGate(fixtureRoot({ plant, matrix: withdrawn })).code, 1, "a withdrawn claim no longer explains the phrase");
  });

  test("an invalid matrix (a slice declaring itself qualified) FAILS the gate", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    m.slices[0].status = "qualified";
    const { code, report } = runGate(fixtureRoot({ matrix: m }));
    assert.equal(code, 1);
    assert.ok(has(report, /launch coverage matrix: slice .* "status" may not be declared/));
  });

  test("if the product's Free plan ever cost money, '$0 forever' copy would FAIL", () => {
    const plans = readFileSync(join(ROOT, "packages/billing-entitlements/src/plans.ts"), "utf8").replace(/(free:\s*\{[\s\S]*?amountCents:\s*)0/, "$1499");
    const { code, report } = runGate(fixtureRoot({ plans, plant: { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>AIVO Free is $0 forever.</p>;\n" } }));
    assert.equal(code, 1);
    assert.ok(has(report, /Free claim does not match the product \(plan catalog amountCents=499\)/));
  });
});

describe("the real repository", () => {
  test("passes the public-claims gate with the launch-scope rules", () => {
    const r = spawnSync(process.execPath, [GATE, "--json"], { encoding: "utf8", cwd: ROOT });
    const report = JSON.parse(r.stdout);
    assert.equal(r.status, 0, JSON.stringify(report.findings.slice(0, 10), null, 2));
  });
});
