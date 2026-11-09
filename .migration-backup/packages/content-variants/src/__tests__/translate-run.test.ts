/**
 * K-T2 plan and run: ordering, saving, re-runs and the proofs a run makes.
 * Synthetic content and the fake provider only.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  extractItemUnit,
  extractLessonUnit,
  extractPackUnit,
  extractSceneUnit,
  extractSkillUnit,
  type ContentPackSource,
  type ItemSource,
  type LessonTemplateSource,
  type SceneSource,
} from "../server/extract.js";
import { reviewWrites } from "../server/maintain.js";
import {
  ProviderUnavailable,
  TranslationRunAborted,
  assertContentOnlyRequest,
  createFakeProvider,
  defaultShard,
  parseTranslationRunSummary,
  planTranslation,
  readTranslationRuns,
  runTranslation,
  summarizeTranslationRuns,
  type EnglishReview,
  type ProviderRequest,
  type TranslationProvider,
  type TranslationRunSummary,
} from "../server/translate/index.js";
import { CONTENT_VARIANTS_SCHEMA, TARGET_LOCALES, type ContentDomain, type ContentUnit, type VariantFile } from "../types.js";
import { ECHO_LESSON, MATH_PACK, NOVA_LESSON, NOVA_SCENE, OPTIONS, SKILL, V2_MATH_ITEM, reviewedVariant } from "./fixtures.js";

const NOW = () => new Date("2026-11-06T10:00:00.000Z");

const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const echo = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, OPTIONS);
const skill = extractSkillUnit(SKILL, "ccss-math.k.cc.a.1", OPTIONS);
const item = extractItemUnit(V2_MATH_ITEM as ItemSource, "baseline-core", OPTIONS);
const pack = extractPackUnit(MATH_PACK as ContentPackSource, OPTIONS);
const scene = extractSceneUnit(NOVA_SCENE as SceneSource, OPTIONS);
const numbersOnly = extractItemUnit({ ...V2_MATH_ITEM, itemKey: "math-k-numbers", prompt: "2 + 1 = ?", choices: [{ id: "a", label: "3" }], hints: [] } as ItemSource, "baseline-core", OPTIONS);
const unreviewedSkill = extractSkillUnit({ ...SKILL, id: "ccss-math.K.CC.A.2", title: "Count forward" }, "ccss-math.k.cc.a.2", OPTIONS);

const REVIEWS: Record<string, EnglishReview> = {
  [nova.unitId]: { status: "reviewed", wave: "2026-09-01", evidence: "synthetic" },
  [echo.unitId]: { status: "reviewed", wave: "2026-09-01", evidence: "synthetic" },
  [skill.unitId]: { status: "reviewed", wave: "2026-09-01", evidence: "graph:synthetic" },
  [item.unitId]: { status: "reviewed", wave: "2026-08-14", evidence: "item-review:synthetic" },
  [numbersOnly.unitId]: { status: "reviewed", wave: "2026-08-14", evidence: "item-review:synthetic" },
  [pack.unitId]: { status: "reviewed", wave: "2026-07-01", evidence: "pack-review:synthetic" },
  [unreviewedSkill.unitId]: { status: "not_reviewed", wave: null, evidence: "graph:draft" },
};
const review = (unit: ContentUnit): EnglishReview => REVIEWS[unit.unitId] ?? { status: "unrecorded", wave: null, evidence: null };

function unitsByDomain(units: ContentUnit[]): Map<ContentDomain, Map<string, ContentUnit>> {
  const map = new Map<ContentDomain, Map<string, ContentUnit>>();
  for (const unit of units) {
    if (!map.has(unit.domain)) map.set(unit.domain, new Map());
    map.get(unit.domain)!.set(unit.unitId, unit);
  }
  return map;
}

function lookup(files: ReadonlyMap<string, readonly VariantFile[]>) {
  return (locale: string, domain: ContentDomain, unitId: string) => files.get(locale)?.find((f) => f.domain === domain && f.units[unitId])?.units[unitId];
}

const NO_FILES: ReadonlyMap<string, VariantFile[]> = new Map();

/** A fake that records the order of calls and every request it was sent. */
function recordingFake(faults?: Parameters<typeof createFakeProvider>[0]) {
  const inner = createFakeProvider(faults);
  const log: Array<{ kind: string; locale: string; unitId: string }> = [];
  const requests: ProviderRequest[] = [];
  const provider: TranslationProvider = {
    id: inner.id,
    live: false,
    async draft(request) {
      log.push({ kind: "draft", locale: request.locale, unitId: request.unit.unitId });
      requests.push(request);
      return inner.draft(request);
    },
    async backTranslate(request) {
      log.push({ kind: "back", locale: request.locale, unitId: request.unit.unitId });
      requests.push(request);
      return inner.backTranslate(request);
    },
  };
  return { provider, log, requests };
}

