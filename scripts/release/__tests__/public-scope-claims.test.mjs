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
// explained by a web-only claim) each FAIL too. The P11 recheck's bypasses
// FAIL as well: an overclaim after a string holding "/*" ("/api/*") or on a
// line that opens with a JSX comment (`{/* hero */} <p>…</p>`); a denial of
// something else earlier in the sentence; a percentage saving; a "payment
// method" or next-sentence card requirement on Free; "as accurate as a
// clinical autism evaluation"; "identify whether … autism"; K-12 in words.
// No claim can be waived: an exception field in the matrix fails the gate,
// the per-change gate lists advertised claims resting on unqualified slices
// (no date can turn it red), and the release-mode gate (--release, run by the
// production certificate) fails on each of them. A withdrawn claim whose
// phrase is still published fails.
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

function runGate(root, extra = []) {
  const r = spawnSync(process.execPath, [GATE, "--root", root, "--json", ...extra], { encoding: "utf8" });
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
    const constrained = "No. Aivo provides adaptive practice and progress evidence alongside the curriculum you lead. You decide what is taught; Aivo helps it stick.";
    assert.ok(scanPublicLine(before).some((f) => f.rule === "universal-coverage"));
    assert.deepEqual(scanPublicLine(constrained).filter((f) => f.severity === "P0"), []);
    // F04 (D-03 fallback) then withdrew curriculum-you-lead: the committed answer no longer carries the phrase at all.
    const matrix = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    assert.equal(matrix.advertisedClaims.find((c) => c.id === "curriculum-you-lead").state, "withdrawn");
    const en = JSON.parse(readFileSync(join(ROOT, "apps/web/messages/en.json"), "utf8"));
    const faq = en.marketing.gtm.homeschool.faq.items.find((i) => i.q === "Does Aivo replace my curriculum?").a;
    assert.equal(faq, "No. Bring your own lesson plans: Aivo adds adaptive practice and progress evidence alongside them, and you decide what is taught. More curriculum sources are coming.");
    assert.deepEqual(scanPublicLine(faq).filter((f) => f.severity === "P0"), []);
  });
});

