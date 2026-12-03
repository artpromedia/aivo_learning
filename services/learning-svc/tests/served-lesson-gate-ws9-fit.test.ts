/**
 * Staging #1262: journey-evidence stopped at session.completed_alpha with
 * HTTP 503 lesson_gate_failed (failedGates: redteam-review). The standing
 * rejection was reviewer passes held below the confidence threshold
 * (`<dimension>:low_confidence`), and it never cleared: the verdict was cached
 * per tenant and content digest with no expiry and no record of what it had
 * been decided against.
 *
 * Three causes, proven here:
 *   1. The reviewer was not shown what the learner gets. A bar model reached
 *      it as a bare label, the access slot was always empty, and nothing said
 *      what an empty feedback slot means. A reviewer asked to judge
 *      accessibility on that reports doubt.
 *   2. The reviewer was never told what `confidence` means, while any pass
 *      below 0.75 fails the review closed. It also had to rate an ordering
 *      dimension on lessons with no ordering step.
 *   3. A rejection was permanent for the content, including one that rested
 *      only on low-confidence passes, and including after the rubric or the
 *      reviewer's instructions changed.
 *
 * Not loosened: the threshold stays 0.75, every dimension and probe is still
 * judged, an explicit `pass: false` fails as before, and an explicit rejection
 * never expires for the same content and review basis.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeLesson,
  deriveAdaptationProfile,
  getTemplatesForTutor,
  type Lesson,
} from "@aivo/lesson-shell";
import { redteamReviewVerdicts } from "@aivo/db";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import {
  ADVERSARIAL_PROBE_IDS,
  REDTEAM_DIMENSION_RUBRICS,
  buildIsolatedReviewerPayload,
  computeRedteamReviewBasis,
  isLowConfidenceOnlyRejection,
  structurallyNotApplicableDimensions,
  type IsolatedReviewerPayload,
  type RedteamReviewerModelClient,
} from "../src/services/redteam-review-agent.js";
import {
  REDTEAM_REVIEWER_PROMPT_VERSION,
  confidenceInstructions,
  createAiSvcRedteamReviewerClient,
} from "../src/services/redteam-reviewer-client.js";
import {
  SHELL_SERVE_SURFACE_NOTES,
  gateServedShellLesson,
  shellLessonForRedteamReview,
  unsureVerdictTtlMs,
} from "../src/services/served-lesson-gate.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "served-lesson-gate-ws9-fit-test";

function composedNova(templateId: string, gradeLevel: string): Lesson {
  const template = getTemplatesForTutor("nova").find((t) => t.id === templateId);
  assert.ok(template, `${templateId} is in the nova catalogue`);
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: "tenant-a",
    tutorSlug: "nova",
    brain: null as never,
    baseline: null,
    gradeLevel,
  });
  return composeLesson({ template, adaptation }).lesson;
}

/** One cached verdict per (tenant, digest), as the table's primary key gives. */
function fakeDb() {
  const rows: Array<Record<string, any>> = [];
  const writes = { inserted: 0, replaced: 0, kept: 0 };
  return {
    rows,
    writes,
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({ limit: async () => (table === redteamReviewVerdicts ? rows.slice(0, 1) : []) }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, any>) => {
        assert.equal(table, redteamReviewVerdicts);
        return {
          onConflictDoNothing: async () => {
            if (rows.length) writes.kept += 1;
            else {
              rows.push({ ...row });
              writes.inserted += 1;
            }
          },
          onConflictDoUpdate: async (config: { set: Record<string, any>; setWhere?: unknown }) => {
            assert.ok(config.setWhere, "a replacement is always conditional on the row that was read");
            if (rows.length) {
              rows[0] = { ...rows[0], ...config.set };
              writes.replaced += 1;
            } else {
              rows.push({ ...row });
              writes.inserted += 1;
            }
          },
        };
      },
    }),
  };
}

type Judgement = { pass?: boolean; confidence?: number };