describe("planTranslation", () => {
  const all = [nova, echo, skill, item, pack, scene, numbersOnly, unreviewedSkill];
  const plan = planTranslation({ units: all, review, variants: lookup(NO_FILES) });

  it("skips with a reason: unrecorded or unpassed English review, unconfirmed marking, nothing to translate", () => {
    const reasons = Object.fromEntries(plan.skipped.map((p) => [p.unit.unitId, p.skip]));
    expect(reasons).toEqual({
      [echo.unitId]: "marking_incomplete",
      [scene.unitId]: "english_review_unrecorded",
      [numbersOnly.unitId]: "no_translatable_fields",
      [unreviewedSkill.unitId]: "english_not_reviewed",
    });
    expect(echo.markingRequired && !echo.draftable).toBe(true);
    expect(plan.counts).toEqual({ english_review_unrecorded: 1, english_not_reviewed: 1, marking_incomplete: 1, no_translatable_fields: 1, current: 0 });
  });

  it("orders the queue wave by wave (oldest English review first), then by domain and id", () => {
    expect(plan.queue.map((p) => p.unit.unitId)).toEqual([pack.unitId, item.unitId, skill.unitId, nova.unitId]);
    expect(plan.waves).toEqual([
      { wave: "2026-07-01", units: 1 },
      { wave: "2026-08-14", units: 1 },
      { wave: "2026-09-01", units: 2 },
    ]);
  });

  it("plans every translatable field in all nine target locales for a new unit", () => {
    const entry = plan.queue.find((p) => p.unit.unitId === nova.unitId)!;
    expect(Object.keys(entry.work)).toEqual([...TARGET_LOCALES]);
    expect(entry.work.es).toEqual(nova.fields.filter((f) => f.role === "translatable").map((f) => f.path));
  });

  it("respects a domain filter", () => {
    expect(planTranslation({ units: all, review, variants: lookup(NO_FILES), domains: ["items"] }).queue.map((p) => p.unit.unitId)).toEqual([item.unitId]);
  });
});

