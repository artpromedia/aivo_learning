/**
 * C04 verify-3 probe (web-local runtime) — a client must not be able to mint
 * a scoring-verdict RECEIPT for a step it never answered. Mirror of
 * services/learning-svc/tests/lesson-shell-c04-probe-verify3-forged-attempt.test.ts
 * on the REAL route handlers over PGlite.
 *
 * The support-event route validates `eventType` against SHELL_EVENT_TYPES,
 * which still contains the runtime-owned receipt-class types
 * (`response_submitted`, `answer_correct`, `answer_incorrect`,
 * `scaffold_applied`, `difficulty_adjusted`, `stage_started`), and writes the
 * row with the CLIENT's stepId, clientEventId and payload into the same
 * `web_lesson_shell_events` table the answer route resolves attempts from.
 * The answer route's legacy-repair replay then turns a client-written
 * `response_submitted` row (payload `{result: "correct"}`) into an
 * `answer_correct` verdict receipt `K:verdict` and answers `result:
 * "correct"` for a WRONG answer on a step that was never scored.
 *
 * Contract asserted: (1) the engagement route refuses receipt-class event
 * types from a client (400); (2) the answer route never turns a client-
 * written attempt row into a verdict receipt (no `<K>:verdict` row, no
 * `result: "correct"` for an unscored step, never a retryable 500).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, type Lesson } from "@aivo/lesson-shell";
import { answerInputDigest } from "../services/lesson-shell/answerPersistence";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-v3-forged-fay";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function post(route: "answer" | "event", sessionId: string, body: unknown) {
  const mod =
    route === "answer"
      ? await import("../../app/api/lesson-shell/[sessionId]/answer/route")
      : await import("../../app/api/lesson-shell/[sessionId]/event/route");
  const res = await mod.POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/${route}`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}
const postAnswer = (sessionId: string, body: unknown) => post("answer", sessionId, body);
const postEvent = (sessionId: string, body: unknown) => post("event", sessionId, body);

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: any }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell as never;
}

async function eventRows(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select({
      id: s.webLessonShellEvents.id,
      eventType: s.webLessonShellEvents.eventType,
      stepId: s.webLessonShellEvents.stepId,
      clientEventId: s.webLessonShellEvents.clientEventId,
      payload: s.webLessonShellEvents.payload,
    })
    .from(s.webLessonShellEvents)
    .where(eq(s.webLessonShellEvents.sessionId, sessionId));
}

/** tutor-svc `resolveLessonShellVerdict`'s verdict test: a verdict-class row whose key ends in `:verdict`. */
const VERDICT_TYPES = new Set(["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"]);
function resolvesLikeTutor(rows: Array<{ eventType: string; stepId: string | null; clientEventId: string | null }>, stepId: string, clientEventId: string) {
  return rows.find((r) => r.stepId === stepId && r.clientEventId === clientEventId && VERDICT_TYPES.has(r.eventType) && clientEventId.endsWith(":verdict")) ?? null;
}

let actor: { id: string; role: "learner"; tenantId: string };

async function freshSession(): Promise<string> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  return prepared.sessionId!;
}

