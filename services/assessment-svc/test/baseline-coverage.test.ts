/**
 * Baseline coverage by enrolled grade (onboarding decision 5).
 *
 * Pins:
 *   1. the verdict is the readiness validator's, per selection: a bank with
 *      nothing near grade 9 cannot measure grade 9 (legacy AND discovery-v1),
 *      and one that covers grade 3 can — no floor is lowered, no coverage
 *      invented;
 *   2. the checked-in banks, measured: the approved v2 bank measures PreK-12,
 *      v1 alone cannot measure PreK, K or 6-12;
 *   3. the internal answer learning-svc gates on: `false` only on the bank's
 *      own refusal (or no servable bank in production), `null` whenever this
 *      service has no verdict to stand behind (dev seed, adult band, no grade);
 *   4. the internal route is service-token only (refused when no token is
 *      configured, like the neighbouring relationship-event route) and
 *      reads no learner;
 *   5. docs/onboarding/baseline-coverage.md is exactly the report of the
 *      checked-in banks (rerun the script when a bank changes).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import {
  activeBaselineSelection,
  baselineCoverageAnswer,
  baselineCoverageForGrade,
  type CoverageSourceItem,
} from "../src/services/baseline-coverage.js";
import {
  bankFileReviewState,
  buildBaselineCoverageReport,
  renderBaselineCoverageMarkdown,
} from "../src/services/baseline-coverage-report.js";
import { inventoryItemsFromBankJson } from "../src/services/bank-inventory.js";
import { BASELINE_BANK_COVERAGE_PATH, registerBaselineCoverageRoutes } from "../src/routes/baseline-coverage.js";
import { BANK_V3_DIR, readBankV3 } from "../../../scripts/curriculum/item-bank-v3.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");
const bankDir = path.join(repoRoot, "packages/item-bank/data");
const readBank = (name: string) => JSON.parse(readFileSync(path.join(bankDir, name), "utf8"));

/** n items for a subject at a grade. */
function items(subject: string, gradeBand: string, n: number): CoverageSourceItem[] {
  return Array.from({ length: n }, () => ({ subject, gradeBand }));
}
/** math + reading at grades lo..hi, n per grade (a ladder deep enough for discovery-v1). */
function academic(lo: number, hi: number, n: number): CoverageSourceItem[] {
  const out: CoverageSourceItem[] = [];
  for (let g = lo; g <= hi; g++) out.push(...items("math", g === 0 ? "K" : String(g), n), ...items("reading", g === 0 ? "K" : String(g), n));
  return out;
}

/** Run with the legacy ±3 window whatever the caller's environment says. */
function withDefaultWindow<T>(fn: () => T): T {
  const saved = { w: process.env.AIVO_BASELINE_GRADE_WINDOW, p: process.env.AIVO_DELIVERY_POLICY };
  delete process.env.AIVO_BASELINE_GRADE_WINDOW;
  delete process.env.AIVO_DELIVERY_POLICY;
  try {
    return fn();
  } finally {
    if (saved.w !== undefined) process.env.AIVO_BASELINE_GRADE_WINDOW = saved.w;
    if (saved.p !== undefined) process.env.AIVO_DELIVERY_POLICY = saved.p;
  }
}

test("the selection a new /start runs follows the discovery rollout knob", () => {
  assert.equal(activeBaselineSelection({}), "legacy");
  assert.equal(activeBaselineSelection({ AIVO_BASELINE_DISCOVERY_SECTIONS: "true" }), "discovery-v1");
  assert.equal(activeBaselineSelection({ AIVO_BASELINE_DISCOVERY_SECTIONS: "1" }), "discovery-v1");
  assert.equal(activeBaselineSelection({ AIVO_BASELINE_DISCOVERY_SECTIONS: "yes" }), "legacy");
});

test("a grade with nothing near it cannot be measured; a covered grade can (both selections)", () =>
  withDefaultWindow(() => {
    const bank = academic(0, 5, 4); // K-5 only, nothing near grade 9
    const g9 = baselineCoverageForGrade(bank, "Grade 9", { selection: "legacy" });
    assert.equal(g9.measurable, false);
    assert.equal(g9.legacy.adequate, false);
    assert.equal(g9.discovery.adequate, false);
    assert.ok(g9.legacy.blockers.length > 0, "the validator's own reason is carried");
    assert.deepEqual(
      g9.subjects.map((s) => [s.subject, s.itemsInWindow, s.measurable]),
      [["math", 0, false], ["reading", 0, false]],
    );
    assert.equal(baselineCoverageForGrade(bank, "Grade 9", { selection: "discovery-v1" }).measurable, false);

    const g3 = baselineCoverageForGrade(bank, "Grade 3", { selection: "legacy" });
    assert.equal(g3.measurable, true);
    assert.equal(g3.parsedGrade, 3);
    // the per-subject view uses the verdict's own window: grades 0..5 are within ±3 of 3
    assert.deepEqual(g3.subjects.map((s) => [s.subject, s.itemsInWindow, s.itemsAtGrade]), [["math", 24, 4], ["reading", 24, 4]]);
    assert.equal(baselineCoverageForGrade(bank, "Grade 3", { selection: "discovery-v1" }).measurable, true);
  }));