describe("runTranslation", async () => {
  const units = [nova, skill, item, pack];
  const byDomain = unitsByDomain(units);
  const plan = planTranslation({ units, review, variants: lookup(NO_FILES) });
  // es drops the maths of one hint: that draft must fail and never reach a file.
  const faulty = recordingFake({ faults: { draft: ({ locale, path, draft }) => (locale === "es" && path === "lesson.steps[#n2].hints[1]" ? draft.replace("x + 3 = 7", "x más 3 es 7") : undefined) } });
  const out = await runTranslation({ mode: "dry-run", plan, provider: faulty.provider, files: NO_FILES, units: byDomain, now: NOW });

  it("drafts all nine locales of a unit before the next unit", () => {
    const order = faulty.log.filter((c) => c.kind === "draft").map((c) => c.unitId);
    const firstSeen = [...new Set(order)];
    expect(firstSeen).toEqual(plan.queue.map((p) => p.unit.unitId));
    for (const unitId of firstSeen) {
      const at = order.map((u, i) => (u === unitId ? i : -1)).filter((i) => i >= 0);
      expect(at[at.length - 1] - at[0] + 1, unitId).toBe(at.length);
      expect(new Set(faulty.log.filter((c) => c.unitId === unitId).map((c) => c.locale)), unitId).toEqual(new Set(TARGET_LOCALES));
    }
  });

  it("sends only content: every request passes the content-only proof", () => {
    const byId = new Map(units.map((u) => [u.unitId, u]));
    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) (keys.add(k), walk(v));
    };
    for (const request of faulty.requests) {
      const unit = byId.get(request.unit.unitId)!;
      if (request.kind === "draft") expect(() => assertContentOnlyRequest(request, unit)).not.toThrow();
      walk(request);
    }
    expect([...keys].sort()).toEqual(
      ["audience", "context", "domain", "fields", "functioningLevel", "glossary", "gradeBand", "keep", "key", "kind", "locale", "path", "readingGrade", "renderings", "stage", "stepId", "stepKind", "subject", "targetLanguage", "teachesUsMoney", "text", "title", "unit", "unitId"].sort(),
    );
  });

  it("saves passing drafts as machine_draft with the source hash, provider and model, and no reviewer", () => {
    const es = out.files.get("es")!;
    const lessons = es.find((f) => f.domain === "lessons")!;
    expect(lessons.shard).toBe("math");
    const title = lessons.units[nova.unitId].fields["lesson.title"];
    expect(title).toEqual({
      text: expect.any(String),
      sourceHash: nova.fields.find((f) => f.path === "lesson.title")!.sourceHash,
      status: "machine_draft",
      origin: "machine",
      provider: "fake",
      model: "aivo-fake-pseudolocale-1",
      draftedAt: "2026-11-06T10:00:00.000Z",
      reviewer: null,
      reviewedAt: null,
    });
    for (const file of [...out.files.values()].flat()) {
      for (const unit of Object.values(file.units)) {
        for (const variant of Object.values(unit.fields)) expect(variant).toMatchObject({ status: "machine_draft", reviewer: null, reviewedAt: null });
      }
    }
    expect(es.find((f) => f.domain === "items")!.shard).toBe("baseline-core.math");
  });

  it("sends a failing draft to the failure report, never to a variant file", () => {
    expect(out.failures).toHaveLength(1);
    expect(out.failures[0]).toMatchObject({ locale: "es", unitId: nova.unitId, path: "lesson.steps[#n2].hints[1]", failed: ["math_code"], draft: "Sólvé fór x: x más 3 es 7." });
    expect(out.files.get("es")!.find((f) => f.domain === "lessons")!.units[nova.unitId].fields["lesson.steps[#n2].hints[1]"]).toBeUndefined();
    expect(out.files.get("fr")!.find((f) => f.domain === "lessons")!.units[nova.unitId].fields["lesson.steps[#n2].hints[1]"]).toBeDefined();
  });

  it("proves it set no reviewer and marked nothing reviewed", () => {
    expect(reviewWrites([], [...out.files.values()].flat())).toEqual([]);
    expect(out.summary.totals.reviewWrites).toBe(0);
  });

  it("writes per-run cost and volume", () => {
    const { totals } = out.summary;
    const drafted = out.drafts.length;
    expect(totals).toMatchObject({ units: 4, unitsQueued: 4, passed: drafted, failed: 1, fieldDrafts: drafted + 1, costCents: 0, promptTokens: 0, failedByCheck: { math_code: 1 } });
    const esLessons = out.summary.cells.find((c) => c.locale === "es" && c.domain === "lessons")!;
    expect(esLessons).toMatchObject({ layer: "lessons", subject: "math", units: 1, failed: 1 });
    expect(out.summary.cells.find((c) => c.locale === "ja" && c.domain === "skills")).toMatchObject({ layer: "skill_text", subject: "math", units: 1, fieldDrafts: 2, passed: 2 });
    expect(parseTranslationRunSummary(JSON.parse(JSON.stringify(out.summary)), "x").issues).toEqual([]);
    expect(out.summary).toMatchObject({ runId: "20261106T100000Z-dry-run", mode: "dry-run", provider: "fake", stoppedBy: null });
  });

  it("re-runs only what is missing: the failed draft, and nothing else", async () => {
    const again = recordingFake();
    const plan2 = planTranslation({ units, review, variants: lookup(out.files) });
    expect(plan2.queue.map((p) => [p.unit.unitId, p.work])).toEqual([[nova.unitId, { es: ["lesson.steps[#n2].hints[1]"] }]]);
    const out2 = await runTranslation({ mode: "dry-run", plan: plan2, provider: again.provider, files: out.files, units: byDomain, now: NOW });
    expect(again.log.map((c) => `${c.kind}:${c.locale}`)).toEqual(["draft:es", "back:es"]);
    expect(out2.changed).toEqual([{ locale: "es", domain: "lessons", shard: "math" }]);
    const plan3 = planTranslation({ units, review, variants: lookup(out2.files) });
    expect(plan3.queue).toEqual([]);
    expect(plan3.counts.current).toBe(4);
  });

  it("after an English edit, marks the old variant stale and re-drafts only that field, keeping a reviewed sibling", async () => {
    // A person reviewed the es `lesson.why` (synthetic, as the review console would record it).
    const files = new Map([...out.files].map(([locale, list]) => [locale, structuredClone(list)]));
    const esLessons = files.get("es")!.find((f) => f.domain === "lessons")!;
    const reviewed = reviewedVariant("Comparar ayuda a Nova a repartir la pizza.", NOVA_LESSON.lesson.why);
    esLessons.units[nova.unitId].fields["lesson.why"] = reviewed;
    const edited = extractLessonUnit({ ...NOVA_LESSON, lesson: { ...NOVA_LESSON.lesson, title: "Comparing two fractions" } } as LessonTemplateSource, OPTIONS);
    const editedUnits = unitsByDomain([edited, skill, item, pack]);
    // ko's re-draft fails, so its old title must stay stale (never served).
    const redraft = recordingFake({ faults: { draft: ({ locale, path }) => (locale === "ko" && path === "lesson.title" ? null : undefined) } });
    const plan4 = planTranslation({ units: [edited, skill, item, pack], review, variants: lookup(files) });
    expect(plan4.queue).toHaveLength(1);
    expect(plan4.queue[0].work).toEqual(Object.fromEntries(TARGET_LOCALES.map((l) => [l, l === "es" ? ["lesson.title", "lesson.steps[#n2].hints[1]"] : ["lesson.title"]])));
    const out4 = await runTranslation({ mode: "dry-run", plan: plan4, provider: redraft.provider, files, units: editedUnits, now: NOW });
    expect(out4.staleChanges.filter((c) => c.path === "lesson.title")).toHaveLength(9);
    const title = (locale: string) => out4.files.get(locale)!.find((f) => f.domain === "lessons")!.units[nova.unitId].fields["lesson.title"];
    expect(title("es")).toMatchObject({ status: "machine_draft", sourceHash: edited.fields.find((f) => f.path === "lesson.title")!.sourceHash });
    expect(title("ko")).toMatchObject({ status: "stale" });
    expect(out4.failures.map((f) => [f.locale, f.failed])).toEqual([["ko", ["no_output"]]]);
    const why = out4.files.get("es")!.find((f) => f.domain === "lessons")!.units[nova.unitId].fields["lesson.why"];
    expect(why).toEqual(reviewed);
    expect(reviewWrites([...files.values()].flat(), [...out4.files.values()].flat())).toEqual([]);
    expect(out4.summary.cells.find((c) => c.locale === "ko" && c.domain === "lessons")).toMatchObject({ markedStale: 1, failed: 1 });
  });
});