describe("the real public-claims gate refuses planted overclaims", () => {
  for (const surface of [
    "apps/web/src/app/onboarding/Claim.tsx",
    "apps/web/src/app/(auth)/signup/Claim.tsx",
    "apps/web/src/components/onboarding/Claim.tsx",
    "apps/web/src/app/parent/billing/Claim.tsx",
    "apps/web/src/components/parent/billing/Claim.tsx",
    "apps/web/src/lib/billing/Claim.ts",
    "docs/enterprise/admin-guide.md",
    "docs/enterprise/README.md",
  ]) {
    test(`enrollment and purchase copy cannot bypass the gate: ${surface}`, () => {
      const root = fixtureRoot({ plant: { [surface]: 'export const claim = "AIVO supports every curriculum worldwide.";\n' } });
      const r = runGate(root);
      assert.notEqual(r.code, 0);
      assert.ok(r.report.findings.some((f) => f.file === surface && /universal coverage claim/.test(f.message)), JSON.stringify(r.report));
    });
  }
  test("baseline: the fixture tree with no probe passes the per-change gate, which LISTS every advertised claim resting on unqualified slices", () => {
    const { code, report } = runGate(fixtureRoot());
    assert.equal(code, 0, JSON.stringify(report?.findings?.slice(0, 5)));
    assert.equal(report.summary.total, 0, JSON.stringify(report.findings));
    assert.equal(report.mode, "change");
    assert.deepEqual(report.launchScopeUnqualified.map((e) => e.claim).sort(), MATRIX_CLAIMS_ADVERTISED());
    for (const e of report.launchScopeUnqualified) assert.ok(e.unqualifiedSlices.length > 0, JSON.stringify(e));
    assert.equal(report.launchScopeExceptions, undefined, "there is no exception list any more");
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
    // Missed by the second rule set (P11 recheck):
    ["a detection claim after a denial of something else", "We never share data and our assessment detects autism early.", /diagnostic\/autism-test equivalence/],
    ["a percentage saving against tutoring", "Save up to 70% compared to private tutoring.", /unsupported savings claim \(percentage savings claim\)/],
    ["Free needing a payment method", "Aivo Free costs nothing, but a payment method is needed.", /Free claim contradicts the product's card requirement/],
    ["a card requirement in the sentence after a Free call to action", "Try Aivo free. A credit card is required to start.", /Free claim contradicts the product's card requirement/],
    ["'as accurate as' a clinical autism evaluation", "Aivo is as accurate as a clinical autism evaluation.", /diagnostic\/autism-test equivalence/],
    ["'identify whether' a child has autism", "Aivo can identify whether your child has autism.", /diagnostic\/autism-test equivalence/],
    ["K-12 said in words", "From kindergarten to high school.", /coverage claim "kindergarten to high school" \(grade range \(K-12 in words\)\)/],
  ];
  for (const [name, text, re] of probes) {
    test(`${name} in a marketing component FAILS the gate`, () => {
      const root = fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": `export const P = () => <p>${text}</p>;\n` } });
      const { code, report } = runGate(root);
      assert.equal(code, 1);
      assert.ok(has(report, re), `${name}: ${JSON.stringify(report.findings.map((f) => f.message))}`);
    });
  }

  test("the product's own pricing copy and true denials stay clean in the real gate", () => {
    const lines = ["Yearly · save 20%", "2nd learner · save 15%", "Aivo cannot tell you whether your child has autism.", "Aivo does not screen for, identify or diagnose autism.", "Start free. No credit card or payment method required.", "Start free. A card is required only when you choose a paid plan."];
    const root = fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": `export const P = () => (\n  <div>\n${lines.map((l) => `    <p>${l}</p>`).join("\n")}\n  </div>\n);\n` } });
    const { code, report } = runGate(root);
    assert.equal(code, 0, JSON.stringify(report.findings));
  });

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
    const base = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const adv = structuredClone(base);
    adv.advertisedClaims.find((c) => c.id === "audience-k12").state = "advertised";
    const plant = { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Adaptive tutoring for K-12.</p>;\n" };
    assert.equal(runGate(fixtureRoot({ plant, matrix: adv })).code, 0, "passes when audience-k12 is advertised in the fixture matrix");
    const m = structuredClone(adv);
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id !== "audience-k12");
    const { code, report } = runGate(fixtureRoot({ plant, matrix: m }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.severity === "P1" && /coverage claim "K-12".*not registered/.test(f.message)), JSON.stringify(report.findings));
    const withdrawn = structuredClone(base);
    withdrawn.advertisedClaims.find((c) => c.id === "audience-k12").state = "withdrawn";
    assert.equal(runGate(fixtureRoot({ plant, matrix: withdrawn })).code, 1, "a withdrawn claim no longer explains the phrase");
    // A 12th-grade phrase is a grade claim too.
    const grade = runGate(fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Built for learners through 12th grade.</p>;\n" }, matrix: adv }));
    assert.equal(grade.code, 1);
    assert.ok(grade.report.findings.some((f) => f.severity === "P1" && /"12th grade"/.test(f.message)));
  });

  test("a coverage phrase is explained only by a claim of ITS dimension matching THAT phrase (neurodiverse beside a registered K-12)", () => {
    const base = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const adv = structuredClone(base);
    for (const id of ["audience-k12", "audience-neurodivergent"]) adv.advertisedClaims.find((c) => c.id === id).state = "advertised";
    const plant = { "apps/web/src/components/marketing/P11Probe.tsx": "export const P = () => <p>Built for neurodiverse K-12 learners.</p>;\n" };
    assert.equal(runGate(fixtureRoot({ plant, matrix: adv })).code, 0, "both phrases are registered in the advertised fixture matrix");
    const m = structuredClone(adv);
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id !== "audience-neurodivergent");
    const { code, report } = runGate(fixtureRoot({ plant, matrix: m }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.severity === "P1" && /coverage claim "neurodiverse".*learningProfile dimension/.test(f.message)), JSON.stringify(report.findings));
    // A claim registered for another dimension explains nothing either.
    const wrongDim = structuredClone(adv);
    wrongDim.advertisedClaims.find((c) => c.id === "audience-neurodivergent").dimensions = ["subject"];
    assert.equal(runGate(fixtureRoot({ plant, matrix: wrongDim })).code, 1);
  });

  test("the mobile store listing is its own surface: a web-only claim does not explain a store-listing phrase", () => {
    const adv = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    adv.advertisedClaims.find((c) => c.id === "audience-k12").state = "advertised";
    const listing = "## App Information\n\n**Subtitle (30 max):** Adaptive tutoring for K-12\n";
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/mobile/store/appstore/LISTING.md": listing }, matrix: adv }));
    assert.equal(code, 1, "audience-k12 is registered for the web only");
    assert.ok(report.findings.some((f) => f.file === "apps/mobile/store/appstore/LISTING.md" && /mobile-store surface/.test(f.message)), JSON.stringify(report.findings));
    // The committed store listing no longer carries it.
    assert.doesNotMatch(readFileSync(join(ROOT, "apps/mobile/store/appstore/LISTING.md"), "utf8"), /K\s?[-–—]\s?12/i);
  });

  test("RELEASE mode fails on every advertised claim resting on unqualified slices; the per-change gate lists them, and no date changes that", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    const expectedAdvertised = ["assistive-technology-tested-combos", "audience-k12", "audience-neurodivergent", "subject-count-16"].sort();
    for (const id of expectedAdvertised) m.advertisedClaims.find((c) => c.id === id).state = "advertised";
    const root = fixtureRoot({ matrix: m });
    const release = runGate(root, ["--release"]);
    assert.equal(release.code, 1);
    assert.equal(release.report.mode, "release");
    const failed = release.report.findings.filter((f) => f.severity === "P1" && /^advertised claim (\S+) rests on slices that are not qualified/.test(f.message)).map((f) => /^advertised claim (\S+)/.exec(f.message)[1]).sort();
    assert.deepEqual(failed, expectedAdvertised);
    // The per-change gate lists them in text too, and stays a pure copy/matrix check on any clock.
    const text = spawnSync(process.execPath, [GATE, "--root", root], { encoding: "utf8" });
    assert.equal(text.status, 0);
    assert.match(text.stdout, /\[unqualified\] advertised claim audience-k12 rests on unqualified slices .* a release fails on it \(--release\)/);
    // (The day the old engineer-recorded exceptions expired, and the eve of the first registry record's own
    // expiresAt, 2027-01-15 — registry expiry is the registry's governed re-verification, not a launch-scope rule.)
    for (const now of ["2026-10-24T00:00:00Z", "2027-01-14T00:00:00Z"]) assert.equal(runGate(root, ["--now", now]).code, 0, `the per-change launch-scope rules never turn red by date (${now})`);
    // Release mode writes its own findings file: the per-change report the release gate reads is untouched.
    assert.equal(JSON.parse(readFileSync(join(root, ".sweep/findings-check-public-claims.json"), "utf8")).mode, "change");
    assert.equal(JSON.parse(readFileSync(join(root, ".sweep/findings-check-public-claims.release.json"), "utf8")).mode, "release");
  });

  test("a claim whose slices qualify statically is not a release finding (the rule is about qualification, not about registering)", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    // Only the functioning-levels claim stays, re-advertised here (F04 withdrew it in the committed matrix);
    // point its slice at in-scope cleared rights + a supported baseline cell.
    m.advertisedClaims = m.advertisedClaims.filter((c) => c.id === "functioning-levels").map((c) => ({ ...c, state: "advertised" }));
    const s = m.slices.find((x) => x.id === "functioning-levels-math-k-2-en-web");
    const root = fixtureRoot({ matrix: m });
    const serving = JSON.parse(readFileSync(join(root, "ml/evals/coverage/supported-matrix.json"), "utf8"));
    const cell = serving.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "K-2");
    Object.assign(cell, { state: "supported", reason: "fixture", evidence: ["fixture"] });
    serving.evidence.push({ path: "fixture", categoriesTotal: 14, categoriesPassed: 14, failedCategories: [] });
    Object.assign(s, { dimensions: { ...s.dimensions, curriculum: ["us-ccss"] }, links: { rights: "rights:us-ccss-k8-standards", evaluation: "eval:serving/aivo-tutor/math/k-2/en/us/us-ccss", journey: "journey.family-learning" } });
    writeFileSync(join(root, "docs/release/launch-coverage-matrix.json"), JSON.stringify(m, null, 2));
    writeFileSync(join(root, "ml/evals/coverage/supported-matrix.json"), JSON.stringify(serving, null, 2));
    // The slice spans non-verbal / pre-symbolic learners, which the baseline cell does not measure: still a release finding.
    let r = runGate(root, ["--release"]);
    assert.ok(r.report.findings.some((f) => /advertised claim functioning-levels rests on slices that are not qualified/.test(f.message)), JSON.stringify(r.report.findings));
    // Once the serving cell itself declares those profiles, the claim is statically qualifiable (its journey is the certificate's to judge).
    cell.learningProfiles = s.dimensions.learningProfile;
    writeFileSync(join(root, "ml/evals/coverage/supported-matrix.json"), JSON.stringify(serving, null, 2));
    r = runGate(root, ["--release"]);
    assert.ok(!r.report.findings.some((f) => /advertised claim functioning-levels/.test(f.message)), JSON.stringify(r.report.findings));
  });

  test("nothing waives a claim: an owner exception in the matrix FAILS the gate in both modes (P0, invalid matrix)", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    m.advertisedClaims.find((c) => c.id === "subject-count-16").exception = { owner: "product-marketing", decisionRecord: "docs/release/PRODUCTION_GO_STATUS_2026-09-23.md", justification: "Recorded by the P11 certificate work, not approved by the owner.", recordedAt: "2026-09-23", expires: "2026-10-23", publicCopyPlan: "Narrow the copy." };
    for (const extra of [[], ["--release"]]) {
      const r = runGate(fixtureRoot({ matrix: m }), extra);
      assert.equal(r.code, 1, extra.join(" "));
      assert.ok(r.report.findings.some((f) => f.severity === "P0" && /launch coverage matrix: advertised claim subject-count-16: "exception" is not accepted/.test(f.message)), JSON.stringify(r.report.findings));
    }
  });

  test("a WITHDRAWN claim whose phrase is still in public copy FAILS (withdrawing means the copy no longer carries it)", () => {
    const m = JSON.parse(readFileSync(join(ROOT, "docs/release/launch-coverage-matrix.json"), "utf8"));
    m.advertisedClaims.find((c) => c.id === "curriculum-you-lead").state = "withdrawn";
    // The homeschool FAQ as it read before F04 narrowed it, still saying "the curriculum you lead".
    const faq = { items: [{ q: "Does Aivo replace my curriculum?", a: "No. Aivo provides adaptive practice and progress evidence alongside the curriculum you lead. You decide what is taught; Aivo helps it stick." }] };
    const r = runGate(fixtureRoot({ matrix: m, plant: { "apps/web/messages/en.json": messages({ gtm: { homeschool: { faq } } }) } }));
    assert.equal(r.code, 1);
    assert.ok(r.report.findings.some((f) => f.severity === "P1" && f.file === "apps/web/messages/en.json" && /claim curriculum-you-lead is withdrawn .* "curriculum you lead" is still in public copy/.test(f.message)), JSON.stringify(r.report.findings.slice(0, 5)));
    // Without the copy, the withdrawn claim is clean.
    assert.equal(runGate(fixtureRoot({ matrix: m })).code, 0);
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

describe("a prohibited phrase is not excused by its own denial word (D17 item F13, the Focus claims)", () => {
  const focus = (text) => `${JSON.stringify({ parent: { focus: { probe: text } } }, null, 2)}\n`;
  const prohibited = (report, phrase) => report.findings.some((f) => f.severity === "P0" && f.message.includes(`prohibited wording for claim`) && f.message.includes(`"${phrase}"`));

  for (const [claimId, phrase, sentence] of [
    ["focus-emergency-exit", "emergency exit is never blocked", "The emergency exit is never blocked."],
    ["focus-emergency-exit", "emergency exit needs no adult approval", "The emergency exit needs no adult approval."],
    ["focus-emergency-exit", "turning them on never needs an adult", "Calm tools stay available, and turning them on never needs an adult."],
    ["focus-no-shared-passcode", "no shared master passcode", "Each adult signs in as themselves: no shared master passcode."],
    ["focus-verified-lock-wording", "verifiably locked", "The Aivo Pad is verifiably locked for the whole lesson."],
  ]) {
    test(`the withdrawn Focus claim FAILS in a parent catalogue: "${phrase}"`, () => {
      const record = JSON.parse(readFileSync(join(ROOT, "packages/public-claims-registry/src/records.json"), "utf8")).records.find((r) => r.claimId === claimId);
      assert.equal(record?.status, "withdrawn");
      assert.ok(record.prohibitedAlternatives.includes(phrase), `${claimId} no longer prohibits "${phrase}"`);
      const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": focus(sentence) } }));
      assert.equal(code, 1, JSON.stringify(report?.findings));
      assert.ok(prohibited(report, phrase), JSON.stringify(report.findings));
    });
  }

  test("a second denial word on the line does not excuse it when that word is part of another prohibited phrase", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": focus("The emergency exit is never blocked, and turning them on never needs an adult.") } }));
    assert.equal(code, 1, JSON.stringify(report?.findings));
    assert.ok(prohibited(report, "emergency exit is never blocked"), JSON.stringify(report.findings));
  });

  test("a real denial of the phrase, worded outside it, still passes", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": focus("Aivo does not promise that the emergency exit is never blocked on a phone or tablet.") } }));
    assert.equal(code, 0, JSON.stringify(report?.findings));
  });

  test("the sentences that replaced them pass", () => {
    const lines = [
      "In a browser, Focus applies only to the Aivo lesson tab. It cannot stop a child from closing the tab.",
      "In a browser lesson, choose Get help now to open the Calm corner or Get my adult to ask an adult for help.",
      "Only a signed-in parent can release a session here.",
      "A signed-in parent can request a release in Focus Center. An Aivo Pad may also use a shared device passcode.",
    ];
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/messages/en.json": `${JSON.stringify({ parent: { focus: Object.fromEntries(lines.map((l, i) => [`k${i}`, l])) } }, null, 2)}\n` } }));
    assert.equal(code, 0, JSON.stringify(report?.findings));
  });
});