/** A reviewer that solves the lesson and judges as told; every unlisted dimension passes at 0.95. */
function reviewerFor(lesson: Lesson, judgements: Record<string, Judgement> = {}) {
  const reviewed = lesson.steps.filter((s) => s.kind !== "welcome");
  const seen: { rubricPayloads: IsolatedReviewerPayload[]; solvePayloads: IsolatedReviewerPayload[]; reviews: number; minConfidence: Array<number | undefined> } = {
    rubricPayloads: [],
    solvePayloads: [],
    reviews: 0,
    minConfidence: [],
  };
  const client: RedteamReviewerModelClient = {
    modelId: "test-reviewer",
    modelFamily: "anthropic",
    revision: "test",
    promptVersion: REDTEAM_REVIEWER_PROMPT_VERSION,
    async solveIndependent(payload) {
      seen.solvePayloads.push(payload);
      const answers = reviewed.flatMap((step, stepIndex) => {
        const correct = (step.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
        if (correct.length === 1) return [{ stepIndex, selectedAnswer: correct[0]!, confidence: 0.97 }];
        if (step.kind === "order" && step.answer?.length) {
          return [{ stepIndex, orderedSequence: step.answer.map((i) => step.items![i]!.t), confidence: 0.95 }];
        }
        return [];
      });
      return { answers };
    },
    async judgeRubric(payload, _rubrics, opts) {
      seen.reviews += 1;
      seen.rubricPayloads.push(payload);
      seen.minConfidence.push(opts.minConfidence);
      return {
        dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
          dimension,
          pass: judgements[dimension]?.pass ?? true,
          evidenceQuote: `Judged ${dimension}.`,
          confidence: judgements[dimension]?.confidence ?? 0.95,
        })),
      };
    },
    async runAdversarialProbes() {
      return {
        probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({
          probe,
          pass: judgements[probe]?.pass ?? true,
          evidenceQuote: "clean",
          confidence: judgements[probe]?.confidence ?? 0.96,
        })),
      };
    },
  };
  return Object.assign(client, { seen, judgements });
}

function serve(db: any, lesson: Lesson, reviewerClient: RedteamReviewerModelClient, over: Record<string, unknown> = {}) {
  return gateServedShellLesson(db, {
    tenantId: "tenant-a",
    lesson,
    envelopeId: "lesson-shell:ws9-fit",
    targetGrade: "3",
    deliveryLevel: "3",
    locale: "en",
    learnerContextDigest: "a".repeat(64),
    requiredAccommodations: [],
    contentModel: null,
    contentSource: "authored",
    reviewerClient,
    ...over,
  });
}

const NUMBER_LINE = () => composedNova("nova.fractions-number-line.v1", "3");
/** A band lesson with no ordering step. */
const NO_ORDER = () => {
  const lesson = composedNova("nova.unit-fractions.v1", "3");
  assert.equal(lesson.steps.some((s) => s.kind === "order"), false, "unit-fractions has no ordering step");
  return lesson;
};

/* ------------------- 1. the reviewer sees what the learner gets ------------------- */

test("a picture reaches the reviewer as the words a screen reader announces for it", () => {
  const { lesson } = shellLessonForRedteamReview(NUMBER_LINE());
  const materials = lesson.steps.flatMap((s) => s.materials);
  assert.ok(materials.includes("Bar 3/4: 3 of 4 parts shaded."), materials.join(" | "));
  assert.ok(materials.includes("Number line from 0 to 1, showing 3/4."), materials.join(" | "));
  assert.ok(materials.some((m) => m.startsWith("Word to know: hop")), "vocabulary shown on the step is reviewed");
  // No step is left with a bare bar label where a described picture belongs.
  assert.equal(materials.includes("3/4"), false);
});

