// =============================================================================
// public-scope-claims.test.mjs — P11 public-copy rules, run through the REAL
// public-claims gate (scripts/check-public-claims.mjs --root <disposable copy>).
// -----------------------------------------------------------------------------
// Planted overclaims — "all curricula", autism-test equivalence, savings,
// provider/model internals, a Free price or card requirement, an unregistered
// coverage phrase — must each FAIL the gate; the same tree without the probe
// passes; the real repository passes; the homeschool FAQ wording this change
// constrained ("alongside WHATEVER curriculum you lead") is pinned as a
// universal claim. The P11 review's missed overclaims (a savings figure with
// words between, a Free CTA that needs a card, "alternative to" / "tells you
// whether" diagnostic equivalence, every-subject and 12th-grade coverage, a
// Free contradiction beside an unrelated denial, a neurodivergent phrase
// "explained" by a K-12 pattern on the same line, a store-listing phrase
// explained by a web-only claim) and an advertised claim resting on
// unqualified slices without an owner exception each FAIL too.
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
    ...new Set(m.advertisedClaims.map((c) => c.exception?.decisionRecord).filter(Boolean)),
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

const MATRIX_CLAIMS_ADVERTISED = () => JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8")).advertisedClaims.filter((c) => c.state === "advertised").map((c) => c.id).sort();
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
    assert.equal(report.summary.total, 0, JSON.stringify(report.findings));
    // The recorded owner exceptions are listed — each a claim resting on unqualified slices.
    assert.ok(report.launchScopeExceptions.length >= 6);
    for (const e of report.launchScopeExceptions) assert.ok(e.unqualifiedSlices.length > 0 && e.expires === "2026-10-23", JSON.stringify(e));
  });

  const probes = [
    ["universal curriculum coverage", "Aivo works with all curricula, aligned to every state standard.", /universal coverage claim/],
    ["autism-test equivalence", "Our assessment replaces an autism evaluation for your child.", /diagnostic\/autism-test equivalence/],
    ["screening claim", "Aivo screens your child for ADHD in ten minutes.", /diagnostic\/autism-test equivalence/],
    ["savings claim", "Save hundreds a month — cheaper than a private tutor.", /unsupported savings claim/],
    ["provider internals", "Lessons are powered by Claude and a LoRA fine-tuned on Qwen.", /provider\/model internals/],
    ["Free price drift", "AIVO Free is $4.99 per month.", /Free claim does not match the product/],
    ["Free card drift", "AIVO Free requires a credit card.", /Free claim contradicts the product's card requirement/],
    // Missed by the first rule set (P11 review):
    ["a savings figure with words in between", "Families save an average of $1,200 a year.", /unsupported savings claim/],
    ["a savings amount after other words", "Parents save more than $3,000 on tutoring every year.", /unsupported savings claim \(quantified savings claim \(amount\)\)/],
    ["a Free call to action that needs a card", "Get started free — credit card required", /Free claim contradicts the product's card requirement/],
    ["'alternative to' diagnostic equivalence", "Aivo is a proven alternative to an autism evaluation.", /diagnostic\/autism-test equivalence/],
    ["'tells you whether' diagnostic equivalence", "Aivo can tell you whether your child is autistic.", /diagnostic\/autism-test equivalence/],
    ["universal subject coverage", "Aivo covers every subject from pre-K to 12th grade.", /universal subject coverage/],
    ["whatever-their-needs coverage", "Supports all learners, whatever their needs.", /whatever their needs/],
    ["a Free card requirement beside an unrelated denial", "AIVO Free requires a credit card, and it is not a trial.", /card requirement/],
    ["a Free price beside 'never expires'", "The Free plan is $9.99 per month and never expires.", /Free claim does not match the product/],
    ["a time-limited Free beside a later \"don't\"", "Aivo Free for 30 days — don't miss it.", /time-limited/],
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
    assert.equal(runGate(fixtureRoot({ plant })).code, 0, "registered in the committed matrix (under its owner exception)");
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id !== "audience-k12");
    const { code, report } = runGate(fixtureRoot({ plant, matrix: m }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.severity === "P1" && /coverage claim "K-12".*not registered/.test(f.message)), JSON.stringify(report.findings));
    const withdrawn = structuredClone(JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8")));
    withdrawn.advertisedClaims.find((c) => c.id === "audience-k12").state = "withdrawn";
    assert.equal(runGate(fixtureRoot({ plant, matrix: withdrawn })).code, 1, "a withdrawn claim no longer explains the phrase");
    // A 12th-grade phrase is a grade claim too.
    const grade = runGate(fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Built for learners through 12th grade.</p>;\n" } }));
    assert.equal(grade.code, 1);
    assert.ok(grade.report.findings.some((f) => f.severity === "P1" && /"12th grade"/.test(f.message)));
  });

  test("a coverage phrase is explained only by a claim of ITS dimension matching THAT phrase (neurodiverse beside a registered K-12)", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const plant = { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Built for neurodiverse K-12 learners.</p>;\n" };
    assert.equal(runGate(fixtureRoot({ plant })).code, 0, "both phrases are registered in the committed matrix");
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id !== "audience-neurodivergent");
    const { code, report } = runGate(fixtureRoot({ plant, matrix: m }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.severity === "P1" && /coverage claim "neurodiverse".*learningProfile dimension/.test(f.message)), JSON.stringify(report.findings));
    // A claim registered for another dimension explains nothing either.
    const wrongDim = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    wrongDim.advertisedClaims.find((c) => c.id === "audience-neurodivergent").dimensions = ["subject"];
    assert.equal(runGate(fixtureRoot({ plant, matrix: wrongDim })).code, 1);
  });

  test("the mobile store listing is its own surface: a web-only claim does not explain a store-listing phrase", () => {
    const listing = "## App Information\n\n**Subtitle (30 max):** Adaptive tutoring for K-12\n";
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/mobile/store/appstore/LISTING.md": listing } }));
    assert.equal(code, 1, "audience-k12 is registered for the web only");
    assert.ok(report.findings.some((f) => f.file === "apps/mobile/store/appstore/LISTING.md" && /mobile-store surface/.test(f.message)), JSON.stringify(report.findings));
    // The committed store listing no longer carries it.
    assert.doesNotMatch(readFileSync(join(ROOT, "apps/mobile/store/appstore/LISTING.md"), "utf8"), /K\s?[-–—]\s?12/i);
  });

  test("an advertised claim resting on unqualified slices FAILS without an owner exception, and FAILS again once the exception expires", () => {
    const base = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const noException = structuredClone(base);
    delete noException.advertisedClaims.find((c) => c.id === "subject-count-16").exception;
    let r = runGate(fixtureRoot({ matrix: noException }));
    assert.equal(r.code, 1);
    assert.ok(r.report.findings.some((f) => f.severity === "P1" && /advertised claim subject-count-16 asserts slices that are not qualified .* carries no owner exception/.test(f.message)), JSON.stringify(r.report.findings));
    const expired = structuredClone(base);
    Object.assign(expired.advertisedClaims.find((c) => c.id === "subject-count-16").exception, { recordedAt: "2020-01-01", expires: "2020-01-31" });
    r = runGate(fixtureRoot({ matrix: expired }));
    assert.equal(r.code, 1);
    assert.ok(r.report.findings.some((f) => f.severity === "P1" && /subject-count-16 .* owner exception expired 2020-01-31/.test(f.message)), JSON.stringify(r.report.findings));
    const tooLong = structuredClone(base);
    Object.assign(tooLong.advertisedClaims.find((c) => c.id === "subject-count-16").exception, { recordedAt: "2026-09-23", expires: "2027-09-23" });
    r = runGate(fixtureRoot({ matrix: tooLong }));
    assert.equal(r.code, 1);
    assert.ok(r.report.findings.some((f) => /exception: an exception runs at most 31 days/.test(f.message)));
    // The committed exceptions are listed while they run, never silently passed; the gate's own clock decides expiry.
    const root = fixtureRoot();
    const at = (now, json = true) => spawnSync(process.execPath, [GATE, "--root", root, ...(json ? ["--json"] : []), "--now", now], { encoding: "utf8" });
    const during = at("2026-10-01T00:00:00Z");
    assert.equal(during.status, 0, during.stdout.slice(0, 2000));
    assert.deepEqual(JSON.parse(during.stdout).launchScopeExceptions.map((e) => e.claim).sort(), MATRIX_CLAIMS_ADVERTISED());
    assert.match(at("2026-10-01T00:00:00Z", false).stdout, /\[exception\] advertised claim audience-k12 rests on unqualified slices .* EXPIRES 2026-10-23/);
    const after = at("2026-10-24T00:00:00Z");
    assert.equal(after.status, 1, "after 2026-10-23 the committed exceptions no longer hold");
    assert.ok(JSON.parse(after.stdout).findings.some((f) => f.severity === "P1" && /owner exception expired 2026-10-23/.test(f.message)));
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