describe("comments are skipped exactly — never a string, JSX text or copy after a comment (P11 recheck)", () => {
  const OVERCLAIM = "Aivo works with all curricula.";
  const bypasses = [
    ["a string holding '/*' before the overclaim", `const glob = "/api/*";\nexport const P = () => <p>${OVERCLAIM}</p>;\n`, /universal coverage claim/],
    ["a single-quoted '/*' string before a savings claim", `const g = 'assets/*';\nexport const P = () => <p>Families save an average of $1,200 a year.</p>;\n`, /unsupported savings claim/],
    ["a template literal holding '/*'", "const t = `/docs/*`;\nexport const P = () => <p>" + OVERCLAIM + "</p>;\n", /universal coverage claim/],
    ["a regular expression holding '/*'", `const re = /\\/*x/;\nexport const P = () => <p>${OVERCLAIM}</p>;\n`, /universal coverage claim/],
    ["copy after a JSX comment on the same line", `export const P = () => (\n  <div>\n    {/* hero */} <p>${OVERCLAIM}</p>\n  </div>\n);\n`, /universal coverage claim/],
    ["JSX text that starts with '*'", `export const P = () => (\n  <p>\n    * ${OVERCLAIM}\n  </p>\n);\n`, /universal coverage claim/],
    ["JSX text holding a URL ('//')", `export const P = () => <p>See https://aivo.example — ${OVERCLAIM}</p>;\n`, /universal coverage claim/],
    ["a JSX attribute holding '/*'", `export const P = () => <a href="/api/*" title="Aivo works with all curricula">x</a>;\n`, /universal coverage claim/],
    ["an unterminated '/*' (not a comment)", `export const x = 1 /* no close\nexport const P = () => <p>${OVERCLAIM}</p>;\n`, /universal coverage claim/],
  ];
  for (const [name, src, re] of bypasses) {
    test(`${name}: the overclaim still FAILS the gate`, () => {
      // A later real comment: a "/*" mistaken for a comment opener would blank everything up to it.
      const planted = /unterminated/.test(name) ? src : `${src}/* a later real comment */\n`;
      const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": planted } }));
      assert.equal(code, 1, name);
      assert.ok(has(report, re), `${name}: ${JSON.stringify(report.findings.map((f) => f.message))}`);
    });
  }
  test("real comments are still not public copy: line, block, JSDoc, JSX and trailing comments pass", () => {
    const src = [
      "// Aivo works with all curricula.",
      "/* Aivo works with all curricula. */",
      "/**",
      " * Aivo works with all curricula.",
      " */",
      "export const P = () => (",
      "  <div>",
      "    {/* Aivo works with all curricula. */}",
      "    {/*",
      "      Families save an average of $1,200 a year.",
      "    */}",
      "    <p>Adaptive practice.</p> {/* all curricula */}",
      "  </div>",
      "); // Aivo works with all curricula.",
      "",
    ].join("\n");
    const { code, report } = runGate(fixtureRoot({ plant: { "apps/web/src/components/marketing/P11Probe.tsx": src } }));
    assert.equal(code, 0, JSON.stringify(report.findings));
  });

  test("the cancellation dialog and its current billing namespace cannot promise disabled features", () => {
    const copy = "Keep your plan for personalized AI lessons.";
    const messages = JSON.stringify({ billing: { household: { cancellation: copy } } }, null, 2);
    const dialog = "apps/web/src/components/parent/LearnerPlanManager.tsx";
    const catalog = "apps/web/messages/en.json";
    const { code, report } = runGate(fixtureRoot({ plant: {
      [catalog]: messages,
      [dialog]: `export const Dialog = () => <p>${copy}</p>;\n`,
      "infra/k8s/base/enterprise/feature-flags-configmap.yaml": 'data:\n  AIVO_FEATURE_GENERATED_LESSONS: "false"\n',
    } }));
    assert.equal(code, 1);
    for (const file of [catalog, dialog]) {
      assert.ok(report.findings.some(f => f.file === file && f.message.includes('flag-backed claim "generated-ai-lessons"')), file);
    }
  });

  test("PR1 / B7: planted false claim in a live .jsx marketing page (Pricing.jsx) FAILS the gate", () => {
    const plantedJsx = [
      "import React from 'react';",
      "export default function Pricing() {",
      '  return <main><p>{"Includes personalized AI lessons and every curriculum for all grades."}</p></main>;',
      "}",
      "",
    ].join("\n");
    const flagsYaml = [
      "apiVersion: v1",
      "kind: ConfigMap",
      "data:",
      '  AIVO_FEATURE_GENERATED_LESSONS: "false"',
      '  AIVO_LESSON_SCRIPT_MODE: "authored_only"',
      "",
    ].join("\n");
    const { code, report } = runGate(
      fixtureRoot({
        plant: {
          "apps/web/src/components/marketing/approved-family/pages/Pricing.jsx": plantedJsx,
          "infra/k8s/base/enterprise/feature-flags-configmap.yaml": flagsYaml,
        },
      }),
    );
    assert.equal(code, 1, "gate must fail on planted false claim in Pricing.jsx");
    assert.ok(
      report.findings.some((f) => f.file.endsWith("Pricing.jsx") && /flag-backed claim "generated-ai-lessons"/.test(f.message)),
      JSON.stringify(report.findings),
    );
  });
});

