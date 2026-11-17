/**
 * teaching-runtime/v1 — the WEB-LOCAL runtime mirrors learning-svc for the
 * teaching-first events: validated payloads, a durable cursor and picture
 * choice, replay-safe help history, and a revealed speak example that makes
 * the speak step modelled (exposure ledger), never independent.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import type { Lesson, LessonShellState } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "trt-web-sam";
let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: Record<string, any>; error?: { code: string } }>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function postEvent(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/event/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/event`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return { lesson: shell.lesson, state: shell.state };
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-trt-web-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Sam", lastName: "Teach", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("teaching-runtime/v1 (web-local)", () => {
  it("cursor, picture choice and help history are durable and replay-safe; a speak reveal is exposure", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
    expect(prepared.status).toBe("ready");
    const sessionId = prepared.sessionId!;
    const { lesson } = await storedShell(sessionId);
    const first = lesson.steps[0]!;

    const bad = await postEvent(sessionId, { eventType: "teaching_cursor", stepId: first.id, clientEventId: "trt-bad", payload: { stage: "model" } });
    expect(bad.status).toBe(400);
    const unknown = await postEvent(sessionId, { eventType: "teaching_cursor", stepId: "nope", clientEventId: "trt-unknown", payload: { stage: "model", beat: 0 } });
    expect(unknown.status).toBe(409);

    const cur = await json(await postEvent(sessionId, { eventType: "teaching_cursor", stepId: first.id, clientEventId: "trt-cur", payload: { stage: "guided", beat: 2 } }));
    expect(cur.status).toBe("success");
    expect(cur.data!.teachingCursor).toMatchObject({ stepId: first.id, stage: "guided", beat: 2 });
    const pick = await json(await postEvent(sessionId, { eventType: "teaching_variant_chosen", clientEventId: "trt-pick", payload: { variantId: "orange" } }));
    expect(pick.data!.teachingVariant).toMatchObject({ variantId: "orange", source: "learner_choice" });
    for (let i = 0; i < 2; i += 1) {
      await postEvent(sessionId, { eventType: "teaching_guided_attempt", stepId: first.id, clientEventId: "trt-g1", payload: { pickedCount: 1, correct: true } });
    }
    const { state } = await storedShell(sessionId);
    expect(state.teaching?.assistance[first.id]?.guidedAttempts).toBe(1);
    expect(state.teaching?.cursor?.beat).toBe(2);
    expect(state.masteryEst).toBe(state.masteryStart);

    const speak = lesson.steps.find((s) => s.kind === "speak");
    expect(speak, "the Nova lesson carries a speak check").toBeTruthy();
    const notSpeak = await postEvent(sessionId, { eventType: "speak_model_revealed", stepId: first.id, clientEventId: "trt-ns" });
    expect(notSpeak.status).toBe(409);
    const rev = await postEvent(sessionId, { eventType: "speak_model_revealed", stepId: speak!.id, clientEventId: "trt-rev", payload: { via: "hear_it" } });
    expect(rev.status).toBe(200);
    const after = (await storedShell(sessionId)).state as LessonShellState & { adaptive?: { exposedItemIds: string[] } };
    expect(after.adaptive?.exposedItemIds).toContain(speak!.id);
    expect(after.teaching?.assistance[speak!.id]?.speakModelRevealed).toBe(true);
  }, 120_000);

  it("D-6: a solve-together reveal on a check marks the item exposed and classifies the verbatim recheck pass as guided", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
    expect(prepared.status).toBe("ready");
    const sessionId = prepared.sessionId!;
    const { lesson } = await storedShell(sessionId);
    const { correctAnswerFor, rootItemId } = await import("@aivo/lesson-shell");
    const checkIdx = lesson.steps.findIndex((s) => s.isCheck && (s.choices?.length ?? 0) > 1);
    expect(checkIdx).toBeGreaterThanOrEqual(0);

    for (let i = 0; i < checkIdx; i += 1) {
      const st = lesson.steps[i]!;
      const ans = st.choices?.length
        ? correctAnswerFor(st)
        : st.kind === "speak"
          ? { spoken: true }
          : (st.kind as string) === "type"
            ? { text: "answer" }
            : {};
      const r = await postAnswer(sessionId, { stepId: st.id, response: ans, hintsUsed: 0, inputMode: "tap", clientEventId: `d6-pre-${i}` });
      expect(r.status).toBe(200);
    }

    const checkStep = lesson.steps[checkIdx]!;
    const right = correctAnswerFor(checkStep) as { choiceIndex?: number };
    const wrongIdx = checkStep.choices!.findIndex((_, idx) => idx !== right.choiceIndex);
    expect(wrongIdx).toBeGreaterThanOrEqual(0);

    const miss1Res = await postAnswer(sessionId, { stepId: checkStep.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "d6-miss1" });
    expect(miss1Res.status).toBe(200);
    expect((await json(miss1Res)).data!.result).toBe("incorrect");

    const miss2Res = await postAnswer(sessionId, { stepId: checkStep.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "d6-miss2" });
    expect(miss2Res.status).toBe(200);
    const miss2 = (await json(miss2Res)).data!;
    expect(miss2.result).toBe("support");
    expect(miss2.reveal).toBeTruthy();

    const mid = await storedShell(sessionId);
    expect((mid.state as LessonShellState & { adaptive?: { exposedItemIds: string[] } }).adaptive?.exposedItemIds).toContain(rootItemId(checkStep.id));

    for (let guard = 0; guard < 5; guard += 1) {
      const cur = await storedShell(sessionId);
      const curStep = cur.lesson.steps[cur.state.stepIndex]!;
      if (curStep.id === `${checkStep.id}~recheck`) break;
      expect(curStep.id.startsWith(`${checkStep.id}~reteach-`)).toBe(true);
      const ans = curStep.choices?.length ? right : {};
      const r = await postAnswer(sessionId, { stepId: curStep.id, response: ans, hintsUsed: 0, inputMode: "tap", clientEventId: `d6-rt-${guard}` });
      expect(r.status).toBe(200);
    }

    const recheckState = await storedShell(sessionId);
    const recheckStep = recheckState.lesson.steps[recheckState.state.stepIndex]!;
    expect(recheckStep.id).toBe(`${checkStep.id}~recheck`);
    const recheckRes = await postAnswer(sessionId, { stepId: recheckStep.id, response: right, hintsUsed: 0, inputMode: "tap", clientEventId: "d6-recheck" });
    expect(recheckRes.status).toBe(200);
    const recheckBody = (await json(recheckRes)).data!;
    expect(recheckBody.result).toBe("correct");
    expect(recheckBody.practice).toBe("guided");

    const done = await storedShell(sessionId);
    expect(done.state.reteach?.entries[0]?.practice).toBe("guided");
  }, 120_000);
});
