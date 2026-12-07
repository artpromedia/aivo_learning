/**
 * IX02 — THE LEARNING LOOP, end to end against REAL services.
 *
 * The product promise as ten serial arrows, each one a named test that FAILS
 * when its link is missing — never a mocked envelope, never a seeded shortcut
 * where a real HTTP contract exists:
 *
 *   provision grade-5 learner → deterministic baseline places each subject
 *   (reading below grade, math at grade, science below grade) → the hub's per-tutor
 *   readiness → Sage serves a below-grade BOUND lesson labelled honestly →
 *   completion writes GRAPH-keyed mastery evidence + server-computed XP
 *   (engagement-svc) → sustained bound completions produce a "Raise delivery
 *   level" recommendation (learning-svc outbox → recommendation-svc) → the
 *   parent approves it → the next Sage lesson serves one band higher → the
 *   progress read shows the move → Pixel's first lesson is a placement probe
 *   that writes a coding level (source placement_probe).
 *
 * Stack: the golden-journey baseline stack + engagement-svc (BX04) + a LOCAL
 * ai-svc double (fake generator, model id "aivo-educore") under
 * AIVO_LESSON_SCRIPT_MODE=llm_preferred. The lane REFUSES to run with any
 * hosted-model configuration present (mirrors evals/cli.ts
 * hostedModelConfigError) — this walk proves the self-hosted path only.
 *
 * Delivery policy: AIVO_DELIVERY_POLICY=1, matching the approved profile's
 * operational policy (Discovery implementation contract §5.2). Policy 2
 * remains shadow-only pending product and psychometric sign-off.
 *
 * Run:  pnpm e2e:learning-loop   (from the repo root)
 */
import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  startBaselineStack,
  seedTenant,
  seedUser,
  seedLearner,
  seedPremiumPlan,
  INTERNAL_SERVICE_TOKEN,
  type BaselineStack,
  type SeededUser,
} from "../utils/baseline-stack/client";

const STACK_ENABLED = process.env.E2E_LEARNING_LOOP_STACK === "1";

/** Mirrors services/learning-svc/evals/cli.ts HOSTED_MODEL_ENV_VARS. */
const HOSTED_MODEL_ENV_VARS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
] as const;

const OUT_DIR =
  process.env.LEARNING_LOOP_OUTPUT_DIR ?? path.join(__dirname, "..", "learning-loop", "output");

let stack: BaselineStack;

interface HttpResult {
  status: number;
  json: any;
}

async function http(
  method: string,
  url: string,
  opts: { token?: string; serviceToken?: string; headers?: Record<string, string>; body?: unknown } = {},
): Promise<HttpResult> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.serviceToken ? { "x-service-token": opts.serviceToken } : {}),
      ...(opts.headers ?? {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

const A = () => stack.assessmentUrl;
const L = () => stack.learningUrl!;
const R = () => stack.recommendationUrl!;

async function sidecar(route: string, body: unknown): Promise<any> {
  const res = await fetch(`${stack.sidecarUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`sidecar ${route} failed (${res.status}): ${JSON.stringify(json)}`);
  return json;
}

/** One PNG per test: the asserted payload rendered to a simple page. */
async function snap(page: Page, name: string, title: string, payload: unknown): Promise<void> {
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const body = escape(JSON.stringify(payload, null, 2));
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>
       body { font-family: ui-monospace, Menlo, monospace; margin: 24px; background: #0f172a; color: #e2e8f0; }
       h1 { font-size: 16px; color: #7dd3fc; } pre { font-size: 11px; white-space: pre-wrap; }
     </style></head><body><h1>${escape(title)}</h1><pre>${body}</pre></body></html>`,
  );
  await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: true });
}

// ── shared family (ONE learner walks the whole loop) ────────────────────────

interface Family {
  tenantId: string;
  parent: SeededUser;
  parentToken: string;
  learnerId: string;
}

let fam: Family;
/** Session prepared in step 4, completed in step 5. */
let sageSessionId: string;
/** The raise recommendation found in step 6, approved in step 7. */
let raiseRecommendationId: string;
/** Reading's measured below-grade band from step 2 (3 or 4 — see the
 *  policy note on what the engine can reach) and the band the approved
 *  raise moves it to. */
let readingBand: string;
let raisedBand: string;

const bandNum = (b: string | null | undefined) => (b === "K" ? 0 : Number.parseInt(String(b ?? ""), 10));

// ── deterministic baseline steering ─────────────────────────────────────────
//
// The v2 bank is authored on the grade ladder b = (grade − 4) · 0.55. The
// responder answers each subject's items correctly iff the ITEM sits at or
// below the subject's difficulty threshold. Operational bands use policy 1.
// Answer keys come from the server-held bank via the sidecar (never the wire).
// Supported retests use the same threshold rather than automatic success.
const LADDER_STEP = 0.55;
const LADDER_ANCHOR = 4;
const targetB = (grade: number) => (grade - LADDER_ANCHOR) * LADDER_STEP + 0.01;

interface BankItem {
  subject: string;
  answerKey: string;
  irtA: number;
  irtB: number;
  irtC: number;
  gradeBand: string | null;
}

async function bankItems(): Promise<Map<string, BankItem>> {
  const rows = await stack.sql<{
    item_key: string;
    subject: string;
    answer_key: string;
    irt_a: number;
    irt_b: number;
    irt_c: number;
    grade_band: string | null;
  }>(
    `SELECT i.item_key, i.subject, i.answer_key, i.irt_a, i.irt_b, i.irt_c, i.grade_band
       FROM assessment_bank_items i
       JOIN assessment_bank_versions v ON v.id = i.bank_version_id
      WHERE v.bank_id = 'baseline-core'
      ORDER BY v.version`,
  );
  const map = new Map<string, BankItem>();
  for (const r of rows) {
    map.set(r.item_key, {
      subject: r.subject,
      answerKey: r.answer_key,
      irtA: Number(r.irt_a),
      irtB: Number(r.irt_b),
      irtC: Number(r.irt_c),
      gradeBand: r.grade_band,
    });
  }
  return map;
}