describe("runTranslation stops and refusals", () => {
  const units = [nova, skill, item, pack];
  const byDomain = unitsByDomain(units);
  const plan = planTranslation({ units, review, variants: lookup(NO_FILES) });

  it("stops after --limit units, between units", async () => {
    const out = await runTranslation({ mode: "dry-run", plan, provider: createFakeProvider(), files: NO_FILES, units: byDomain, limitUnits: 2, now: NOW });
    expect(out.summary.totals.units).toBe(2);
    expect(out.summary.stoppedBy).toBe("limit");
    expect(new Set(out.drafts.map((d) => d.unitId))).toEqual(new Set([pack.unitId, item.unitId]));
  });

  it("stops before the next unit once the reported cost reaches --max-cost-cents", async () => {
    const fake = createFakeProvider();
    const costly: TranslationProvider = {
      id: "costly",
      live: false,
      draft: async (r) => ({ ...(await fake.draft(r)), usage: { promptTokens: 10, completionTokens: 5, costCents: 1 } }),
      backTranslate: async (r) => ({ ...(await fake.backTranslate(r)), usage: { promptTokens: 4, completionTokens: 2, costCents: 1 } }),
    };
    const out = await runTranslation({ mode: "dry-run", plan, provider: costly, files: NO_FILES, units: byDomain, maxCostCents: 5, now: NOW });
    expect(out.summary.stoppedBy).toBe("max_cost");
    expect(out.summary.totals.units).toBe(1);
    // The unit that started finished all nine locales.
    expect(new Set(out.drafts.map((d) => d.locale)).size).toBe(9);
    expect(out.summary.totals.costCents).toBeGreaterThanOrEqual(5);
    expect(out.summary.totals.promptTokens).toBeGreaterThan(0);
  });

  it("stops on a refusal every later call would meet, and saves nothing for it", async () => {
    const refusing: TranslationProvider = {
      id: "refusing",
      live: false,
      draft: async () => {
        throw new ProviderUnavailable("provider_unavailable", "gateway answered 429 quota-exhausted", undefined, null, true);
      },
      backTranslate: async () => {
        throw new Error("unreachable");
      },
    };
    const out = await runTranslation({ mode: "dry-run", plan, provider: refusing, files: NO_FILES, units: byDomain, now: NOW });
    expect(out.summary.stoppedBy).toBe("provider_refused");
    expect(out.drafts).toEqual([]);
    expect(new Set(out.failures.map((f) => f.failed[0]))).toEqual(new Set(["provider_unavailable"]));
    expect([...out.files.values()].flat()).toEqual([]);
  });

  it("refuses to start on variant data that does not validate", async () => {
    const bad: VariantFile = {
      schema: CONTENT_VARIANTS_SCHEMA,
      locale: "es",
      domain: "lessons",
      shard: "math",
      units: { [nova.unitId]: { fields: { "lesson.steps[#n2].micSeed": reviewedVariant("tres cuartos", "three fourths is bigger") } } },
    };
    await expect(runTranslation({ mode: "dry-run", plan, provider: createFakeProvider(), files: new Map([["es", [bad]]]), units: byDomain, now: NOW })).rejects.toBeInstanceOf(
      TranslationRunAborted,
    );
  });

  it("chooses a slug shard from the unit's subject", () => {
    expect(defaultShard(nova)).toBe("math");
    expect(defaultShard(item)).toBe("baseline-core.math");
    expect(defaultShard({ domain: "scenes", unitId: "x", subject: null })).toBe("general");
  });
});

