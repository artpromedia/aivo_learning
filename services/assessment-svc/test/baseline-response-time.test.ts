/**
 * Response times on the discovery run, end to end through the real routes
 * against Postgres.
 *
 * /respond took `responseTimeMs` (and `telemetry.foregroundExposureMs`) as
 * any number. The run state kept the value as sent, the finalize took the
 * median of the correct answers' times and wrote it to
 * `learner_profiles.processing_speed_ms`, an integer column. A fractional
 * time (2345.678) failed that insert with 22P02 and a time beyond a 32-bit
 * integer (Date.now() minus an unset "shown at") with 22003, on every
 * attempt: the run stayed awaiting finalization and /start kept returning
 * it, so the learner had no way forward.
 *
 * Pinned guarantees:
 *   - an answer is never refused for its response time. The time is recorded
 *     as a whole number of milliseconds, and a value that is not a usable
 *     timing (beyond the bound, negative, not finite) is recorded as "no
 *     timing" exactly like an answer sent without one;
 *   - a run answered with such times finalizes, and the stored statistic is
 *     the whole-millisecond median;
 *   - a run that ALREADY holds such times in its state (recorded before
 *     answers were normalised, and failing its finalize since) finalizes on
 *     the next attempt, by the route and by the reconciliation worker.
 *
 * Skips without a database on ordinary runs (FAILS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); needs the reviewed v2 bank imported
 * (pnpm assessment:bank:import:v2), like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { MAX_RESPONSE_TIME_MS } from "@aivo/adaptive-baseline";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  createBaselineRunFixture,
  type BaselineRunFixture,
  type RespondBody,
  type RunItem,
  type StartBody,
} from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/** Date.now() minus a "shown at" that was never set: far beyond a 32-bit integer. */
const UNSET_CLOCK_MS = 1794777218327;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Response-time Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

interface StoredResponse {
  itemId: string;
  correct: boolean;
  responseTimeMs: number;
  skipped?: boolean;
}

function isStoredResponse(value: unknown): value is StoredResponse {
  const v = value as Record<string, unknown> | null;
  return !!v && typeof v === "object" && typeof v.itemId === "string" && typeof v.correct === "boolean" && "responseTimeMs" in v;
}

/** Depth-first walk over a persisted run state. */
function walk(state: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (Array.isArray(state)) for (const entry of state) walk(entry, visit);
  else if (state && typeof state === "object") {
    visit(state as Record<string, unknown>);
    for (const entry of Object.values(state)) walk(entry, visit);
  }
}

/** The scored-run answer records in a persisted run state (the ones the profile reads). */
function storedResponses(state: unknown): StoredResponse[] {
  const out: StoredResponse[] = [];
  walk(state, (node) => {
    if (isStoredResponse(node)) out.push(node);
  });
  return out;
}

/** Every recorded response time in a run state: scored answers and supported-retest attempts. */
function storedTimes(state: unknown): unknown[] {
  const out: unknown[] = [];
  walk(state, (node) => {
    if ("responseTimeMs" in node) out.push(node.responseTimeMs);
  });
  return out;
}

/** Start a run and answer every item, each answer carrying `timing(i)` merged into the payload. */
async function runWithTimings(
  learnerId: string,
  timing: (index: number, item: RunItem) => Record<string, unknown>,
): Promise<{ sessionId: string }> {
  const res = await fx.start(learnerId, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  const started = res.json() as StartBody;
  let item = started.item;
  let answered = 0;
  while (item && answered < 300) {
    const payload = { ...fx.answerPayload(started.sessionId, item), ...timing(answered, item) };
    const answer = await fx.respond(learnerId, fx.parentToken, payload);
    assert.equal(answer.statusCode, 200, `an answer is never refused for its response time: ${answer.body}`);
    const body = answer.json() as RespondBody;
    answered += 1;
    item = body.done ? null : body.item;
  }
  assert.equal((await fx.session(started.sessionId)).status, "awaiting_finalization");
  return { sessionId: started.sessionId };
}

const profileOf = async (learnerId: string) => {
  const [row] = await fx.rows<{ processing_speed_ms: number }>(
    sql`SELECT processing_speed_ms FROM learner_profiles WHERE learner_id = ${learnerId}`,
  );
  return row;
};

/** The median the profile reports: correct answers with a positive time. */
function expectedMedian(responses: StoredResponse[]): number {
  const times = responses
    .filter((r) => !r.skipped && r.correct && r.responseTimeMs > 0)
    .map((r) => r.responseTimeMs)
    .sort((a, b) => a - b);
  if (times.length === 0) return 0;
  return times.length % 2 === 1
    ? times[(times.length - 1) / 2]
    : Math.round((times[times.length / 2 - 1] + times[times.length / 2]) / 2);
}

/**
 * A run answered to its last item in which at least one answer was scored
 * correct. The profile's median reads correct answers only, and the fixture
 * always picks the first choice, so a run with no correct answer (rare, but
 * possible) is set aside and another learner is run.
 */
async function awaitingRunWithACorrectAnswer(): Promise<{ learnerId: string; sessionId: string }> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { learnerId } = await fx.seedLearner();
    const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
    const responses = storedResponses((await fx.session(sessionId)).state);
    if (responses.some((r) => !r.skipped && r.correct)) return { learnerId, sessionId };
  }
  throw new Error("four runs in a row had no correct answer");
}

/**
 * Rewrite the times a run's state holds, the way a run answered before the
 * fix holds them: the first correct answer gets `time`, every other correct
 * answer loses its timing, so the median is `time` whatever the count.
 */