function wrongChoice(item: any, answerKey: string): string {
  const other = (item.choices as Array<{ id: string }>).find((c) => c.id !== answerKey);
  return other?.id ?? answerKey;
}

/** Per-subject correctness thresholds: answer an item correctly iff its
 *  authored difficulty b sits at or below the subject's threshold.
 *  -Infinity = everything wrong; +Infinity = everything right. */
type AnswerPolicy = Record<string, number>;

/** Grade 5 has authored inventory for both the below-grade lesson and its
 *  approved one-band raise. The exposure seed varies the item sequence, so
 *  every answer here is a function of the ITEM alone, never of the order it
 *  was served in: reading/science stay all-wrong, math is all-right, and
 *  writing is steered with the engine's SGD replay toward theta 0.55.
 *  This exercises the loop without inventing qualified grade-6 inventory.
 *
 *  Math at grade (band 5) needs the math theta at or above policy 1's top
 *  boundary (0.4). Math used to be steered toward 0.55 too; with only the
 *  engine's 4-5 counted math items, the steering's wrong answers sometimes
 *  ended at 0.39 and the baseline placed math at band 4 (CI: "math placed at
 *  {deliveryBand:"4",itemsSeen:4|5}", deferred item T2). All-right math
 *  cannot end below its first correct step, and the check in step 2 proves
 *  band 5 for every ordered draw of four items from the learner's math pool. */
const LANE_POLICY: AnswerPolicy = {
  reading: Number.NEGATIVE_INFINITY,
  science: Number.NEGATIVE_INFINITY,
  math: Number.POSITIVE_INFINITY,
  social_studies: Number.POSITIVE_INFINITY,
  sel: Number.POSITIVE_INFINITY,
};

/** Subjects steered against the engine's SGD replay instead of a threshold. */
const STEERED_TARGET_THETA: Record<string, number> = {
  // Sage's subject is the UMBRELLA "Reading & Writing": the planner binds it
  // at the LOWER of the reading and writing bands (BX02 item 8, pedagogy
  // resolveGradeTargets). Writing is steered above reading so the umbrella band
  // IS the reading band and the reading raise (steps 6-8) moves what Sage
  // serves and the parent-approved reading raise moves the served band.
  writing: targetB(5) - 0.01,
};

function answerIsCorrect(policy: AnswerPolicy, subject: string, irtB: number): boolean {
  const threshold = policy[subject] ?? Number.POSITIVE_INFINITY;
  return irtB <= threshold;
}

/**
 * Order-independence check for the math answers (deferred item T2): replay
 * the engine's own per-subject SGD (packages/adaptive-baseline, seed 0 as in
 * subject-measurement.ts SUBJECT_ESTIMATE_SEED) over EVERY ordered draw of
 * 4 to 6 items from the math pool a grade-5 learner can be served, answering
 * each with the lane's policy, and return the lowest final theta.
 *
 * The pool mirrors legacy selection in assessment-bank-db.ts
 * (buildBaselineSnapshotFromDb): items within GRADE_WINDOW (3) of the grade,
 * nearest grade first then itemKey, and each learner's 6 items rotated
 * inside the nearest 12 — so any draw the exposure seed makes comes from
 * these 12. Four is the engine's per-subject floor of counted items (BX02).
 */
async function lowestMathTheta(keys: Map<string, BankItem>, policy: AnswerPolicy = LANE_POLICY): Promise<number> {
  const repoRoot = path.resolve(__dirname, "..", "..");
  const { replaySgd } = await import(
    pathToFileURL(path.join(repoRoot, "packages/adaptive-baseline/src/kernel.ts")).href
  );
  // The responder below answers a steered subject by the running SGD theta,
  // i.e. by serving order; math must be answered by the item alone.
  expect(Object.keys(STEERED_TARGET_THETA), "math is answered per item, never steered by serving order").not.toContain("math");
  expect(policy.math, "the lane's math answer policy").toBe(Number.POSITIVE_INFINITY);
  const grade = (band: string | null) => (band === "K" ? 0 : Number.parseInt(String(band ?? ""), 10));
  const pool = [...keys.entries()]
    .filter(([, it]) => it.subject === "math" && Math.abs(grade(it.gradeBand) - 5) <= 3)
    .sort(([ka, a], [kb, b]) => Math.abs(grade(a.gradeBand) - 5) - Math.abs(grade(b.gradeBand) - 5) || ka.localeCompare(kb))
    .slice(0, 12);
  expect(pool.length, "the grade-5 math pool").toBeGreaterThanOrEqual(6);
  let lowest = Number.POSITIVE_INFINITY;
  const walk = (draw: Array<[string, BankItem]>, used: Set<string>) => {
    if (draw.length >= 4) {
      const theta = replaySgd(
        draw.map(([id, it]) => ({
          item: { id, skillId: "math", difficulty: it.irtB, discrimination: it.irtA, guessing: it.irtC, modalities: [], lightReading: false },
          correct: answerIsCorrect(policy, "math", it.irtB),
        })) as never,
        { priorTheta: 0 },
      ).theta as number;
      lowest = Math.min(lowest, theta);
    }
    if (draw.length === 6) return;
    for (const entry of pool) {
      if (used.has(entry[0])) continue;
      used.add(entry[0]);
      draw.push(entry);
      walk(draw, used);
      draw.pop();
      used.delete(entry[0]);
    }
  };
  walk([], new Set());
  return lowest;
}