describe("run summaries for the coverage report (K-T0)", () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  function summary(mode: "live" | "dry-run", runId: string, costCents: number): TranslationRunSummary {
    const counters = { units: 1, fieldDrafts: 3, passed: 2, failed: 1, markedStale: 0, draftCalls: 1, backTranslationCalls: 1, sourceCharacters: 60, promptTokens: 100, completionTokens: 50, costCents };
    return {
      schema: "aivo.content-variants.translation-run/1",
      runId,
      mode,
      provider: mode === "live" ? "ai-svc-gateway" : "fake",
      startedAt: `2026-11-0${runId.length % 9}T10:00:00.000Z`,
      finishedAt: `2026-11-0${runId.length % 9}T10:05:00.000Z`,
      limits: { units: 1, maxCostCents: null, selfHostedOnly: false },
      stoppedBy: null,
      totals: { ...counters, unitsQueued: 1, skipped: {}, failedByCheck: { numbers: 1 }, reviewWrites: 0 },
      cells: [{ locale: "es", domain: "items", layer: "items", subject: "math", ...counters }],
    };
  }

  it("reads every valid summary, reports bad ones, and aggregates live runs per locale × subject × layer", () => {
    const dataDir = mkdtempSync(join(tmpdir(), "kt2-runs-"));
    dirs.push(dataDir);
    mkdirSync(join(dataDir, "translation-runs"));
    writeFileSync(join(dataDir, "translation-runs", "a.json"), JSON.stringify(summary("live", "run-a", 7)));
    writeFileSync(join(dataDir, "translation-runs", "b.json"), JSON.stringify(summary("live", "run-bb", 5)));
    writeFileSync(join(dataDir, "translation-runs", "c.json"), JSON.stringify(summary("dry-run", "run-ccc", 0)));
    writeFileSync(join(dataDir, "translation-runs", "d.json"), JSON.stringify({ ...summary("live", "run-d", 1), totals: { ...summary("live", "x", 1).totals, reviewWrites: 1 } }));
    writeFileSync(join(dataDir, "translation-runs", "e.json"), "{ not json");
    const { runs, issues } = readTranslationRuns(dataDir);
    expect(runs.map((r) => r.runId)).toEqual(["run-a", "run-bb", "run-ccc"]);
    expect(issues.map((i) => [i.file, i.code])).toEqual([
      ["translation-runs/d.json", "run_summary_shape"],
      ["translation-runs/e.json", "run_summary_unreadable"],
    ]);
    const report = summarizeTranslationRuns(runs);
    expect(report.runs).toBe(2);
    expect(report.totals).toMatchObject({ costCents: 12, fieldDrafts: 6, passed: 4, failed: 2 });
    expect(report.cells).toEqual([{ locale: "es", subject: "math", layer: "items", units: 2, fieldDrafts: 6, passed: 4, failed: 2, markedStale: 0, draftCalls: 2, backTranslationCalls: 2, sourceCharacters: 120, promptTokens: 200, completionTokens: 100, costCents: 12 }]);
    expect(summarizeTranslationRuns(runs, { includeDryRuns: true }).runs).toBe(3);
  });

  it("reads an empty list from the shipped data (no live run has happened)", () => {
    expect(readTranslationRuns()).toEqual({ runs: [], issues: [] });
  });
});