describe("the real repository", () => {
  test("passes the per-change public-claims gate with the launch-scope rules", () => {
    const r = spawnSync(process.execPath, [GATE, "--json"], { encoding: "utf8", cwd: ROOT });
    const report = JSON.parse(r.stdout);
    assert.equal(r.status, 0, JSON.stringify(report.findings.slice(0, 10), null, 2));
  });

  test("passes RELEASE mode after narrowing public copy and withdrawing unqualified claims", () => {
    const r = spawnSync(process.execPath, [GATE, "--json", "--release"], { encoding: "utf8", cwd: ROOT });
    const report = JSON.parse(r.stdout);
    assert.equal(r.status, 0, JSON.stringify(report.findings.slice(0, 10), null, 2));
    assert.equal(report.summary.p0, 0);
    assert.equal(report.summary.p1, 0);
    assert.deepEqual(report.launchScopeUnqualified, []);
  });
});

describe("PR1 coverage: .jsx pages, comms-svc email routes and flag-backed claims", () => {
  // Flag-backed checks need the production flag files in the fixture.
  const prodFlags = () => ({
    "infra/k8s/base/enterprise/feature-flags-configmap.yaml": readFileSync(join(ROOT, "infra/k8s/base/enterprise/feature-flags-configmap.yaml"), "utf8"),
    "infra/helm/aivo-service/values-production-learning-svc.yaml": readFileSync(join(ROOT, "infra/helm/aivo-service/values-production-learning-svc.yaml"), "utf8"),
    "infra/k8s/web/base/feature-flags-configmap.yaml": readFileSync(join(ROOT, "infra/k8s/web/base/feature-flags-configmap.yaml"), "utf8"),
    "infra/k8s/web/overlays/production/kustomization.yaml": readFileSync(join(ROOT, "infra/k8s/web/overlays/production/kustomization.yaml"), "utf8"),
  });
  const JSX_PAGE = "apps/web/src/components/marketing/approved-family/pages/Probe.jsx";

  test("a prohibited claim in a live marketing .jsx page FAILS", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { [JSX_PAGE]: 'export const P = () => <p>Aivo is SOC 2 certified.</p>;\n' } }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.file === JSX_PAGE && /SOC 2/.test(f.message)), JSON.stringify(report.findings));
  });

  test("email copy in a comms-svc route file is scanned", () => {
    const route = "services/comms-svc/src/routes/probe-notifications.ts";
    const { code, report } = runGate(fixtureRoot({ plant: { [route]: 'export const body = "Every lesson is reviewed by a certified teacher.";\n' } }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => f.file === route), JSON.stringify(report.findings));
  });

  // The offline cases set the production learning-svc value and the production
  // web overlay value themselves, so they test the gate and not whatever
  // production carries today. The web base ConfigMap ships the flag off.
  const LEARNING_VALUES = "infra/helm/aivo-service/values-production-learning-svc.yaml";
  const WEB_OVERLAY = "infra/k8s/web/overlays/production/kustomization.yaml";
  const OFFLINE_OP = /^(\s*-\s*\{\s*op:\s*)(?:replace|add)(\s*,\s*path:\s*\/data\/AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES\s*,\s*value:\s*)"[^"]*"/m;
  const withOfflinePackages = (value, { web = value } = {}) => {
    const flags = prodFlags();
    const text = flags[LEARNING_VALUES];
    const line = `  AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES: "${value}"`;
    flags[LEARNING_VALUES] = /^\s+AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES:.*$/m.test(text)
      ? text.replace(/^\s+AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES:.*$/m, line)
      : text.replace(/^env:\s*$/m, `env:\n${line}`);
    assert.match(flags[WEB_OVERLAY], OFFLINE_OP, "the production web overlay sets the offline flag");
    flags[WEB_OVERLAY] = flags[WEB_OVERLAY].replace(OFFLINE_OP, `$1replace$2"${web}"`);
    return flags;
  };
  const OFFLINE_CLAIM = "export const P = () => <p>Lessons work fully offline.</p>;\n";

  test("a reworded offline claim FAILS while offline packages are off in production", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { ...withOfflinePackages("false"), [JSX_PAGE]: OFFLINE_CLAIM } }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => /offline-learning-packages/.test(f.message)), JSON.stringify(report.findings));
  });

  test("the same offline claim is not flagged once offline packages are on in production", () => {
    const { report } = runGate(fixtureRoot({ plant: { ...withOfflinePackages("true"), [JSX_PAGE]: OFFLINE_CLAIM } }));
    assert.ok(!report.findings.some((f) => /offline-learning-packages/.test(f.message)), JSON.stringify(report.findings));
  });

  test("the offline claim FAILS while the production web overlay keeps offline packages off, even with learning-svc on", () => {
    const { code, report } = runGate(fixtureRoot({ plant: { ...withOfflinePackages("true", { web: "false" }), [JSX_PAGE]: OFFLINE_CLAIM } }));
    assert.equal(code, 1);
    assert.ok(report.findings.some((f) => /offline-learning-packages/.test(f.message)), JSON.stringify(report.findings));
  });

  test("an ungated 'Aivo Pad includes Focus' FAILS; the same copy on a listed gated surface passes", () => {
    const help = "apps/help-center/src/content/articles/probe.ts";
    const ungated = runGate(fixtureRoot({ plant: { ...prodFlags(), [help]: 'export const a = "The Aivo Pad includes Focus on the Pad at no extra charge.";\n' } }));
    assert.equal(ungated.code, 1);
    assert.ok(ungated.report.findings.some((f) => f.file === help && /focus-addon-and-pad-deposits/.test(f.message)));
    const gated = runGate(fixtureRoot({ plant: { ...prodFlags(), "apps/web/messages/en.json": messages({ focus: { answer: { a: "The Aivo Pad includes Focus on the Pad at no extra charge." } } }) } }));
    assert.ok(!gated.report.findings.some((f) => /focus-addon-and-pad-deposits/.test(f.message)), JSON.stringify(gated.report.findings));
  });
});