test("the measurable verdict is the active selection's, never the more lenient one", () =>
  withDefaultWindow(() => {
    // 7 math + 1 science at grade 7: legacy passes it, the blueprint has no reading.
    const bank = [...items("math", "7", 7), ...items("science", "7", 1)];
    assert.equal(baselineCoverageForGrade(bank, "7", { selection: "legacy" }).measurable, true);
    assert.equal(baselineCoverageForGrade(bank, "7", { selection: "discovery-v1" }).measurable, false);
  }));

test("an item served as a non-academic task or in another language never counts toward legacy coverage", () =>
  withDefaultWindow(() => {
    const bank: CoverageSourceItem[] = [
      ...items("math", "4", 4),
      ...items("reading", "4", 4).map((it) => ({ ...it, contentLanguage: "es" })),
    ];
    const r = baselineCoverageForGrade(bank, "4", { selection: "legacy" });
    assert.equal(r.legacy.itemsInWindow, 4);
    assert.equal(r.measurable, false);
  }));

test("the checked-in banks, measured: v2 (approved) measures PreK-12; v1 alone cannot measure PreK, K or 6-12", () =>
  withDefaultWindow(() => {
    const v2 = readBank("assessment-bank-v2.json");
    const v1 = readBank("assessment-bank-v1.json");
    assert.equal(bankFileReviewState(v2), "approved");
    assert.equal(bankFileReviewState(v1), "approved");
    const v2Items = inventoryItemsFromBankJson(v2);
    const v1Items = inventoryItemsFromBankJson(v1);
    const grades = ["PreK", "K", ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)];
    for (const g of grades) {
      assert.equal(baselineCoverageForGrade(v2Items, g, { selection: "legacy" }).measurable, true, `v2 legacy ${g}`);
      assert.equal(baselineCoverageForGrade(v2Items, g, { selection: "discovery-v1" }).measurable, true, `v2 discovery ${g}`);
    }
    const v1Unmeasurable = grades.filter((g) => !baselineCoverageForGrade(v1Items, g, { selection: "legacy" }).measurable);
    assert.deepEqual(v1Unmeasurable, ["PreK", "K", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"]);
    // PreK parses as its OWN grade below K (BD-3 item 5) — the old null/
    // "unknown grade" reading put the WHOLE K-12 bank in a PreK child's range.
    // The window verdict now reads only K-2 items as near PreK; the /start
    // route additionally diverts PreK to the interim observational session, so
    // a PreK child is never served a scored K-12 item (pinned by
    // baseline-grade-coverage.test.ts).
    const prek = baselineCoverageForGrade(v2Items, "PreK", { selection: "legacy" });
    assert.equal(prek.parsedGrade, -1);
    assert.ok(!prek.notes.some((n) => n.includes("unknown grade")));
  }));

test("review state follows the importer's rule: one unreviewed item keeps a bank pending", () => {
  assert.equal(bankFileReviewState({ reviewedAt: "2026-01-01", items: [{}, { review: { status: "approved" } }] }), "approved");
  assert.equal(
    bankFileReviewState({ reviewedAt: "2026-01-01", items: [{ review: { status: "pending_human_review" } }] }),
    "pending_review",
  );
  assert.equal(bankFileReviewState({ reviewedAt: null, items: [{}] }), "pending_review");
  assert.equal(
    bankFileReviewState({ reviewedAt: "2026-01-01", contentReview: { status: "pending_human_review" }, items: [{}] }),
    "pending_review",
  );
});

test("the internal answer: false only on the bank's own refusal; null when there is no verdict to stand behind", () =>
  withDefaultWindow(() => {
    const bank = { bankId: "baseline-core", version: "v9.0.0", items: academic(0, 5, 4) };
    const g9 = baselineCoverageAnswer({ grade: "Grade 9", bank, prodLike: true, selection: "legacy" });
    assert.equal(g9.measurable, false);
    assert.equal(g9.reason, "bank_cannot_measure_grade");
    assert.deepEqual(g9.bank, { bankId: "baseline-core", version: "v9.0.0" });
    assert.ok(g9.blockers.length > 0);
    const g3 = baselineCoverageAnswer({ grade: "Grade 3", bank, prodLike: true, selection: "legacy" });
    assert.equal(g3.measurable, true);
    assert.equal(g3.reason, "measurable");

    assert.deepEqual(
      [baselineCoverageAnswer({ grade: "7", bank: null, prodLike: true }).measurable, baselineCoverageAnswer({ grade: "7", bank: null, prodLike: true }).reason],
      [false, "no_servable_bank"],
      "production with no servable bank refuses every grade at /start",
    );
    assert.deepEqual(
      [baselineCoverageAnswer({ grade: "7", bank: null, prodLike: false }).measurable, baselineCoverageAnswer({ grade: "7", bank: null, prodLike: false }).reason],
      [null, "dev_seed_fallback"],
      "dev/test serve the seed double, so no verdict",
    );
    assert.equal(baselineCoverageAnswer({ grade: "adult", bank, prodLike: true }).measurable, null);
    assert.equal(baselineCoverageAnswer({ grade: "  ", bank, prodLike: true }).reason, "grade_missing");
    assert.equal(baselineCoverageAnswer({ grade: null, bank, prodLike: true }).measurable, null);
  }));

async function routeApp(bank: { bankId: string; version: string; items: CoverageSourceItem[] } | null) {
  const app = Fastify({ logger: false });
  let loads = 0;
  await registerBaselineCoverageRoutes(app, {
    loadBank: async () => {
      loads += 1;
      return bank;
    },
    prodLike: () => true,
  });
  await app.ready();
  return { app, loads: () => loads };
}

test("the internal route is service-token only and answers for a grade, not a learner", async () => {
  const saved = {
    token: process.env.INTERNAL_SERVICE_TOKEN,
    window: process.env.AIVO_BASELINE_GRADE_WINDOW,
    policy: process.env.AIVO_DELIVERY_POLICY,
  };
  delete process.env.AIVO_BASELINE_GRADE_WINDOW;
  delete process.env.AIVO_DELIVERY_POLICY;
  const restore = (key: string, value: string | undefined) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  try {
    const { app, loads } = await routeApp({ bankId: "baseline-core", version: "v9.0.0", items: academic(0, 5, 4) });
    const url = `${BASELINE_BANK_COVERAGE_PATH}?grade=${encodeURIComponent("Grade 9")}`;

    delete process.env.INTERNAL_SERVICE_TOKEN;
    const unconfigured = await app.inject({ method: "GET", url, headers: { "x-service-token": "anything" } });
    assert.equal(unconfigured.statusCode, 401, "no configured token means no caller is trusted");

    process.env.INTERNAL_SERVICE_TOKEN = "svc-secret";
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
    assert.equal((await app.inject({ method: "GET", url, headers: { "x-service-token": "wrong" } })).statusCode, 401);
    assert.equal((await app.inject({ method: "GET", url, headers: { authorization: "Bearer x" } })).statusCode, 401);
    assert.equal(loads(), 0, "the bank is never read for a refused caller");

    const okRes = await app.inject({ method: "GET", url, headers: { "x-service-token": "svc-secret" } });
    assert.equal(okRes.statusCode, 200);
    const body = okRes.json();
    assert.equal(body.version, "baseline-coverage/1");
    assert.equal(body.measurable, false);
    assert.equal(body.reason, "bank_cannot_measure_grade");
    assert.equal(body.grade, "Grade 9");

    const missing = await app.inject({ method: "GET", url: BASELINE_BANK_COVERAGE_PATH, headers: { "x-service-token": "svc-secret" } });
    assert.equal(missing.statusCode, 400, "a grade is required");
    assert.ok(!("learnerId" in body) && !("learner" in body), "the answer names no learner");
    await app.close();
  } finally {
    restore("INTERNAL_SERVICE_TOKEN", saved.token);
    restore("AIVO_BASELINE_GRADE_WINDOW", saved.window);
    restore("AIVO_DELIVERY_POLICY", saved.policy);
  }
});

test("docs/onboarding/baseline-coverage.md is the report of the checked-in banks", () =>
  withDefaultWindow(() => {
    const files = readdirSync(bankDir)
      .filter((f) => /^assessment-bank-.*\.json$/.test(f))
      .sort()
      .map((f) => ({ path: `packages/item-bank/data/${f}`, raw: readFileSync(path.join(bankDir, f), "utf8") }));
    const v3 = readBankV3(repoRoot);
    assert.ok(v3, "the checked-in v3 bank must be present");
    files.push({ path: BANK_V3_DIR, raw: `${JSON.stringify(v3, null, 2)}\n` });
    const report = buildBaselineCoverageReport(files, {});
    assert.equal(report.serving?.version, "v2.0.0", "the production serving rule picks the semver-highest approved bank");
    assert.equal(report.others.find((bank) => bank.path === BANK_V3_DIR)?.reviewState, "pending_review");
    const doc = readFileSync(path.join(repoRoot, "docs/onboarding/baseline-coverage.md"), "utf8");
    assert.equal(doc, renderBaselineCoverageMarkdown(report), "rerun pnpm assessment:baseline:coverage");
  }));
