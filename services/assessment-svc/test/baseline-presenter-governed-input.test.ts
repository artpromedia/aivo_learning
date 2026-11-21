/**
 * DISC-03 / DISC-04 — the optional AI presenter receives the governed access
 * fields, avoid-topics and the ITEM's own metadata; never the answer key in
 * the learner payload, never the enrollment grade as the item grade.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  avoidTopicsFromSignals,
  prepareItemServing,
  presentationAccessPlan,
} from "../src/services/baseline-item-presenter.js";

test("avoid topics: the latest signal per topic wins; a later like lifts an avoid", () => {
  const out = avoidTopicsFromSignals([
    { slug: "spiders", polarity: -1, observedAt: "2026-11-01T00:00:00Z" },
    { slug: "dinosaurs", polarity: -1, observedAt: "2026-10-01T00:00:00Z" },
    { slug: "dinosaurs", polarity: 1, observedAt: "2026-11-02T00:00:00Z" },
    { slug: "trains", polarity: 1, observedAt: "2026-11-03T00:00:00Z" },
  ]);
  assert.deepEqual(out, ["spiders"]);
});

test("presentation access plan carries reduced motion only when governed", () => {
  assert.deepEqual(presentationAccessPlan({ sensory: { reducedMotion: true } }), { motionBudget: "none" });
  assert.equal(presentationAccessPlan({ sensory: { reducedMotion: false } }), null);
  assert.equal(presentationAccessPlan(undefined), null);
});

function fakeSignalsDb(rows: { slug: string; polarity: number; observedAt: Date; source?: string; confidence?: number }[]) {
  const chain = { from: () => chain, where: () => chain, orderBy: () => chain, limit: async () => rows.map((r) => ({ source: "caregiver_intake", confidence: 1, ...r })) };
  return { select: () => chain };
}

test("the ai-svc request carries item grade/standard, access plan and prohibited topics; avoided topics are not themes", async () => {
  process.env.AI_SVC_URL = "http://ai-svc.test";
  process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
  let sent: any = null;
  const fetchImpl = (async (_url: string, init: any) => {
    sent = JSON.parse(init.body);
    return new Response("{}", { status: 503 });
  }) as unknown as typeof fetch;
  const item: any = {
    baseline: { id: "frac-eq-4-01", subjectId: "math", skillId: "math.fractions.equivalence", gradeBand: "4" },
    standardCode: "CCSS.MATH.4.NF.A.1",
    prompt: "Which fraction is equal to 1/2?",
    choices: [
      { id: "a", label: "2/4" },
      { id: "b", label: "1/3" },
    ],
    answerKey: "a",
    surface: "choice",
  };
  const renderItem: any = { servedActivityId: "frac-eq-4-01", prompt: item.prompt, choices: item.choices, surface: "choice", modalities: [], lightReading: false };
  const db = fakeSignalsDb([
    { slug: "building", polarity: 1, observedAt: new Date("2026-11-01T00:00:00Z") },
    { slug: "spiders", polarity: -1, observedAt: new Date("2026-11-01T00:00:00Z") },
  ]);
  const serving = await prepareItemServing(db, {
    mode: "llm_preferred",
    learner: { id: "l-1", tenantId: "t-1", gradeLevel: "6" },
    snapshot: { contentLanguage: "en" } as any,
    item,
    renderItem,
    accessPlan: { motionBudget: "none" },
    fetchImpl,
  });
  assert.ok(sent, "ai-svc was called");
  assert.equal(sent.blueprint.gradeBand, "4", "item grade, not the learner's enrollment grade");
  assert.equal(sent.blueprint.standardCode, "CCSS.MATH.4.NF.A.1");
  assert.equal(sent.learner.gradeBand, "6", "enrollment grade travels only as learner context");
  assert.deepEqual(sent.accessPlan, { motionBudget: "none" });
  assert.deepEqual(sent.prohibitedTopics, ["spiders"]);
  assert.ok(!sent.learner.interests.includes("spiders"));
  // The failed presentation falls back to the reviewed surface, key-free.
  assert.equal(serving.sourceMode, "reviewed_bank_fallback");
  assert.equal(JSON.stringify(serving.payload).includes("answerKey"), false);
});

test("an item with no standard sends an explicit null, never a guessed code", async () => {
  process.env.AI_SVC_URL = "http://ai-svc.test";
  let sent: any = null;
  const fetchImpl = (async (_u: string, init: any) => {
    sent = JSON.parse(init.body);
    return new Response("{}", { status: 503 });
  }) as unknown as typeof fetch;
  const item: any = {
    baseline: { id: "x-1", subjectId: "math", skillId: "s" },
    prompt: "p",
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
    ],
    answerKey: "a",
    surface: "choice",
  };
  await prepareItemServing(fakeSignalsDb([]), {
    mode: "llm_preferred",
    learner: { id: "l-1", gradeLevel: "6" },
    snapshot: { contentLanguage: "en" } as any,
    item,
    renderItem: { servedActivityId: "x-1", prompt: "p", choices: item.choices, surface: "choice", modalities: [], lightReading: false } as any,
    fetchImpl,
  });
  assert.equal(sent.blueprint.standardCode, null);
  assert.equal(sent.blueprint.gradeBand, "unknown");
  assert.equal(sent.accessPlan, undefined);
  assert.equal(sent.prohibitedTopics, undefined);
});