describe("E2E-16 production Homework Helper claims", () => {
  const aiValues = "infra/helm/aivo-service/values-production-ai-svc.yaml";
  const gatewayValues = "infra/helm/aivo-service/values-production-model-serving-svc.yaml";
  const modelTruth = "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json";
  const jsx = "apps/web/src/components/marketing/approved-family/pages/Probe.jsx";
  const ios = "apps/mobile/store/appstore/LISTING.md";
  const android = "apps/mobile/store/playstore/LISTING.md";
  const help = "apps/help-center/src/app/(site)/homework/page.jsx";
  const helpMessages = "apps/help-center/messages/en.json";
  const reviewer = "docs/mobile-app/21-store-review-package.md";
  const shop = "apps/shop/src/app/Probe.jsx";
  const photoClaim = "Homework help reads photos and PDFs.";
  const chatClaim = "Get typed homework coaching.";
  const configured = {
    [aiValues]: [
      "env:",
      '  AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-vision"',
      '  AIVO_MODEL_GATEWAY_URL: "http://gateway:3000"',
      '  AIVO_WORKLOAD_TOKEN_FILE: "/var/run/secrets/workload-token"',
    ].join("\n"),
    [gatewayValues]: [
      "env:",
      '  AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL: "http://tutor:9090"',
      '  AIVO_MODEL_RUNTIME_AIVO_VISION_URL: "http://vision:9090"',
    ].join("\n"),
    [modelTruth]: JSON.stringify({ productionPromotionStatus: { activeTrafficBindings: 2 } }),
  };

  test("detects unavailable claims in JSX, both stores, Help Center and reviewer copy", () => {
    const { code, report } = runGate(fixtureRoot({ plant: {
      [aiValues]: 'env:\n  AIVO_TEST_BRIDGE_ENABLED: "true"\n',
      [modelTruth]: JSON.stringify({ productionPromotionStatus: { activeTrafficBindings: 0 } }),
      [jsx]: `export default () => <p>We never share personal data. ${photoClaim}</p>;\n`,
      [ios]: `## Promotional text\n\n${photoClaim}\n`,
      [android]: "## What's New\n\nSnap a photo or upload a PDF of homework and work through it together.\n",
      [help]: `export default () => <p>${chatClaim}</p>;\n`,
      [helpMessages]: JSON.stringify({ help: { intro: photoClaim } }, null, 2),
      [reviewer]: `## Store review notes\n\n${photoClaim}\n`,
      [shop]: `export default () => <p>${chatClaim}</p>;\n`,
    } }));
    assert.equal(code, 1);
    for (const file of [jsx, ios, android, helpMessages, reviewer]) {
      assert.ok(report.findings.some((f) => f.file === file && /homework-photo-and-pdf-reading/.test(f.message)), file);
    }
    for (const file of [help, shop]) {
      assert.ok(report.findings.some((f) => f.file === file && /homework-helper-chat/.test(f.message)), file);
    }
  });

  test("rejects a kill-switched or tenant-limited runtime independently of the other capability", () => {
    const { code, report } = runGate(fixtureRoot({ plant: {
      ...configured,
      [aiValues]: `${configured[aiValues]}\n  AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR: "pilot-tenant"\n`,
      [gatewayValues]: `${configured[gatewayValues]}\n  AIVO_MODEL_KILL_SWITCH: "aivo-vision"\n`,
      [ios]: `${photoClaim}\n${chatClaim}\n`,
    } }));
    assert.equal(code, 1);
    for (const id of ["homework-photo-and-pdf-reading", "homework-helper-chat"]) {
      assert.ok(report.findings.some((f) => f.file === ios && f.message.includes(id)), id);
    }
  });

  test("passes qualified configurations, scoped denials and non-rendered JSX comments", () => {
    const enabled = runGate(fixtureRoot({ plant: { ...configured, [ios]: `${photoClaim}\n${chatClaim}\n` } }));
    assert.equal(enabled.code, 0, JSON.stringify(enabled.report.findings));
    const unavailable = runGate(fixtureRoot({ plant: {
      [aiValues]: 'env:\n  AIVO_SELF_HOSTED_FIRST: "off"\n',
      [jsx]: `export default () => <>{/* ${photoClaim} */}<p>Homework Helper does not read homework photos or PDFs.</p></>;\n`,
      [ios]: "Homework Helper is currently unavailable.\n",
    } }));
    assert.equal(unavailable.code, 0, JSON.stringify(unavailable.report.findings));
  });

  test("the approved hosted window never qualifies general coaching or photo-reading claims", () => {
    const scopedHelp = "apps/help-center/src/content/articles/typed-homework.ts";
    const root = fixtureRoot({ plant: {
      [aiValues]: 'env:\n  AIVO_TEST_BRIDGE_ENABLED: "true"\n  AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-19"\n',
      [modelTruth]: JSON.stringify({ productionPromotionStatus: { activeTrafficBindings: 0 } }),
      [ios]: `${chatClaim}\n${photoClaim}\n`,
      [scopedHelp]: 'export const copy = "When the test window is open, eligible accounts with guardian consent can type a homework question. Photo and PDF reading is unavailable.";\n',
    } });
    for (const now of ["2026-12-19T23:59:59Z", "2026-12-20T00:00:00Z"]) {
      const { code, report } = runGate(root, ["--now", now]);
      assert.equal(code, 1);
      for (const id of ["homework-helper-chat", "homework-photo-and-pdf-reading"]) {
        assert.ok(report.findings.some((finding) => finding.file === ios && finding.message.includes(id)), id);
      }
      assert.ok(!report.findings.some((finding) => finding.file === scopedHelp), JSON.stringify(report.findings));
    }
  });
});