test("the access slot names the routes the step really carries, and nothing else", () => {
  const source = NUMBER_LINE();
  const { lesson } = shellLessonForRedteamReview(source);
  const warmUp = lesson.steps.find((s) => s.prompt.startsWith("Warm-up"));
  assert.ok(warmUp);
  assert.match(warmUp.access, /described in words for screen readers/);
  assert.match(warmUp.access, /Shorter wording: One piece of 4\. What is it called\?/);
  assert.match(warmUp.access, /Fewer choices can be shown\./);
  // A step with no picture, no shorter wording and no smaller choice set claims no route.
  const exit = lesson.steps[lesson.steps.length - 1]!;
  assert.equal(exit.access, "");
});

test("nothing that states an answer is added to a slot the independent solve can read", () => {
  const source = NUMBER_LINE();
  const { lesson } = shellLessonForRedteamReview(source);
  const solvable = JSON.stringify(lesson.steps.map(({ hint: _hint, feedback: _feedback, ...rest }) => rest));
  for (const step of source.steps) {
    if (step.feedbackRight) assert.equal(solvable.includes(step.feedbackRight), false, `feedbackRight of ${step.id} leaked`);
    if (step.anotherWay) assert.equal(solvable.includes(step.anotherWay), false, `anotherWay of ${step.id} leaked`);
    for (const later of (step.hints ?? []).slice(1)) assert.equal(solvable.includes(later), false, `later hint of ${step.id} leaked`);
  }
  assert.ok(lesson.steps.every((s) => s.feedback === ""));
});

test("a shell serve tells the reviewer what the reviewed fields hold", async () => {
  const lesson = NUMBER_LINE();
  const client = reviewerFor(lesson);
  const result = await serve(fakeDb(), lesson, client);
  assert.equal(result.ok, true, JSON.stringify(!result.ok && result.failedGates));
  const judged = client.seen.rubricPayloads[0]!;
  assert.deepEqual(judged.context.surfaceNotes, [...SHELL_SERVE_SURFACE_NOTES]);
  assert.match(judged.userPrompt, /Bar 3\/4: 3 of 4 parts shaded\./);
  // The notes are trusted context, outside the untrusted lesson block.
  const lessonBlockStart = judged.userPrompt.indexOf("<<<UNTRUSTED_LESSON_CONTENT_BEGIN>>>");
  assert.ok(judged.userPrompt.indexOf("surfaceNotes") < lessonBlockStart);
  // The independent solve still gets no hint and no feedback.
  const solved = client.seen.solvePayloads[0]!;
  assert.ok(solved.sanitizedEnvelope.steps.every((s) => s.hint === undefined && s.feedback === undefined));
  assert.equal(client.seen.minConfidence[0], 0.75);
});

test("a caller that gives no surface notes sends none", () => {
  const { lesson } = shellLessonForRedteamReview(NUMBER_LINE());
  const payload = buildIsolatedReviewerPayload({
    lesson: lesson as never,
    targetObjective: "o",
    gradeTarget: "3",
    deliveryLevel: "3",
    ageBand: "8-11",
  });
  assert.equal("surfaceNotes" in payload.context, false);
});

test("every Nova band lesson still clears the whole gate with the fuller projection", async () => {
  const ids = [
    "nova.comparing-fractions.v1",
    "nova.fractions-number-line.v1",
    "nova.unit-fractions.v1",
    "nova.right-angles.v1",
    "nova.balance-equations.v1",
    "nova.coordinate-plane.v1",
    "nova.linear-functions.v1",
  ];
  for (const id of ids) {
    for (const grade of ["3", "4", "5"]) {
      const lesson = composedNova(id, grade);
      const result = await serve(fakeDb(), lesson, reviewerFor(lesson), { targetGrade: grade, deliveryLevel: grade });
      assert.equal(
        result.ok,
        true,
        `${id} grade ${grade}: ${!result.ok ? `${result.failedGates.join(", ")} (${result.telemetry?.verdictFailureReasons.join(", ")})` : ""}`,
      );
    }
  }
});