async function walkToScoredChoice(sessionId: string, keyPrefix: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    const correctIdx = (step.choices ?? []).findIndex((c) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
      return { step, correctIdx, wrongIdx };
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  throw new Error("no scored choice step in the served lesson");
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-v3-forged-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  const T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Fay", lastName: "Forged", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("C04 verify-3 (web-local): a client cannot mint a scoring-verdict receipt through the engagement route", () => {
  it("a client-posted response_submitted event must never become a verdict receipt for an unscored step", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx } = await walkToScoredChoice(sessionId, "fg");
    const before = await storedShell(sessionId);
    const rowsBefore = await eventRows(sessionId);

    const K = "forge-K";
    const forged = await postEvent(sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: { result: "correct" } });
    const forgedRow = (await eventRows(sessionId)).find((r) => r.clientEventId === K) ?? null;

    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    const rowsAfter = await eventRows(sessionId);
    const verdictRow = rowsAfter.find((r) => r.clientEventId === `${K}:verdict`) ?? null;
    const after = await storedShell(sessionId);
    const tutorSees = resolvesLikeTutor(rowsAfter, step.id, `${K}:verdict`);
    const data = replay.body.data ?? {};

    const evidence =
      `event route answered ${forged.status} ${JSON.stringify(forged.body)}; row under ${K}: ${forgedRow ? forgedRow.eventType : "none"}; ` +
      `answer(${K}, wrong) answered ${replay.status} ${JSON.stringify(replay.body)}; ` +
      `${K}:verdict row: ${verdictRow ? `${verdictRow.eventType} (repaired=${(verdictRow.payload as any)?.repaired === true})` : "none"}; ` +
      `tutor resolves receipt: ${tutorSees ? `${tutorSees.eventType} → isCorrect=${tutorSees.eventType === "answer_correct"}` : "no"}; ` +
      `state.applied[${step.id}]=${after.state.applied[step.id] ?? "undefined"} outcomes=${after.state.outcomes.filter((o: any) => o.stepId === step.id).length} stars ${before.state.stars}→${after.state.stars}`;

    // C04 fix 4: with the forged event refused at the wire, K is a free key
    // and the honest WRONG answer under it is a genuine fresh attempt THIS
    // server scores itself. So the only verdict row allowed under K:verdict
    // is the one this request's own scoring wrote — answer_incorrect, not
    // repaired, carrying the server digest of the wrong input, cited by the
    // response's receipt. A repaired row, or any answer_correct row, is the
    // defect.
    const freshlyScored = replay.status === 200 && data.replayed === false && data.result === "incorrect";
    if (verdictRow) {
      expect(freshlyScored, `a verdict row exists for a request this server did not score — ${evidence}`).toBe(true);
      expect(verdictRow.eventType, `a client-written attempt row was repaired into a verdict receipt — ${evidence}`).toBe("answer_incorrect");
      expect((verdictRow.payload as any)?.repaired, `the verdict row was "repaired", not scored — ${evidence}`).not.toBe(true);
      expect((verdictRow.payload as any)?.inputDigest, `the verdict row does not carry the server digest of the wrong input — ${evidence}`).toBe(
        answerInputDigest(step.id, { choiceIndex: wrongIdx }),
      );
      expect(data.receipt?.receiptId, `the receipt does not cite the scored verdict row — ${evidence}`).toBe(verdictRow.id);
    }
    expect(tutorSees?.eventType, `the forged receipt resolves at tutor-svc as correct — ${evidence}`).not.toBe("answer_correct");
    expect(replay.status === 200 && data.result === "correct", `an unscored step answered "correct" — ${evidence}`).toBe(false);
    expect(replay.status === 500 && replay.body.error?.retryable === true, `a key that can never land is a retryable 500 — ${evidence}`).toBe(false);
    expect(after.state.applied[step.id], evidence).toBeUndefined();
    expect(after.state.outcomes.filter((o: any) => o.stepId === step.id).length, evidence).toBe(0);
    expect(after.state.stars, evidence).toBe(before.state.stars);
    // Exactly the rows this sequence may leave behind: the forged row if the
    // event route let it in, else the honest attempt + verdict pair of the
    // fresh scoring (the attempt row carrying the server digest) plus, at
    // most, the runtime's own `:scaffold` sibling for the wrong answer's
    // reveal — nothing under any other key, nothing of any other type.
    const written = rowsAfter.filter((r) => !rowsBefore.some((b) => b.id === r.id)).map((r) => `${r.eventType}@${r.clientEventId}`).sort();
    if (freshlyScored) {
      const required = [`answer_incorrect@${K}:verdict`, `response_submitted@${K}`];
      const allowed = new Set([...required, `scaffold_applied@${K}:scaffold`]);
      for (const w of required) expect(written, `missing ${w} — ${evidence}`).toContain(w);
      for (const w of written) expect(allowed.has(w), `unexpected row ${w} written — ${evidence}`).toBe(true);
    } else {
      expect(written, `unexpected rows written — ${evidence}`).toEqual(forgedRow ? [`${forgedRow.eventType}@${K}`] : []);
    }
    if (freshlyScored) {
      const attemptRowAfter = rowsAfter.find((r) => r.clientEventId === K) ?? null;
      expect(typeof (attemptRowAfter?.payload as any)?.inputDigest, `the fresh attempt row lacks the server digest — ${evidence}`).toBe("string");
    }

    expect(forged.status, `the support-event route accepted a receipt-class event type from the client — ${evidence}`).toBe(400);
    expect(forgedRow, `a client-written response_submitted row exists — ${evidence}`).toBeNull();
  });

  it("every receipt-class event type is refused on the support-event route (400) and none lands in the shared log", async () => {
    const sessionId = await freshSession();
    const { step } = await walkToScoredChoice(sessionId, "fx");
    const rowsBefore = await eventRows(sessionId);
    const accepted: string[] = [];
    for (const eventType of ["response_submitted", "answer_correct", "answer_incorrect", "scaffold_applied", "difficulty_adjusted", "stage_started"]) {
      const r = await postEvent(sessionId, { eventType, stepId: step.id, clientEventId: `fx-${eventType}` });
      if (r.status !== 400) accepted.push(`${eventType}→${r.status}`);
    }
    const written = (await eventRows(sessionId)).filter((r) => !rowsBefore.some((b) => b.id === r.id)).map((r) => `${r.eventType}@${r.clientEventId}`);
    expect(accepted, `receipt-class event types accepted from the client: ${accepted.join(", ")}; rows written: ${written.join(", ") || "none"}`).toEqual([]);
    expect(written, `receipt-class rows written through the engagement route: ${written.join(", ")}`).toEqual([]);
  });
});