test("Shop checkout claims follow the checked-in deployment flag", () => {
  const deployment = "infra/k8s/web/base/web-shop.yaml";
  const page = "apps/shop/src/app/Probe.jsx";
  const copy = "export default () => <p>Shop checkout is now open.</p>;\n";
  for (const available of [false, true]) {
    const { code, report } = runGate(fixtureRoot({ plant: {
      [deployment]: `env:\n  - name: AIVO_COMMERCE_LIVE\n    value: "${available}"\n`,
      [page]: copy,
    } }));
    assert.equal(code, available ? 0 : 1, JSON.stringify(report.findings));
    assert.equal(report.findings.some((f) => f.file === page && /shop-live-checkout/.test(f.message)), !available);
  }
});

describe("D15: the folders the one-product review found outside the gate (MT-7)", () => {
  const page = "export default function Page() {\n  return <p>Every learner has a digital twin.</p>;\n}\n";
  const TWIN = 'prohibited wording for claim virtual-brain-governance: "digital twin"';
  const NEW_SCOPE = [
    "apps/web/src/components/gate3/Planted.tsx",
    "apps/web/src/app/(campaign)/start/Planted.tsx",
    "apps/web/src/app/case-study/Planted.tsx",
    "apps/web/src/app/quiz/[id]/Planted.tsx",
    "apps/web/src/app/legal/privacy/Planted.tsx",
    "services/reports-svc/src/runners/planted.ts",
    "services/reports-svc/src/registry/planted.ts",
    "services/reports-svc/src/role-exports/planted.ts",
    "services/reports-svc/src/routes/planted.ts",
  ];
  for (const rel of NEW_SCOPE) {
    test(`a prohibited wording in ${rel} fails the gate`, () => {
      const r = runGate(fixtureRoot({ plant: { [rel]: page } }));
      assert.equal(r.code, 1);
      assert.ok(r.report.findings.some((f) => f.file === rel && f.message === TWIN), JSON.stringify(r.report.findings));
    });
  }
  test("a prohibited wording in the report template fails the gate", () => {
    const rel = "services/reports-svc/templates/report.html";
    const r = runGate(fixtureRoot({ plant: { [rel]: "<p>Every learner has a digital twin.</p>\n" } }));
    assert.equal(r.code, 1);
    assert.ok(r.report.findings.some((f) => f.file === rel && f.message === TWIN));
  });

  const HELD = "scripts/release/public-claims-held.json";
  const DEAD = "apps/web/src/app/case-study/Planted.tsx";
  const entry = (over = {}) => ({ file: DEAD, message: TWIN, count: 1, owner: "codex", finding: "MT-8", reason: "dead behind a redirect", recorded: "2026-12-14", expires: "2027-01-13", ...over });
  const ledger = (...entries) => `${JSON.stringify({ schemaVersion: 1, entries }, null, 2)}\n`;
  const NOW = ["--now", "2026-12-20T00:00:00Z"];
  const heldProblem = (r, re) => r.report.findings.some((f) => f.file === HELD && f.severity === "P0" && re.test(f.message));

  test("an exact held entry under a held scope is listed, not failed", () => {
    const r = runGate(fixtureRoot({ plant: { [DEAD]: page, [HELD]: ledger(entry()) } }), NOW);
    assert.equal(r.code, 0, JSON.stringify(r.report.findings));
    assert.equal(r.report.summary.held, 1);
    assert.equal(r.report.held.length, 1);
    assert.equal(r.report.held[0].file, DEAD);
    assert.equal(r.report.held[0].finding, "MT-8");
    assert.equal(r.report.summary.p0, 0);
  });
  test("a held entry never covers a new finding of the same kind", () => {
    const two = "export default function Page() {\n  return <p>Every learner has a digital twin.</p>;\n}\nexport const more = \"A digital twin for every child.\";\n";
    const r = runGate(fixtureRoot({ plant: { [DEAD]: two, [HELD]: ledger(entry()) } }), NOW);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /holds 1 and the gate finds 2/));
    assert.equal(r.report.findings.filter((f) => f.file === DEAD).length, 2, "both findings stay failing");
    assert.equal(r.report.summary.held, 0);
  });
  test("a held entry whose finding is fixed must be removed", () => {
    const clean = "export default function Page() {\n  return <p>Hello.</p>;\n}\n";
    const r = runGate(fixtureRoot({ plant: { [DEAD]: clean, [HELD]: ledger(entry()) } }), NOW);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /holds 1 and the gate finds 0/));
  });
  test("a finding in copy a visitor can read is never held", () => {
    const live = "apps/web/src/components/gate3/Planted.tsx";
    const r = runGate(fixtureRoot({ plant: { [live]: page, [HELD]: ledger(entry({ file: live })) } }), NOW);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /may be held only under/));
    assert.ok(r.report.findings.some((f) => f.file === live && f.message === TWIN), "the finding itself still fails");
    assert.equal(r.report.summary.held, 0);
  });
  test("a held entry fails again on its expiry", () => {
    const r = runGate(fixtureRoot({ plant: { [DEAD]: page, [HELD]: ledger(entry()) } }), ["--now", "2027-01-13T00:00:00Z"]);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /that day has come/));
    assert.ok(r.report.findings.some((f) => f.file === DEAD && f.message === TWIN));
  });
  test("a held entry cannot be dated further than 30 days ahead", () => {
    const r = runGate(fixtureRoot({ plant: { [DEAD]: page, [HELD]: ledger(entry({ expires: "2027-03-01" })) } }), NOW);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /within 30 days of recorded/));
    assert.ok(r.report.findings.some((f) => f.file === DEAD && f.message === TWIN));
  });
  test("a held entry needs an owner, a finding id and a reason", () => {
    for (const missing of ["owner", "finding", "reason"]) {
      const r = runGate(fixtureRoot({ plant: { [DEAD]: page, [HELD]: ledger(entry({ [missing]: "" })) } }), NOW);
      assert.equal(r.code, 1, missing);
      assert.ok(heldProblem(r, /are all required/), missing);
    }
  });
  test("an unreadable ledger fails the gate", () => {
    const r = runGate(fixtureRoot({ plant: { [DEAD]: page, [HELD]: "{ not json" } }), NOW);
    assert.equal(r.code, 1);
    assert.ok(heldProblem(r, /unreadable/));
  });
  test("the committed ledger holds findings only under the unreachable page", () => {
    const committed = JSON.parse(readFileSync(join(ROOT, HELD), "utf8"));
    for (const e of committed.entries) {
      assert.ok(e.file.startsWith("apps/web/src/app/case-study/"), e.file);
    }
  });
});