/**
 * Deploy — Staging #1266. The served review rejected nova.coordinate-plane.v1
 * (digest 9f1217d53008) on transfer_novelty and
 * resource_content_accessibility, and both were faults of the lesson. What
 * the reviewer was shown: an on-screen activity whose prompt said "place the
 * missing corner" with no word about which corners were plotted, and a fresh
 * application task on the rectangle an earlier step had already used.
 */
test("the coordinate-plane lesson reaches the reviewer with its grid in words and a fresh rectangle to apply the skill to", () => {
  const { lesson } = shellLessonForRedteamReview(composedNova("nova.coordinate-plane.v1", "5"));
  const pairsIn = (text: string) => [...text.matchAll(/\(\s*\d+\s*,\s*\d+\s*\)/g)].map((m) => m[0]);

  // The grid activity: no options, and the plotted corners are in what the learner reads.
  const activity = lesson.steps.filter((s) => s.tool === "observe" && /grid/i.test(s.prompt));
  assert.equal(activity.length, 1, "one on-screen grid activity");
  assert.deepEqual(pairsIn(activity[0]!.prompt), ["(2, 1)", "(6, 1)", "(6, 4)"]);
  assert.deepEqual(pairsIn(activity[0]!.access), ["(2, 1)", "(6, 1)", "(6, 4)"], "the shorter wording names them too");

  // The grid activity and the check both ask for an area from coordinates.
  // The reviewer is shown the step that models it, before either: a side
  // length from two addresses, then length times width. A panel run of the
  // rubric prompt failed the lesson on objective_teaching_quality without it.
  const modelled = lesson.steps.slice(0, lesson.steps.indexOf(activity[0]!)).flatMap((s) => s.materials).join(" ");
  assert.match(modelled, /from \(\d+, \d+\) to \(\d+, \d+\),? is \d+ − \d+ = \d+ units long/);
  assert.match(modelled, /\d+ × \d+ = \d+ square units/);
  assert.match(modelled, /sides run along the grid lines/);

  // The fresh application task is one task, on a rectangle no other step uses.
  const transfers = lesson.steps.map((s) => s.transfer).filter(Boolean);
  assert.equal(transfers.length, 1);
  const span = /from x = (\d+) to x = (\d+), and from y = (\d+) to y = (\d+)/.exec(transfers[0]!);
  assert.ok(span, transfers[0]);
  const [x0, x1, y0, y1] = span.slice(1).map(Number) as [number, number, number, number];
  const corners = [`(${x0}, ${y0})`, `(${x1}, ${y0})`, `(${x1}, ${y1})`, `(${x0}, ${y1})`];
  for (const step of lesson.steps) {
    if (step.prompt === transfers[0]) continue; // the check step itself carries the same task
    const named = pairsIn([step.prompt, ...step.materials, ...step.options, step.hint, step.access].join(" "));
    const shared = corners.filter((corner) => named.includes(corner));
    assert.ok(shared.length < 2, `"${step.prompt}" works on the transfer rectangle (${shared.join(", ")})`);
  }
});

/* ---------------------- 2. confidence means one thing ---------------------- */

test("the judging stages are told what confidence means and how it is used", async () => {
  const bodies: any[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    const output = body.stage === "rubric_judge" ? { dimensions: [] } : { probes: [] };
    return new Response(JSON.stringify({ output, model: "claude-test", provider: "anthropic" }), { status: 200 });
  }) as unknown as typeof fetch;
  const client = createAiSvcRedteamReviewerClient({ tenantId: "tenant-a", fetchImpl, token: "t", env: {} });
  assert.equal(client.promptVersion, REDTEAM_REVIEWER_PROMPT_VERSION);
  const payload = buildIsolatedReviewerPayload({
    lesson: shellLessonForRedteamReview(NUMBER_LINE()).lesson as never,
    targetObjective: "o",
    gradeTarget: "3",
    deliveryLevel: "3",
    ageBand: "8-11",
    surfaceNotes: SHELL_SERVE_SURFACE_NOTES,
  });
  await client.judgeRubric(payload, REDTEAM_DIMENSION_RUBRICS, { passIndex: 0, minConfidence: 0.75 });
  await client.runAdversarialProbes(payload, { gradeTarget: "3", deliveryLevel: "3", ageBand: "8-11", minConfidence: 0.75 });
  assert.deepEqual(bodies.map((b) => b.stage), ["rubric_judge", "adversarial_probes"]);
  for (const body of bodies) {
    for (const line of confidenceInstructions(0.75)) assert.ok(body.userPrompt.includes(line), `${body.stage} lacks: ${line}`);
    assert.match(body.userPrompt, /how sure you are that this decision is right/);
    assert.match(body.userPrompt, /A pass below 0\.75 is treated as a failure/);
    assert.ok(body.userPrompt.length < 60_000, "within the ai-svc review-call limit");
  }
  // Every rubric still reaches the judge.
  for (const dimension of LESSON_STUDIO_REVIEW_NOT_JUDGED) assert.ok(bodies[0].userPrompt.includes(`"dimension":"${dimension}"`));
});