async function storeLegacyTime(sessionId: string, time: number): Promise<void> {
  const row = await fx.session(sessionId);
  const state = row.state as unknown;
  storedResponses(state)
    .filter((r) => !r.skipped && r.correct)
    .forEach((r, i) => {
      r.responseTimeMs = i === 0 ? time : 0;
    });
  await fx.db.execute(
    sql`UPDATE adaptive_baseline_sessions SET state = ${JSON.stringify(state)}::jsonb WHERE id = ${sessionId}`,
  );
  assert.ok(storedTimes((await fx.session(sessionId)).state).includes(time), "the state now holds the legacy time");
}

test("a fractional response time is recorded as whole milliseconds and the run finalizes", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await runWithTimings(learnerId, (i) => ({ responseTimeMs: 2345.678 + i }));

  const state = (await fx.session(sessionId)).state;
  const times = storedTimes(state);
  assert.ok(times.length > 0);
  for (const ms of times) {
    assert.ok(Number.isInteger(ms), `stored time ${ms} is a whole number of milliseconds`);
  }
  assert.ok(times.includes(2346), "2345.678 was rounded, not dropped");
  const responses = storedResponses(state);

  const finalize = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(finalize.statusCode, 200, finalize.body);
  assert.equal((await fx.session(sessionId)).status, "completed");
  assert.equal((await profileOf(learnerId)).processing_speed_ms, expectedMedian(responses));
});

test("a response time beyond the bound is not recorded as a timing, in either field, and the run finalizes", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  // Alternate the two fields a client can send the time in, and the two
  // out-of-range shapes: beyond a 32-bit integer, and just past the bound.
  const { sessionId } = await runWithTimings(learnerId, (i) =>
    i % 3 === 0
      ? { responseTimeMs: UNSET_CLOCK_MS }
      : i % 3 === 1
        ? { responseTimeMs: 2147483648, telemetry: { foregroundExposureMs: UNSET_CLOCK_MS } }
        : { responseTimeMs: MAX_RESPONSE_TIME_MS + 1 },
  );

  // A scored answer without a timing is stored with 0; a supported-retest
  // attempt without one stores no time at all.
  for (const ms of storedTimes((await fx.session(sessionId)).state)) {
    assert.equal(ms, 0, `an unusable time is stored as no timing, not as ${ms}`);
  }

  const finalize = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(finalize.statusCode, 200, finalize.body);
  assert.equal((await fx.session(sessionId)).status, "completed");
  assert.equal((await profileOf(learnerId)).processing_speed_ms, 0, "no timing was observed");
});

test("an unusable foreground time falls back to a usable responseTimeMs", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const res = await fx.start(learnerId, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  const started = res.json() as StartBody;
  assert.ok(started.item);

  const answer = await fx.respond(learnerId, fx.parentToken, {
    ...fx.answerPayload(started.sessionId, started.item),
    responseTimeMs: 1500.4,
    telemetry: { foregroundExposureMs: UNSET_CLOCK_MS },
  });
  assert.equal(answer.statusCode, 200, answer.body);

  assert.deepEqual(storedTimes((await fx.session(started.sessionId)).state), [1500]);
});

test("a run that already holds a fractional time finalizes by the route", { skip: SKIP }, async () => {
  const { learnerId, sessionId } = await awaitingRunWithACorrectAnswer();
  await storeLegacyTime(sessionId, 2345.678);

  const finalize = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(finalize.statusCode, 200, finalize.body);
  const row = await fx.session(sessionId);
  assert.equal(row.status, "completed");
  assert.equal(row.last_finalize_outcome, "finalized");
  assert.equal((await profileOf(learnerId)).processing_speed_ms, 2346);
});

test("a run that already holds a time beyond a 32-bit integer finalizes by the route", { skip: SKIP }, async () => {
  const { learnerId, sessionId } = await awaitingRunWithACorrectAnswer();
  await storeLegacyTime(sessionId, UNSET_CLOCK_MS);

  const finalize = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(finalize.statusCode, 200, finalize.body);
  assert.equal((await fx.session(sessionId)).status, "completed");
  // The one stored time is not a usable timing, so none was observed.
  assert.equal((await profileOf(learnerId)).processing_speed_ms, 0);
});

test("the reconciliation worker finalizes a run stuck on such a time", { skip: SKIP }, async () => {
  const { finalizeBaselineSession, serviceAuditRequest } = await import("../src/services/baseline-finalizer.js");
  const { adaptiveBaselineSessions, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { learnerId, sessionId } = await awaitingRunWithACorrectAnswer();
  await storeLegacyTime(sessionId, 2345.678);

  // Exactly the worker's call (jobs/baseline-finalize-reconciliation.ts), for
  // this one run: the global sweep would also pick up other suites' runs.
  const log = { info() {}, warn() {}, error() {} };
  const [row] = await fx.db.select().from(adaptiveBaselineSessions).where(eq(adaptiveBaselineSessions.id, sessionId)).limit(1);
  const [learner] = await fx.db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  const outcome = await finalizeBaselineSession({
    db: fx.db,
    learner,
    row,
    estimator: "sgd",
    request: serviceAuditRequest(log, "assessment-svc:baseline-reconciliation"),
    log,
    requestId: "response-time-suite",
  });
  assert.equal(outcome.kind, "finalized", JSON.stringify(outcome).slice(0, 300));
  assert.equal((await fx.session(sessionId)).status, "completed");
  assert.equal((await profileOf(learnerId)).processing_speed_ms, 2346);
});