async function runSteeredBaseline(
  learnerId: string,
  token: string,
  keys: Map<string, BankItem>,
  policy: AnswerPolicy = LANE_POLICY,
): Promise<{ sessionId: string; finalize: any }> {
  const start = await http("POST", `${A()}/api/baseline/${learnerId}/start`, { token, body: {} });
  expect(start.status, JSON.stringify(start.json).slice(0, 500)).toBe(200);
  const sessionId = start.json.sessionId as string;
  let item = start.json.item;
  let done = start.json.done as boolean;
  let guard = 0;
  const steeredPairs = new Map<string, Array<{ itemKey: string; correct: boolean }>>();
  while (!done && item && guard++ < 500) {
    const known = keys.get(item.servedActivityId);
    expect(known, `bank key for served item ${item.servedActivityId}`).toBeTruthy();
    const supported = item.support != null;
    const steerTarget = STEERED_TARGET_THETA[known!.subject];
    let correct: boolean;
    if (supported) {
      // Supported success can raise the approved instructional frontier.
      // Do not fabricate grade-level success for this below-grade learner.
      correct = known!.irtB <= (steerTarget ?? policy[known!.subject] ?? Number.POSITIVE_INFINITY);
    } else if (steerTarget !== undefined) {
      // Greedy steering with the engine's own estimator: answer whichever
      // way lands the subject's SGD θ closer to the target band point.
      const pairs = steeredPairs.get(known!.subject) ?? [];
      const probe = await sidecar("/baseline-sgd-theta", {
        pairs,
        nextItemKey: item.servedActivityId,
      });
      correct =
        Math.abs(probe.thetaIfCorrect - steerTarget) <= Math.abs(probe.thetaIfWrong - steerTarget);
      pairs.push({ itemKey: item.servedActivityId, correct });
      steeredPairs.set(known!.subject, pairs);
    } else {
      correct = answerIsCorrect(policy, known!.subject, known!.irtB);
    }
    const answer = correct ? known!.answerKey : wrongChoice(item, known!.answerKey);
    const r = await http("POST", `${A()}/api/baseline/${learnerId}/respond`, {
      token,
      body: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: answer,
        responseTimeMs: 1100,
        ...(supported ? { supported: true } : {}),
      },
    });
    expect(r.status, JSON.stringify(r.json).slice(0, 500)).toBe(200);
    item = r.json.item;
    done = r.json.done;
  }
  const finalize = await http("POST", `${A()}/api/baseline/${learnerId}/finalize`, {
    token,
    body: { sessionId },
  });
  expect(finalize.status, JSON.stringify(finalize.json).slice(0, 800)).toBe(200);
  return { sessionId, finalize: finalize.json };
}

// ── lesson walking (server-held answer key via the sidecar; A06 keeps it off
// the wire) ─────────────────────────────────────────────────────────────────

async function walkLessonToCompletion(sessionId: string, token: string): Promise<any> {
  for (let guard = 0; guard < 120; guard++) {
    const state = await sidecar("/lesson-shell-state", { sessionId });
    if (state.completedAt || state.stepIndex >= state.stepCount) break;
    const r = await http("POST", `${L()}/api/learning/lesson-shell/${sessionId}/answer`, {
      token,
      body: {
        stepId: state.step.id,
        response: state.answer,
        hintsUsed: 0,
        inputMode: "tap",
        clientEventId: `loop-${sessionId}-${state.step.id}-${guard}`,
      },
    });
    expect(r.status, `answer ${state.step.id}: ${JSON.stringify(r.json).slice(0, 400)}`).toBe(200);
  }
  const done = await http("POST", `${L()}/api/learning/lesson-shell/${sessionId}/complete`, {
    token,
    body: {},
  });
  expect(done.status, JSON.stringify(done.json).slice(0, 800)).toBe(200);
  expect(done.json.status).toBe("COMPLETED");
  return done.json;
}

async function prepareSage(startFresh: boolean): Promise<HttpResult> {
  return http("POST", `${L()}/api/learning/lesson-shell/prepare`, {
    token: fam.parentToken,
    body: { learnerId: fam.learnerId, tutorSlug: "sage", mode: "lesson", ...(startFresh ? { startFresh: true } : {}) },
  });
}