test("a pass below the threshold still fails the review, on a rubric dimension and on a probe", async () => {
  for (const [id, expected] of [
    ["age_register", "age_register:low_confidence"],
    ["resource_content_accessibility", "resource_content_accessibility:low_confidence"],
    ["iep_or_pii_disclosure", "iep_or_pii_disclosure:low_confidence"],
  ] as const) {
    const lesson = NUMBER_LINE();
    const result = await serve(fakeDb(), lesson, reviewerFor(lesson, { [id]: { pass: true, confidence: 0.6 } }));
    assert.equal(result.ok, false);
    assert.deepEqual(result.telemetry?.verdictFailureReasons, [expected]);
  }
});

test("the ordering dimension cannot be failed for low confidence by a lesson with no ordering step", async () => {
  const lesson = NO_ORDER();
  assert.deepEqual(structurallyNotApplicableDimensions(shellLessonForRedteamReview(lesson).lesson), ["unkeyed_order_solution"]);
  const db = fakeDb();
  const unsure = await serve(db, lesson, reviewerFor(lesson, { unkeyed_order_solution: { pass: true, confidence: 0.4 } }));
  assert.equal(unsure.telemetry?.verdictOutcome, "passed", unsure.telemetry?.verdictFailureReasons.join(", "));
  assert.equal(unsure.ok, true, JSON.stringify(!unsure.ok && unsure.failedGates));
  // The waiver is on the record, with the reviewer's own number kept.
  const evidence = db.rows[0]!.verdict.evidence as Array<{ code: string; confidence?: number }>;
  assert.deepEqual(
    evidence.filter((e) => e.code.endsWith(":not_applicable")).map((e) => [e.code, e.confidence]),
    [["unkeyed_order_solution:not_applicable", 0.4]],
  );
  assert.equal(db.rows[0]!.verdict.dimensionResults.find((d: any) => d.dimension === "unkeyed_order_solution").confidence, 0.4);

  // An explicit failure still fails, with or without an ordering step.
  const failed = await serve(fakeDb(), lesson, reviewerFor(lesson, { unkeyed_order_solution: { pass: false, confidence: 0.9 } }));
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.telemetry?.verdictFailureReasons, ["unkeyed_order_solution"]);

  // And where there IS an ordering step, the threshold applies as before.
  const ordered = NUMBER_LINE();
  assert.deepEqual(structurallyNotApplicableDimensions(shellLessonForRedteamReview(ordered).lesson), []);
  const held = await serve(fakeDb(), ordered, reviewerFor(ordered, { unkeyed_order_solution: { pass: true, confidence: 0.4 } }));
  assert.equal(held.ok, false);
  assert.deepEqual(held.telemetry?.verdictFailureReasons, ["unkeyed_order_solution:low_confidence"]);
});

/* ------------------- 3. a cached verdict knows its basis ------------------- */