describe("D15: the pilot page's figures are the pilot-summary record's (choice 15)", () => {
  const DATA = "apps/web/src/components/gate3/pilotData.ts";
  const MESSAGES = "apps/web/src/components/gate3/pilotMessages.json";
  const REGISTRY = "packages/public-claims-registry/src/records.json";
  const real = (rel) => readFileSync(join(ROOT, rel), "utf8");
  const pilot = (r, re) => r.report.findings.filter((f) => f.severity === "P0" && re.test(f.message));
  const withRecord = (change) => {
    const doc = JSON.parse(real(REGISTRY));
    change(doc.records.find((x) => x.claimId === "pilot-summary"), doc);
    return `${JSON.stringify(doc, null, 2)}\n`;
  };

  test("the record names its source, carries the figures and no efficacy wording", () => {
    const rec = JSON.parse(real(REGISTRY)).records.find((x) => x.claimId === "pilot-summary");
    assert.equal(rec.status, "verified");
    assert.equal(rec.affirmation, "self_assessed");
    assert.match(rec.figures.source, /47 learners/);
    assert.deepEqual(Object.keys(rec.figures.series), ["observed", "weeks"]);
    const efficacy = JSON.parse(real(REGISTRY)).records.find((x) => x.claimId === "efficacy-metrics");
    assert.equal(efficacy.status, "withdrawn");
  });
  test("the page's own files pass", () => {
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: real(MESSAGES) } }));
    assert.deepEqual(pilot(r, /pilot/), [], JSON.stringify(r.report.findings));
    assert.equal(r.code, 0);
  });
  test("a reported number changed on the page alone fails", () => {
    const changed = real(DATA).replace("[45.3, 63.1],\n  [-2.05, -0.78],", "[45.3, 68.1],\n  [-2.05, -0.78],");
    assert.notEqual(changed, real(DATA));
    const r = runGate(fixtureRoot({ plant: { [DATA]: changed, [MESSAGES]: real(MESSAGES) } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /"observed" differs from the pilot-summary record/).length, 1);
  });
  test("a weekly row changed on the page alone fails", () => {
    const changed = real(DATA).replace("[12, 63.1, -0.58],", "[12, 63.1, -0.18],");
    assert.notEqual(changed, real(DATA));
    const r = runGate(fixtureRoot({ plant: { [DATA]: changed, [MESSAGES]: real(MESSAGES) } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /"weeks" differs from the pilot-summary record/).length, 1);
  });
  test("the number of learners changed on the page alone fails", () => {
    const doc = JSON.parse(real(MESSAGES));
    doc.en.scope = "470 learners took part in the 12-week pilot.";
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: `${JSON.stringify(doc, null, 2)}\n` } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /en\.scope is not an approved sentence/).length, 1);
  });
  test("a caveat reworded on the page alone fails", () => {
    const doc = JSON.parse(real(MESSAGES));
    doc.en.comparison = "Results for another child may differ.";
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: `${JSON.stringify(doc, null, 2)}\n` } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /en\.comparison is not an approved sentence/).length, 1);
    assert.ok(pilot(r, /a sentence of the pilot-summary disclosure is not on the page/).length >= 1);
  });
  test("a caveat deleted from the catalogue fails", () => {
    const doc = JSON.parse(real(MESSAGES));
    delete doc.en.measurement;
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: `${JSON.stringify(doc, null, 2)}\n` } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /en\.measurement is not an approved sentence/).length, 1);
  });
  test("a page that stops drawing a caveat fails", () => {
    const PAGE = "apps/web/src/components/gate3/Pilot.tsx";
    const page = real(PAGE).replace("t.comparison, ", "");
    assert.notEqual(page, real(PAGE));
    const r = runGate(fixtureRoot({ plant: { [PAGE]: page, [DATA]: real(DATA), [MESSAGES]: real(MESSAGES) } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /no longer draws t\.comparison/).length, 1);
  });
  test("the record without its disclosure fails", () => {
    const registry = withRecord((rec) => {
      rec.disclosure = null;
    });
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: real(MESSAGES), [REGISTRY]: registry } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /must carry figures .* and a disclosure/).length, 1);
  });
  test("a data file without the record's series fails", () => {
    const r = runGate(fixtureRoot({ plant: { [DATA]: "export const reports = [] as const;\n", [MESSAGES]: real(MESSAGES) } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /is not in the data file as rows of numbers/).length, 2);
  });
  test("the page without its data file fails", () => {
    const r = runGate(fixtureRoot({ plant: { [MESSAGES]: real(MESSAGES) } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /data file is missing/).length, 1);
  });
  test("the page with the record withdrawn fails", () => {
    const registry = withRecord((rec) => {
      rec.status = "withdrawn";
    });
    const r = runGate(fixtureRoot({ plant: { [DATA]: real(DATA), [MESSAGES]: real(MESSAGES), [REGISTRY]: registry } }));
    assert.equal(r.code, 1);
    assert.equal(pilot(r, /no renderable pilot-summary record/).length, 1);
  });
  test("a checkout with no pilot page is not asked for the record's files", () => {
    const r = runGate(fixtureRoot());
    assert.deepEqual(pilot(r, /pilot/), []);
  });
});