/** Latest adaptive plan row for the learner (the serve's persisted truth). */
async function latestPlan(): Promise<any> {
  const rows = await stack.sql<any>(
    `SELECT target_standard, instruction_contract, reading_demand, content_source, profile_revision_id
       FROM adaptive_lesson_plans
      WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [fam.learnerId],
  );
  expect(rows.length).toBe(1);
  const plan = rows[0];
  plan.target = typeof plan.target_standard === "string" ? JSON.parse(plan.target_standard) : plan.target_standard;
  const contract =
    typeof plan.instruction_contract === "string"
      ? JSON.parse(plan.instruction_contract)
      : plan.instruction_contract;
  // The operational band the serve was bound to (instruction contract's
  // curriculum.deliveryLevel — the CurriculumTarget itself never carries it).
  plan.deliveryLevel = contract?.curriculum?.deliveryLevel ?? null;
  plan.contractTargetGrade = contract?.curriculum?.targetGrade ?? null;
  return plan;
}

async function placements(): Promise<any> {
  const res = await http("GET", `${A()}/api/baseline/${fam.learnerId}/placements`, {
    token: fam.parentToken,
  });
  expect(res.status, JSON.stringify(res.json).slice(0, 500)).toBe(200);
  return res.json;
}

const placementOf = (view: any, subjectKey: string) =>
  (view.placements as any[]).find((p) => p.subjectKey === subjectKey);

// ─────────────────────────────────────────────────────────────────────────────

test.describe("the learning loop — real services, one family", () => {
  test.describe.configure({ mode: "serial" });

  test.skip(
    !STACK_ENABLED,
    "real-service learning-loop spec — run via `pnpm e2e:learning-loop` (playwright.learning-loop.config.ts)",
  );

  test.beforeAll(async () => {
    test.setTimeout(480_000);
    // Generated-content honesty gate (mirrors evals/cli.ts
    // hostedModelConfigError): the lane proves the SELF-HOSTED serving path;
    // a hosted-model key anywhere in the environment would make this run
    // mislabelled evidence, so it fails before the stack boots.
    const hosted = HOSTED_MODEL_ENV_VARS.filter((k) => (process.env[k] ?? "").trim() !== "");
    expect(hosted, `hosted-model configuration present: ${hosted.join(", ")} — unset before running the learning loop`).toEqual([]);

    mkdirSync(OUT_DIR, { recursive: true });
    stack = await startBaselineStack({
      goldenJourney: true,
      engagement: true,
      aiStub: true,
      extraEnv: {
        E2E_BANK: "v2",
        // Match the approved Discovery profile; policy 2 is shadow-only.
        AIVO_DELIVERY_POLICY: "1",
        // BX03: generation on, authored templates still preferred when bound;
        // the launcher's local ai-svc double (model "aivo-educore") serves
        // any generated cell. No hosted model is reachable from this stack.
        AIVO_LESSON_SCRIPT_MODE: "llm_preferred",
      },
    });
  });

  test.afterAll(async () => {
    if (stack) await stack.stop();
  });

  // ── 1 ──────────────────────────────────────────────────────────────────────
  test("a parent provisions a grade-5 learner", async ({ page }) => {
    test.setTimeout(120_000);
    const tenantId = await seedTenant(stack, "learning-loop-e2e");
    const parent = await seedUser(stack, tenantId, "PARENT", "Loop Parent");
    const learnerId = await seedLearner(stack, tenantId, parent.id, "Loop Learner", "5");
    await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
    const parentToken = await stack.signJwt({ sub: parent.id, role: "PARENT", tenantId, email: parent.email });
    fam = { tenantId, parent, parentToken, learnerId };

    // Guardian child-data-collection consent in the shared dgov ledger — the
    // brain clone worker's consent gate reads this exact table.
    const consent = await http("POST", `${stack.dgovUrl}/api/data-governance/internal/consents`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: {
        subjectId: learnerId,
        consentTypes: ["child_data_collection"],
        granted: true,
        tenantId,
        actorId: parent.id,
        actorRole: "parent",
        source: "learning_loop_onboarding",
      },
    });
    expect([200, 201], JSON.stringify(consent.json)).toContain(consent.status);

    // The parent's own instrument through the real route.
    const pa = await http("POST", `${A()}/api/assessments/parent`, {
      token: parentToken,
      body: {
        learnerId,
        communicationMode: "verbal",
        deviceInteraction: "independent",
        responseMethod: "touch_select",
      },
    });
    expect(pa.status, JSON.stringify(pa.json)).toBe(200);

    // Readiness over the real contract: the baseline may start.
    const readiness = await http("GET", `${A()}/api/assessments/baseline/${learnerId}/readiness`, {
      token: parentToken,
    });
    expect(readiness.status).toBe(200);
    expect(readiness.json.canStart, JSON.stringify(readiness.json.blockers)).toBe(true);

    const learnerRows = await stack.sql<{ grade_level: string }>(
      `SELECT grade_level FROM learners WHERE id = $1`,
      [learnerId],
    );
    expect(learnerRows[0].grade_level).toBe("5");

    await snap(page, "01-provision", "A parent provisions a grade-5 learner", {
      tenantId,
      learnerId,
      gradeLevel: learnerRows[0].grade_level,
      readiness: { canStart: readiness.json.canStart },
    });
  });

  // ── 2 ──────────────────────────────────────────────────────────────────────
  test("baseline places reading below grade, math at grade, science below grade", async ({ page }) => {
    test.setTimeout(240_000);
    const keys = await bankItems();
    // The math answers decide the band whatever order the exposure seed
    // serves the items in: policy 1 places at grade from theta >= 0.4.
    const lowestMath = await lowestMathTheta(keys);
    expect(lowestMath, "the lowest math theta over every serving order of the pool").toBeGreaterThanOrEqual(0.4);
    const run = await runSteeredBaseline(fam.learnerId, fam.parentToken, keys);
    expect(run.finalize.adaptiveProfileVersion).toBeGreaterThanOrEqual(1);

    // Post-placement plumbing over the SAME seams production runs: the
    // assessment outbox drains to brain-svc, one synchronous clone-worker
    // pass builds the brain, the guardian-approved state unlocks lessons.
    const drain = await stack.drainAssessmentOutbox();
    expect(drain.delivered).toBeGreaterThan(0);
    const pass = await http("POST", `${stack.brainUrl}/api/brain/internal/clone-jobs/run-pass`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: {},
    });
    expect(pass.status, JSON.stringify(pass.json)).toBe(200);
    expect(pass.json.stats.claimed, JSON.stringify(pass.json)).toBeGreaterThan(0);
    const approve = await http("POST", `${stack.brainUrl}/api/brain/${fam.learnerId}/approve`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: { consent_given: true, rai_acknowledged: true, consent_version: "e2e-loop-1" },
    });
    expect(approve.status, JSON.stringify(approve.json)).toBe(200);

    // The placement table the family UI reads (BX02 item 4).
    const view = await placements();
    const reading = placementOf(view, "reading");
    const math = placementOf(view, "math");
    const science = placementOf(view, "science");
    const coding = placementOf(view, "coding");

    expect(view.gradeBand).toBe("5");
    expect(["sufficient", "provisional"]).toContain(reading.status);
    // The operational policy is enrollment-relative. Keep the below-grade
    // promise without activating the unapproved ladder-policy cutover.
    readingBand = String(reading.deliveryBand);
    expect(bandNum(readingBand), `reading placed at ${JSON.stringify(reading)}`).toBeGreaterThanOrEqual(2);
    expect(bandNum(readingBand), `reading placed at ${JSON.stringify(reading)}`).toBeLessThan(5);
    expect(["sufficient", "provisional"]).toContain(math.status);
    expect(math.deliveryBand, `math placed at ${JSON.stringify(math)}`).toBe("5");
    // The order-independence check above assumes the engine's subject-balance
    // floor of four administered math items; itemsSeen counts at least those.
    expect(math.itemsSeen, `math placed at ${JSON.stringify(math)}`).toBeGreaterThanOrEqual(4);
    expect(bandNum(readingBand)).toBeLessThan(bandNum(String(math.deliveryBand)));
    raisedBand = String(bandNum(readingBand) + 1);
    // The umbrella rule, pinned: Sage serves "Reading & Writing" at the LOWER
    // of the two measured bands, so writing must sit at or
    // above reading for the reading band to be the band Sage serves and the
    // reading raise to move it.
    const writing = placementOf(view, "writing");
    expect(["sufficient", "provisional"]).toContain(writing.status);
    expect(bandNum(String(writing.deliveryBand)), `writing placed at ${JSON.stringify(writing)} must not undercut reading ${readingBand}`).toBeGreaterThanOrEqual(bandNum(readingBand));

    // REALITY (recorded deviation from the brief's "science insufficient"):
    // the v2 bank holds 50 science items and the engine's per-subject floor
    // (BX02) guarantees >= 4 counted science responses, so a v2 baseline can
    // never finalize science as "insufficient_items" — it is PLACED, from an
    // all-wrong answer script, at a below-grade band. The honest promise this
    // lane holds is: science measured, below grade.
    expect(["sufficient", "provisional"]).toContain(science.status);
    expect(science.itemsSeen).toBeGreaterThanOrEqual(4);
    expect(Number(science.deliveryBand === "K" ? 0 : science.deliveryBand)).toBeLessThan(5);

    // Coding has NO items in the v2 bank: honestly not measured — the Pixel
    // placement probe's precondition (asserted again in step 10).
    expect(coding.status, JSON.stringify(coding)).toBe("not_measured");

    await snap(page, "02-baseline-placements", "Baseline placements (grade-5 learner, v2 bank, delivery-policy/1)", view);
  });

  // ── 3 ──────────────────────────────────────────────────────────────────────
  test("the hub shows per-tutor readiness", async ({ page }) => {
    const res = await http("GET", `${L()}/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`, {
      token: fam.parentToken,
    });
    expect(res.status, JSON.stringify(res.json).slice(0, 500)).toBe(200);
    const readiness = res.json.readiness as Record<string, { readiness: string; deliveryBand: string | null }>;
    expect(readiness, "per-learner readiness map").toBeTruthy();
    expect(Object.keys(readiness).length, JSON.stringify(Object.keys(readiness))).toBe(14);
    expect(["ready", "practice_only"], `sage: ${JSON.stringify(readiness.sage)}`).toContain(readiness.sage.readiness);
    expect(["ready", "practice_only"], `nova: ${JSON.stringify(readiness.nova)}`).toContain(readiness.nova.readiness);
    expect(readiness.pixel.readiness, `pixel: ${JSON.stringify(readiness.pixel)}`).not.toBe("none");
    // The hub speaks the measured bands, not the enrolled grade.
    expect(readiness.sage.deliveryBand).toBe(readingBand);
    expect(readiness.nova.deliveryBand).toBe("5");

    await snap(page, "03-tutor-readiness", "Hub per-tutor readiness (14 tutors)", readiness);
  });

  // ── 4 ──────────────────────────────────────────────────────────────────────
  test("Sage serves a below-grade bound lesson labelled as such", async ({ page }) => {
    test.setTimeout(120_000);
    const prepare = await prepareSage(false);
    expect(prepare.status, JSON.stringify(prepare.json).slice(0, 800)).toBe(200);
    expect(["ready", "resume"]).toContain(prepare.json.status);
    sageSessionId = prepare.json.sessionId as string;

    const plan = await latestPlan();
    // The plan keeps the grade-5 goal and serves at the measured below-grade
    // band (the instruction contract's operational delivery band).
    expect(String(plan.target.targetGrade ?? plan.target.grade ?? "")).toBe("5");
    expect(String(plan.deliveryLevel ?? ""), JSON.stringify({ contractDelivery: plan.deliveryLevel, readingDemand: plan.reading_demand })).toBe(readingBand);
    // Reading demand also honors the approved revision's reading access
    // level; it must remain below enrollment, not erase the measured gap.
    const demand = plan.reading_demand === "K" ? 0 : Number.parseInt(String(plan.reading_demand), 10);
    expect(demand, `reading_demand=${plan.reading_demand}`).toBeLessThan(5);

    // The label is honest: a bound serve claims the objective (target/bridge);
    // an unbound serve says practice and claims no standard. Assert what the
    // real serve did and record which on the screenshot.
    const goal = prepare.json.lessonGoal;
    expect(goal, "lessonGoal on a planned serve").toBeTruthy();
    expect(["objective", "practice"]).toContain(goal.kind);
    if (goal.kind === "objective") {
      expect(["target", "bridge"]).toContain(goal.role);
    }

    // The served lesson's own band sits inside the widened below-grade range
    // (B23/C2 grade guard) — never above the enrolled grade. An authored
    // template carries its band in the registry; a generated (gen-*) script
    // is leveled by the contract instead and carries none.
    const state = await sidecar("/lesson-shell-state", { sessionId: sageSessionId });
    if (!String(state.templateId ?? "").startsWith("gen-")) {
      expect(state.lessonGradeBand, `served lesson gradeBand (template ${state.templateId})`).toBeTruthy();
      const span = String(state.lessonGradeBand);
      const lo = span.split("-")[0];
      const loNum = lo === "K" ? 0 : Number.parseInt(lo, 10);
      expect(loNum, `served band ${span} starts at or below the enrolled grade`).toBeLessThanOrEqual(5);
    }

    await snap(page, "04-sage-bound-lesson", "Sage serves a below-grade bound lesson (measured band, grade-5 goal)", {
      status: prepare.json.status,
      sessionId: sageSessionId,
      lessonGoal: goal,
      servedLesson: {
        title: state.lessonTitle,
        gradeBand: state.lessonGradeBand,
        templateId: state.templateId,
        servedRole: state.servedRole,
        graphSkillIds: state.graphSkillIds,
      },
      plan: { targetGrade: plan.target.targetGrade, deliveryLevel: plan.deliveryLevel, readingDemand: plan.reading_demand, contentSource: plan.content_source },
    });
  });

  // ── 5 ──────────────────────────────────────────────────────────────────────
  test("completion records graph-skill evidence and server XP", async ({ page }) => {
    test.setTimeout(180_000);
    const completion = await walkLessonToCompletion(sageSessionId, fam.parentToken);

    // Graph-keyed mastery evidence (BX01): every masteryAfter key is a REAL
    // skill-graph id for Sage's subjects — never a display code.
    const rows = await stack.sql<{ mastery_after: Record<string, number> }>(
      `SELECT mastery_after FROM lesson_sessions WHERE id = $1`,
      [sageSessionId],
    );
    const masteryAfter = rows[0].mastery_after ?? {};
    const keys = Object.keys(masteryAfter);
    expect(keys.length, JSON.stringify(masteryAfter)).toBeGreaterThan(0);
    const reading = await sidecar("/graph-skill-ids", { subject: "reading" });
    const writing = await sidecar("/graph-skill-ids", { subject: "writing" });
    const graphIds = new Set<string>([...reading.ids, ...writing.ids]);
    for (const key of keys) {
      expect(graphIds.has(key), `masteryAfter key "${key}" is a real graph skill id`).toBe(true);
    }

    // Server-computed XP (BX04): engagement-svc owns the award. The durable
    // proof is the xp_events row keyed by this session; the synchronous echo
    // (rewards block) is asserted when it landed.
    const xp = await stack.sql<{ xp_amount: number; event_type: string }>(
      `SELECT xp_amount, event_type FROM xp_events WHERE source_session_id = $1 AND learner_id = $2`,
      [sageSessionId, fam.learnerId],
    );
    expect(xp.length, "one xp_events row per completed session").toBe(1);
    expect(Number(xp[0].xp_amount)).toBeGreaterThan(0);
    if (completion.rewards) {
      expect(Number(completion.rewards.xpAwarded)).toBe(Number(xp[0].xp_amount));
    }

    await snap(page, "05-completion-evidence-xp", "Completion: graph-keyed mastery + server-computed XP", {
      sessionId: sageSessionId,
      masteryAfter,
      xpEvent: xp[0],
      rewards: completion.rewards ?? null,
      summary: completion.summary,
    });
  });

  // ── 6 ──────────────────────────────────────────────────────────────────────
  test("sustained bound completions produce a Raise delivery level recommendation", async ({ page }) => {
    test.setTimeout(480_000);
    // REALITY (recorded deviation from the brief's "three completions"): the
    // upward rule needs >= 3 distinct skills whose CURRENT durable evidence
    // (lesson_sessions.masteryAfter) sits at >= 65%. A learner this baseline
    // placed from an all-wrong reading script starts the subject near 0%
    // mastery, and one perfect lesson moves the durable estimate by at most
    // +15 points (masteryScale caps a session's gain), so the first sessions
    // record masteryAfter BELOW the snapshot floor — honest evidence, not a
    // raise yet. The loop therefore walks the real mastery ramp: fresh Sage
    // lessons (the sequencer rotates skills; the brain fold raises the start
    // level between sessions) until three skills qualify and the candidate
    // appears — every hop over the same production seams, just more of them.
    // OBSERVED on this stack (run of 2026-10-25, after the per-skill carry-
    // over fix in learning-svc): the sequencer rotates FOUR Sage skills; each
    // visit adds the 15-point session cap to that skill's own prior; two of
    // the four start from the brain-folded subject mean (~44), two from ~1.
    // Per-session masteryAfter therefore reads 16,16,59,59,32,32,75,75,48,48,
    // 91,91,64,64,100,100,80 — the THIRD skill clears 65 on the 17th
    // completion (16 passes of this loop). RAMP_CAP leaves one spare
    // rotation. It is a hard ceiling, not a retry: if the ramp never
    // qualifies three skills the step FAILS with the diagnostic line below.
    const RAMP_CAP = 20;
    const findRaise = async (): Promise<{ raise: any; recs: any[] }> => {
      const list = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=PENDING`, {
        token: fam.parentToken,
      });
      expect(list.status, JSON.stringify(list.json).slice(0, 500)).toBe(200);
      const recs = list.json.recommendations as any[];
      const raise = recs.find(
        (r) =>
          r.type === "delivery_level_change" &&
          /raise delivery level/i.test(String(r.title)) &&
          (r.proposedValue?.subjectKey ?? r.proposedValue?.subjectId) === "reading",
      );
      return { raise, recs };
    };

    let raise: any = null;
    let recs: any[] = [];
    let completions = 1; // the step-5 session
    let drain: any = null;
    for (let i = 0; i < RAMP_CAP && !raise; i++) {
      const prep = await prepareSage(true);
      expect(prep.status, JSON.stringify(prep.json).slice(0, 600)).toBe(200);
      expect(["ready", "resume"]).toContain(prep.json.status);
      await walkLessonToCompletion(prep.json.sessionId, fam.parentToken);
      completions += 1;
      // The REAL evidence seam: learning-svc's transactional outbox rows are
      // delivered (service-authenticated) to recommendation-svc's candidates
      // route AND brain-svc's owner-command inbox (the mastery fold that
      // raises the next session's start level) — the same deliverer the
      // production drain worker runs. The in-app fleet-safe cron may win the
      // race for some rows; the assertion is on the recommendation.
      drain = await sidecar("/drain-learning-outbox", {});
      ({ raise, recs } = await findRaise());
    }
    if (!raise) {
      // ONE compact diagnostic line (evidence, never the verdict): every
      // completed session's durable masteryAfter — the upward rule's snapshot
      // peers need >= 65 — and how many mastery-signal batches actually left
      // learning-svc's outbox for recommendation-svc.
      const sessions = await stack.sql<any>(
        `SELECT mastery_after FROM lesson_sessions
          WHERE learner_id = $1 AND status = 'COMPLETED' ORDER BY completed_at`,
        [fam.learnerId],
      );
      const batches = await stack.sql<{ n: number }>(
        `SELECT count(*)::int AS n FROM adaptive_event_outbox
          WHERE learner_id = $1 AND event_type = 'learning.mastery_signals' AND status = 'delivered'`,
        [fam.learnerId],
      );
      console.log(
        `[learning-loop] raise not found after ${completions} completions; masteryAfter per session = ` +
          JSON.stringify(sessions.map((r) => r.mastery_after ?? null)) +
          `; mastery_signals batches delivered = ${batches[0]?.n ?? 0}`,
      );
    }
    expect(raise, `raise-delivery candidate among ${JSON.stringify(recs.map((r) => ({ type: r.type, title: r.title })))}`).toBeTruthy();
    expect(String(raise.proposedValue.from)).toBe(readingBand);
    expect(String(raise.proposedValue.to)).toBe(raisedBand);
    expect(raise.parentSummary).toBeTruthy();
    raiseRecommendationId = raise.id as string;

    await snap(page, "06-raise-recommendation", "Sustained bound completions → Raise delivery level (reading, one band up)", {
      completions,
      drain,
      recommendation: {
        id: raise.id,
        type: raise.type,
        title: raise.title,
        currentValue: raise.currentValue,
        proposedValue: raise.proposedValue,
        evidenceSufficiency: raise.evidenceSufficiency,
        parentSummary: raise.parentSummary,
      },
    });
  });

  // ── 7 ──────────────────────────────────────────────────────────────────────
  test("the parent approves it", async ({ page }) => {
    test.setTimeout(120_000);
    const accept = await http("POST", `${R()}/api/recommendations/${raiseRecommendationId}/accept`, {
      token: fam.parentToken,
      body: {},
    });
    expect(accept.status, JSON.stringify(accept.json).slice(0, 800)).toBe(200);
    // DV5 and the progression safeguards (06d522d42): a raise carries a
    // brain_states effect, so the recommendation stays APPLYING and the
    // placement stays pending until the brain owner accepts the command.
    expect(["APPLYING", "APPLIED"]).toContain(accept.json.recommendation.status);
    const readLevels = async () => {
      const rows = await stack.sql<{ curriculum_alignment: any }>(
        `SELECT curriculum_alignment FROM learners WHERE id = $1`,
        [fam.learnerId],
      );
      return rows[0].curriculum_alignment?.delivery_levels ?? {};
    };
    // The hub (learners row) does not run ahead of the brain: before the
    // drain it still shows the old band, so hub and plan agree. This closes
    // the IX02 finding (run of 2026-10-25: hub 4, next plan still 3).
    const levelsBeforeDrain = await readLevels();
    expect(String(levelsBeforeDrain.reading), "learners row raised before the brain owner accepted").not.toBe(raisedBand);

    // CC-08: brain-svc OWNS brain_states, so the approved effect reaches it
    // as a typed owner command through recommendation-svc's outbox — the
    // drain worker production runs, here on demand through the sidecar.
    // learning-svc's planner binds the BRAIN's alignment first
    // (routes/lesson-shell.ts), so step 8 serves the raised band only once
    // this lands.
    const drain = await sidecar("/drain-recommendation-outbox", {});
    expect(drain.delivered, JSON.stringify(drain)).toBeGreaterThanOrEqual(1);
    const applied = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=APPLIED`, {
      token: fam.parentToken,
    });
    expect(applied.status).toBe(200);
    expect(
      (applied.json.recommendations as any[]).some((r) => r.id === raiseRecommendationId),
      `accepted raise not APPLIED after the outbox drain: ${JSON.stringify(drain)}`,
    ).toBe(true);

    // The confirmed placement is now on the learner's live alignment.
    const levels = await readLevels();
    expect(String(levels.reading), `learners alignment after the owner command: ${JSON.stringify(levels)}`).toBe(raisedBand);
    const brainRows = await stack.sql<{ curriculum_alignment: any }>(
      `SELECT curriculum_alignment FROM brain_states WHERE learner_id = $1 ORDER BY version DESC LIMIT 1`,
      [fam.learnerId],
    );
    const brainLevels = brainRows[0]?.curriculum_alignment?.delivery_levels ?? {};
    expect(String(brainLevels.reading), `brain_states alignment after the owner command: ${JSON.stringify(brainLevels)}`).toBe(raisedBand);

    await snap(page, "07-parent-approval", "Parent approves the raise (reading delivery level moves up one band)", {
      recommendationId: raiseRecommendationId,
      status: accept.json.recommendation.status,
      deliveryLevels: levels,
      brainDeliveryLevels: brainLevels,
      drain,
    });
  });

  // ── 8 ──────────────────────────────────────────────────────────────────────
  test("the next Sage lesson is one band higher", async ({ page }) => {
    test.setTimeout(120_000);
    const prepare = await prepareSage(true);
    expect(prepare.status, JSON.stringify(prepare.json).slice(0, 600)).toBe(200);
    expect(["ready", "resume"]).toContain(prepare.json.status);

    const plan = await latestPlan();
    expect(String(plan.target.targetGrade ?? plan.target.grade ?? "")).toBe("5");
    expect(String(plan.deliveryLevel ?? ""), JSON.stringify({ contractDelivery: plan.deliveryLevel, readingDemand: plan.reading_demand })).toBe(raisedBand);

    await snap(page, "08-next-lesson-raised-band", "The next Sage lesson serves one band higher", {
      sessionId: prepare.json.sessionId,
      lessonGoal: prepare.json.lessonGoal,
      plan: { targetGrade: plan.target.targetGrade, deliveryLevel: plan.deliveryLevel, readingDemand: plan.reading_demand },
    });
  });

  // ── 9 ──────────────────────────────────────────────────────────────────────
  test("the learner's path shows the move", async ({ page }) => {
    const res = await http(
      "GET",
      `${L()}/api/learning/learners/${fam.learnerId}/progress-to-grade-level`,
      { token: fam.parentToken },
    );
    expect(res.status, JSON.stringify(res.json).slice(0, 500)).toBe(200);
    const reading = res.json.subjects?.reading;
    expect(reading, JSON.stringify(res.json.subjects ? Object.keys(res.json.subjects) : res.json)).toBeTruthy();
    expect(reading.gradeBand).toBe("5");
    expect(reading.deliveryLevel).toBe(raisedBand);
    expect(reading.gapBands).toBe(5 - bandNum(raisedBand));
    expect(reading.caughtUp).toBe(false);
    expect(typeof reading.skillsToGrade).toBe("number");
    // The three completions left real graph-skill evidence on the path.
    expect(reading.distinctSkills).toBeGreaterThanOrEqual(3);

    await snap(page, "09-progress-path", "Progress to grade level shows the move (reading raised, target 5)", res.json);
  });

  // ── 10 ─────────────────────────────────────────────────────────────────────
  test("Pixel's first lesson is a placement probe that writes a coding level", async ({ page }) => {
    test.setTimeout(240_000);
    const prepare = await http("POST", `${L()}/api/learning/lesson-shell/prepare`, {
      token: fam.parentToken,
      body: { learnerId: fam.learnerId, tutorSlug: "pixel", mode: "lesson" },
    });
    expect(prepare.status, JSON.stringify(prepare.json).slice(0, 800)).toBe(200);
    expect(["ready", "resume"]).toContain(prepare.json.status);
    const sessionId = prepare.json.sessionId as string;

    // The serve is labelled a probe on the wire (BX02 item 5).
    expect(prepare.json.placementProbe, JSON.stringify(prepare.json).slice(0, 400)).toBeTruthy();
    expect(prepare.json.placementProbe.subjectKey).toBe("coding");
    expect(prepare.json.placementProbe.reason).toBe("not_measured");
    if (prepare.json.lessonGoal) {
      expect(prepare.json.lessonGoal.kind).toBe("probe");
    }

    const completion = await walkLessonToCompletion(sessionId, fam.parentToken);
    expect(completion.status).toBe("COMPLETED");

    const rows = await stack.sql<{ curriculum_alignment: any }>(
      `SELECT curriculum_alignment FROM learners WHERE id = $1`,
      [fam.learnerId],
    );
    const alignment = rows[0].curriculum_alignment ?? {};
    const pendingCoding = alignment.placement_probe_pending?.coding;
    const band = pendingCoding?.band ?? alignment.delivery_levels?.coding;
    expect(typeof band, `coding band proposed/written: ${JSON.stringify(alignment)}`).toBe("string");
    if (pendingCoding) {
      // J4 / D2: placement probe records placement_probe_pending[subject] and
      // enqueues a parent-consent recommendation; the band itself only flips to
      // provisional/placement_probe once an approver accepts.
      expect(pendingCoding.sessionId, `pending probe session: ${JSON.stringify(alignment)}`).toBe(sessionId);
      expect(alignment.delivery_levels_status?.coding, `unapproved status stays not_measured: ${JSON.stringify(alignment)}`).toBe("not_measured");
    } else {
      expect(alignment.delivery_levels_status?.coding, `alignment after the probe: ${JSON.stringify(alignment)}`).toBe("provisional");
      expect(alignment.delivery_levels_source_by_subject?.coding, `alignment after the probe: ${JSON.stringify(alignment)}`).toBe("placement_probe");
    }

    await snap(page, "10-pixel-placement-probe", "Pixel probe proposes the coding starting band for consent (J4/D2)", {
      placementProbe: prepare.json.placementProbe,
      lessonGoal: prepare.json.lessonGoal ?? null,
      codingBand: band,
      pending: pendingCoding ?? null,
      status: alignment.delivery_levels_status?.coding,
      source: alignment.delivery_levels_source_by_subject?.coding ?? null,
    });
  });
});