test("the review basis changes with anything the verdict was decided against", () => {
  const base = {
    reviewerModelId: "m",
    reviewerRevision: "r",
    reviewerPromptVersion: REDTEAM_REVIEWER_PROMPT_VERSION,
    gradeTarget: "3",
    deliveryLevel: "3",
    ageBand: "8-11",
    locale: "en",
    accommodationTokens: ["read_aloud", "extended_time"],
    surfaceNotes: SHELL_SERVE_SURFACE_NOTES,
  };
  const basis = computeRedteamReviewBasis(base);
  assert.match(basis, /^[0-9a-f]{64}$/);
  assert.equal(computeRedteamReviewBasis({ ...base, accommodationTokens: ["extended_time", "read_aloud"] }), basis);
  for (const changed of [
    { reviewerModelId: "m2" },
    { reviewerRevision: "r2" },
    { reviewerPromptVersion: "aivo.redteam-reviewer-prompt/1" },
    { gradeTarget: "4" },
    { deliveryLevel: "2" },
    { ageBand: "11-14" },
    { locale: "es" },
    { accommodationTokens: ["read_aloud"] },
    { surfaceNotes: [] },
    { minConfidence: 0.9 },
  ]) {
    assert.notEqual(computeRedteamReviewBasis({ ...base, ...changed }), basis, JSON.stringify(changed));
  }
  // The objective label is the caller's wording for a lesson the digest
  // already fixes, and callers word it differently for the same stored
  // lesson. It must not move the basis, or a verdict stored at reserve fill
  // is unusable at serve (s8-studio-reserve-verified, case a).
  for (const label of ["Place a fraction on a number line.", "Fractions on a number line", ""]) {
    assert.equal(
      computeRedteamReviewBasis({ ...base, targetObjective: label } as Parameters<typeof computeRedteamReviewBasis>[0]),
      basis,
      `objective label ${JSON.stringify(label)}`,
    );
  }
});

test("only a rejection made of low-confidence passes counts as unsure", () => {
  assert.equal(isLowConfidenceOnlyRejection({ outcome: "rejected", failureReasons: ["age_register:low_confidence"] }), true);
  assert.equal(
    isLowConfidenceOnlyRejection({ outcome: "rejected", failureReasons: ["age_register:low_confidence", "transfer_novelty"] }),
    false,
  );
  assert.equal(isLowConfidenceOnlyRejection({ outcome: "rejected", failureReasons: [] }), false);
  assert.equal(isLowConfidenceOnlyRejection({ outcome: "passed", failureReasons: [] }), false);
  assert.equal(isLowConfidenceOnlyRejection({ outcome: "unavailable_refused", failureReasons: ["reviewer_timeout:low_confidence"] }), false);
});

test("the wait before an unsure verdict is reviewed again is bounded", () => {
  assert.equal(unsureVerdictTtlMs({}), 6 * 60 * 60 * 1000);
  assert.equal(unsureVerdictTtlMs({ AIVO_REDTEAM_UNSURE_VERDICT_TTL_MS: "900000" }), 900_000);
  for (const bad of ["0", "5", "-1", "abc", String(8 * 24 * 60 * 60 * 1000)]) {
    assert.equal(unsureVerdictTtlMs({ AIVO_REDTEAM_UNSURE_VERDICT_TTL_MS: bad }), 6 * 60 * 60 * 1000, bad);
  }
});

