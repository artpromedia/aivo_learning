import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";
import { correctResponseFor, type LessonStep as Step } from "../utils/steps";

/**
 * Progress persistence + adult-dashboard freshness (specs/05 §2, audience
 * trim per Spec 4).
 *
 * Completing a lesson must move durable state (summary row + mastery fold)
 * and every permitted adult audience must read a FRESH summary immediately.
 * Family and class-staff audiences (parent / caregiver / teacher) see the
 * graded payload; therapists get the gentle server-side projection — the
 * row is never hidden from them, but graded mastery numbers are absent
 * from the payload itself (trimmed at the read layer, not client-side).
 */

const responseFor = correctResponseFor;

test("completion updates mastery + summary, visible to all permitted adult roles", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] }; shellState: { masteryStart: number } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;

  let finalMastery = 0;
  for (const step of lesson.steps) {
    const verdict = await expectOk<{ masteryEst: number; completed: boolean }>(
      await request.post(`/api/lesson-shell/${sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: { stepId: step.id, response: responseFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-dash-${sessionId}-${step.id}` },
      }),
    );
    finalMastery = verdict.masteryEst;
    if (verdict.completed) break;
  }
  expect(finalMastery).toBeGreaterThan(prep.shellState.masteryStart);

  const done = await expectOk<{ summary: { masteryFrom: number; masteryTo: number; mins: number; flagsUsed: string[] } }>(
    await request.post(`/api/lesson-shell/${sessionId}/complete`, { headers: authHeaders("learner"), data: {} }),
  );
  expect(done.summary.masteryTo).toBeGreaterThan(done.summary.masteryFrom);
  expect(done.summary.mins).toBeGreaterThan(0);
  expect(done.summary.flagsUsed.length).toBeGreaterThan(0);

  // Fresh for every graded audience — none of them stale.
  for (const role of ["parent", "teacher", "caregiver"] as const) {
    const rows = await expectOk<Array<{ sessionId: string; summary: { masteryTo: number } }>>(
      await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders(role) }),
    );
    const mine = rows.find((r) => r.sessionId === sessionId);
    expect(mine, `${role} dashboard must see the summary`).toBeTruthy();
    expect(mine!.summary.masteryTo).toBe(done.summary.masteryTo);
  }

  // Therapist: same freshness, gentle projection — the session row is there
  // with its honest counts, but graded mastery numbers are absent from the
  // payload (server-side trim, not a client-side hide).
  const therapistRows = await expectOk<Array<{ sessionId: string; summary: { masteryTo?: number; mins: number } }>>(
    await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders("therapist") }),
  );
  const therapistMine = therapistRows.find((r) => r.sessionId === sessionId);
  expect(therapistMine, "therapist dashboard must see the summary").toBeTruthy();
  expect(therapistMine!.summary.masteryTo, "graded mastery must be trimmed for therapists").toBeUndefined();
  expect(therapistMine!.summary.mins).toBeGreaterThan(0);
});

test("duplicate completion does not double-count; summary row stays unique", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage", startFresh: true },
    }),
  );
  for (const step of prep.lesson.steps) {
    const verdict = await expectOk<{ completed: boolean }>(
      await request.post(`/api/lesson-shell/${prep.sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: { stepId: step.id, response: responseFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-dup-${prep.sessionId}-${step.id}` },
      }),
    );
    if (verdict.completed) break;
  }
  const first = await expectOk<{ summary: { masteryTo: number } }>(
    await request.post(`/api/lesson-shell/${prep.sessionId}/complete`, { headers: authHeaders("learner"), data: {} }),
  );
  const second = await expectOk<{ summary: { masteryTo: number } }>(
    await request.post(`/api/lesson-shell/${prep.sessionId}/complete`, { headers: authHeaders("learner"), data: {} }),
  );
  expect(second.summary.masteryTo).toBe(first.summary.masteryTo);

  const rows = await expectOk<Array<{ sessionId: string }>>(
    await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders("parent") }),
  );
  expect(rows.filter((r) => r.sessionId === prep.sessionId)).toHaveLength(1);
});
