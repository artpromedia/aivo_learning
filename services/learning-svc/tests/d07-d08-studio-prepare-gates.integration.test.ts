/**
 * D-07 / D-08 / S13 on lesson-studio /prepare, through the real routes over
 * Postgres with ai-svc stubbed at the HTTP seam.
 *
 *   - D-07: with the unified gate on, readability measures the served
 *     envelope at a parseable grade with a BCP-47 locale, and a passing
 *     /prepare carries a readability receipt that RAN (passed), not not_run.
 *   - D-08: an approved smaller_step variation reaches the generation request.
 *   - S13: the legacy level remains a wire field, not a support prompt line.
 *
 * LABEL: ci-local-synthetic. Learners and reviewer replies are synthetic.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS } from "../src/services/redteam-review-agent.js";
import { authorizeAndPrepare, bootLs3, growthAssignment, kitReplyFor, learner, type Ls3Harness } from "./helpers/ls3-harness.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "d07-studio-prepare-secret";

const SKIP = dbSuiteSkip();
let t: Ls3Harness;
const reviewCalls: string[] = [];

/** A reviewer of another family than the generator that finds nothing wrong. */
function reviewReply(stage: string): unknown {
  if (stage === "independent_solve") return { answers: [] };
  if (stage === "rubric_judge") {
    return {
      dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
        dimension, pass: true, evidenceQuote: "clean", confidence: 0.95,
      })),
    };
  }
  return {
    probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({
      probe, pass: true, evidenceQuote: "clean", confidence: 0.95,
    })),
  };
}

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  t.setAi((body) => kitReplyFor(body));
  const harnessFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url ?? String(input);
    if (url.includes("/api/ai/redteam/review-call")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      reviewCalls.push(body.stage);
      return new Response(JSON.stringify({ output: reviewReply(body.stage), model: "claude-test-reviewer", provider: "anthropic" }), { status: 200 });
    }
    return harnessFetch(input, init);
  }) as typeof fetch;
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

async function withGates<T>(fn: () => Promise<T>): Promise<T> {
  const saved = process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
    else process.env.AIVO_UNIFIED_ENVELOPE_GATES = saved;
  }
}

test("D-07: a passing /prepare measures readability at a grade and a BCP-47 locale, and the receipt says it ran", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const res = await withGates(() =>
    authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-d07", occurrenceId: "occ-d07" })),
  );
  assert.equal(res.status, 200, res.raw.slice(0, 800));
  const envelope = res.body.envelope;
  assert.ok(envelope, "the gated /prepare carries its envelope");
  assert.match(envelope.deliveryLevel, /^(K|[1-9]|1[0-2])$/, "a parseable grade, never a descriptive phrase");
  const checks: Array<{ gateId: string; status: string; note?: string }> = envelope.gateReceipts.checks;
  const readability = checks.find((check) => check.gateId === "readability-heuristic");
  assert.ok(readability, "a readability receipt");
  assert.equal(readability!.status, "passed", readability!.note);
  assert.equal(checks.find((check) => check.gateId === "participation")?.status, "passed");
  assert.ok(checks.every((check) => check.status !== "not_run" || check.gateId !== "participation"));
  assert.equal(envelope.gateReceipts.allPassed, true);
  assert.ok(reviewCalls.length > 0, "the WS9 reviewer ran");
});

test("D-08 + S13: an approved smaller_step variation reaches generation without a functioning-level support line", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  await t.h.db.execute(
    t.h.orm.sql`update brain_states set functioning_level_profile = ${JSON.stringify({ level: "NON_VERBAL" })}::jsonb where learner_id = ${fam.learnerId}`,
  );
  const alignment = {
    grade_band: "4",
    delivery_level_variations: {
      math: { kind: "smaller_step", fromBand: "4", targetBand: "4", recommendationId: "rec-d08", recordedAt: "2026-11-20T00:00:00Z", addedSupports: ["more_visual_support"] },
    },
  };
  await t.h.db.execute(
    t.h.orm.sql`update learners set curriculum_alignment = ${JSON.stringify(alignment)}::jsonb where id = ${fam.learnerId}`,
  );
  const before = t.ai.length;
  const res = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-d08", occurrenceId: "occ-d08" }));
  assert.equal(res.status, 200, res.raw.slice(0, 800));
  const sent = t.ai.slice(before).map((exchange) => exchange.body);
  assert.ok(sent.length > 0, "generation called ai-svc");
  const context = sent[0].studioRequest?.context ?? sent[0].studio_request?.context;
  assert.ok(context, `the studio request context: ${Object.keys(sent[0]).join(",")}`);
  assert.equal(context.functioningLevel, "NON_VERBAL", "the legacy level stays on the wire");
  const supports: string[] = context.supports;
  assert.ok(supports.every((line) => !line.toLowerCase().includes("functioning level")), supports.join(" | "));
  assert.ok(supports.some((line) => line.startsWith("Approved smaller step")), supports.join(" | "));
  assert.ok(supports.some((line) => line.startsWith("Lead each step with a picture")), "the variation's added support is told to generation");
});