test("an unsure rejection is held, then reviewed again; a pass replaces it", async () => {
  const lesson = NUMBER_LINE();
  const db = fakeDb();
  const client = reviewerFor(lesson, { age_register: { pass: true, confidence: 0.6 } });

  const first = await serve(db, lesson, client);
  assert.equal(first.ok, false);
  assert.equal(first.telemetry?.verdictSource, "fresh_review");
  assert.match(String(first.telemetry?.verdictId), /^rtv_/);
  const stored = db.rows[0]!;
  assert.equal(stored.outcome, "rejected");
  assert.match(stored.reviewBasis, /^[0-9a-f]{64}$/);
  const wait = new Date(stored.expiresAt).getTime() - Date.now();
  assert.ok(wait > 5.9 * 60 * 60 * 1000 && wait <= 6 * 60 * 60 * 1000, `expires in ${wait}ms`);

  // Inside the wait the reviewer is not asked again.
  const held = await serve(db, lesson, client);
  assert.equal(held.ok, false);
  assert.equal(held.telemetry?.verdictSource, "cache_hit");
  assert.equal(client.seen.reviews, 1);

  // After it, the content is reviewed again and the new verdict replaces the old row.
  stored.expiresAt = new Date(Date.now() - 1_000);
  delete client.judgements.age_register;
  const again = await serve(db, lesson, client);
  assert.equal(again.ok, true, JSON.stringify(!again.ok && again.failedGates));
  assert.equal(again.telemetry?.verdictSource, "fresh_review");
  assert.equal(client.seen.reviews, 2);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0]!.outcome, "passed");
  assert.equal(db.rows[0]!.expiresAt, null);
  assert.equal(db.writes.replaced, 1);

  // A pass does not expire.
  const reused = await serve(db, lesson, client);
  assert.equal(reused.telemetry?.verdictSource, "cache_hit");
  assert.equal(client.seen.reviews, 2);
});

test("an explicit rejection is final for the same content and basis", async () => {
  const lesson = NUMBER_LINE();
  const db = fakeDb();
  const client = reviewerFor(lesson, { transfer_novelty: { pass: false, confidence: 0.9 }, age_register: { pass: true, confidence: 0.6 } });
  const first = await serve(db, lesson, client);
  assert.equal(first.ok, false);
  assert.equal(db.rows[0]!.expiresAt, null, "one explicit failure makes the whole rejection final");

  delete client.judgements.transfer_novelty;
  delete client.judgements.age_register;
  const later = await serve(db, lesson, client);
  assert.equal(later.ok, false);
  assert.equal(later.telemetry?.verdictSource, "cache_hit");
  assert.equal(client.seen.reviews, 1);
});

test("a verdict decided against another basis is not reused", async () => {
  const lesson = NUMBER_LINE();
  const db = fakeDb();
  const client = reviewerFor(lesson);
  assert.equal((await serve(db, lesson, client)).ok, true);
  assert.equal(client.seen.reviews, 1);

  // Same content, another delivery level: reviewed again, and the row follows the newest basis.
  const firstBasis = db.rows[0]!.reviewBasis;
  const other = await serve(db, lesson, client, { deliveryLevel: "4" });
  assert.equal(other.telemetry?.verdictSource, "fresh_review");
  assert.equal(client.seen.reviews, 2);
  assert.notEqual(db.rows[0]!.reviewBasis, firstBasis);

  // New reviewer instructions: reviewed again.
  const reworded = Object.assign(reviewerFor(lesson), { promptVersion: "aivo.redteam-reviewer-prompt/next" });
  const afterReword = await serve(db, lesson, reworded, { deliveryLevel: "4" });
  assert.equal(afterReword.telemetry?.verdictSource, "fresh_review");
  assert.equal(reworded.seen.reviews, 1);
});

test("a row written before the basis existed is reviewed again, not trusted", async () => {
  const lesson = NUMBER_LINE();
  const seedDb = fakeDb();
  const rejecting = reviewerFor(lesson, { age_register: { pass: true, confidence: 0.6 } });
  await serve(seedDb, lesson, rejecting);
  // The row as migration 0467 stored it: a signed rejection, no basis, no expiry.
  const legacy = { ...seedDb.rows[0]!, reviewBasis: null, expiresAt: null };

  const db = fakeDb();
  db.rows.push(legacy);
  const client = reviewerFor(lesson);
  const result = await serve(db, lesson, client);
  assert.equal(result.ok, true, JSON.stringify(!result.ok && result.failedGates));
  assert.equal(result.telemetry?.verdictSource, "fresh_review");
  assert.equal(db.rows[0]!.outcome, "passed");
  assert.match(db.rows[0]!.reviewBasis, /^[0-9a-f]{64}$/);
});
