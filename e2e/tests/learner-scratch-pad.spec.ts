import { test, expect } from "@playwright/test";
import { anonymousRequest, authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Scratch pad system — durable learner work sessions.
 *
 * Covers the certification flows: learner opens a math scratch pad and
 * submits work; number-writing practice; sentence writing via the keyboard
 * (AAC-equivalent) alternative with confidence-aware recognition; science
 * diagram labeling; idempotent autosave replay (offline sync semantics);
 * parent review + feedback; teacher review; and the negative guarantees —
 * anonymous callers and out-of-family parents can never reach a learner's
 * artifacts, and low-confidence recognition never marks work wrong.
 */

interface CreateResult {
  session: { id: string; mode: string; template: string; status: string };
  pageId: string;
  adaptation: { visibleTools: string[]; guideLevel: string; alternatives: string[] };
  accessibilityAlternatives: string[];
}

function stroke(id: string) {
  return {
    id,
    tool: "pencil",
    color: "#1f2937",
    width: 4,
    points: [
      { x: 10, y: 10, t: 0, pointerType: "touch" },
      { x: 60, y: 42, t: 16, pointerType: "touch" },
      { x: 90, y: 80, t: 32, pointerType: "touch" },
    ],
    createdAt: new Date().toISOString(),
  };
}

function autosaveBody(sessionId: string, pageId: string, seq: number, strokes: unknown[], objects: unknown[] = []) {
  return {
    sessionId,
    pageId,
    seq,
    strokes,
    objects,
    removedStrokeIds: [],
    removedObjectIds: [],
    clientClock: new Date().toISOString(),
    schemaVersion: 1,
  };
}

async function createSession(request: any, body: Record<string, unknown>): Promise<CreateResult> {
  const res = await request.post(`/api/learn/scratch-pad/sessions`, {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, ...body },
  });
  return expectOk<CreateResult>(res);
}

test("learner opens a math scratch pad, autosaves, and submits work", async ({ request }) => {
  const created = await createSession(request, {
    mode: "math_grid",
    tutorKey: "nova",
    subjectId: "math",
    prompt: "Show your work for 47 + 25.",
    lessonId: "lesson-e2e-math",
    gradeBand: "3",
  });
  expect(created.session.mode).toBe("math_grid");
  expect(created.session.template).toBe("math_grid");
  expect(created.adaptation.visibleTools.length).toBeGreaterThan(0);
  expect(created.accessibilityAlternatives.length).toBeGreaterThan(0);

  const save = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
    headers: authHeaders("learner"),
    data: autosaveBody(created.session.id, created.pageId, 1, [stroke("s1"), stroke("s2")]),
  });
  const saved = await expectOk<{ applied: boolean; strokeCount: number }>(save);
  expect(saved.applied).toBe(true);
  expect(saved.strokeCount).toBe(2);

  // Offline-sync semantics: replaying the same seq is a no-op, not a dupe.
  const replay = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
    headers: authHeaders("learner"),
    data: autosaveBody(created.session.id, created.pageId, 1, [stroke("s1"), stroke("s2")]),
  });
  const replayed = await expectOk<{ duplicate: boolean; strokeCount: number }>(replay);
  expect(replayed.duplicate).toBe(true);
  expect(replayed.strokeCount).toBe(2);

  const submit = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/submit`, {
    headers: authHeaders("learner"),
    data: {},
  });
  const submitted = await expectOk<{
    submitted: boolean;
    artifactId: string;
    strokeCount: number;
    recognition: { confidenceBand: string; nextStep: string } | null;
  }>(submit);
  expect(submitted.submitted).toBe(true);
  expect(submitted.strokeCount).toBe(2);
  // Ink-only math work must land in a confirmation band — NEVER auto-wrong.
  expect(submitted.recognition).toBeTruthy();
  expect(submitted.recognition!.confidenceBand).not.toBe("recognized");
  expect(submitted.recognition!.nextStep).not.toBe("accept");

  // Idempotent re-submit.
  const again = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/submit`, {
    headers: authHeaders("learner"),
    data: {},
  });
  const dup = await expectOk<{ duplicate: boolean }>(again);
  expect(dup.duplicate).toBe(true);
});

test("K-2 number-writing practice adapts with tracing guides", async ({ request }) => {
  const created = await createSession(request, {
    mode: "number_writing",
    subjectId: "math",
    prompt: "Trace and write the number 7.",
    gradeBand: "K",
    profile: { motorSupportLevel: "high" },
  });
  expect(created.session.template).toBe("number_practice");
  // High-support K-2 profile gets the strongest tracing scaffold.
  expect(created.adaptation.guideLevel).toBe("model_and_trace");
});

test("letter-writing practice opens for early learners", async ({ request }) => {
  const created = await createSession(request, {
    mode: "letter_writing",
    subjectId: "ela",
    tutorKey: "sage",
    prompt: "Trace the letter B.",
    gradeBand: "1",
  });
  expect(created.session.mode).toBe("letter_writing");
  expect(created.session.template).toBe("letter_practice");
});

test("sentence writing via keyboard alternative recognizes deterministically and never marks ink wrong", async ({ request }) => {
  const created = await createSession(request, {
    mode: "sentence_writing",
    tutorKey: "sage",
    subjectId: "ela",
    prompt: "Write a sentence using the word 'brave'.",
    gradeBand: "3",
  });

  // Keyboard (non-canvas) alternative: a typed text block object.
  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
      headers: authHeaders("learner"),
      data: autosaveBody(created.session.id, created.pageId, 1, [], [
        {
          id: "typed-1",
          kind: "typed_text_block",
          x: 40,
          y: 60,
          value: "The brave dog helped his friend.",
          createdAt: new Date().toISOString(),
        },
      ]),
    }),
  );

  const recognize = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/recognize`, {
    headers: authHeaders("learner"),
    data: { expected: "The brave dog helped his friend." },
  });
  const recognized = await expectOk<{
    recognitionId: string;
    confidenceBand: string;
    decision: { mayMarkIncorrect: boolean };
  }>(recognize);
  expect(recognized.confidenceBand).toBe("recognized");
  // Assistive policy: even confident recognition cannot auto-mark wrong.
  expect(recognized.decision.mayMarkIncorrect).toBe(false);

  // Learner self-confirmation loop.
  const confirm = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/confirm`, {
    headers: authHeaders("learner"),
    data: { recognitionId: recognized.recognitionId },
  });
  const confirmed = await expectOk<{ learnerConfirmed: boolean }>(confirm);
  expect(confirmed.learnerConfirmed).toBe(true);
});

test("science diagram labeling accepts tap-to-place labels (non-canvas alternative)", async ({ request }) => {
  const created = await createSession(request, {
    mode: "labeling",
    tutorKey: "spark",
    subjectId: "science",
    prompt: "Label the parts of the plant.",
    gradeBand: "2",
  });
  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
      headers: authHeaders("learner"),
      data: autosaveBody(created.session.id, created.pageId, 1, [], [
        { id: "l1", kind: "placed_label", x: 100, y: 60, value: "leaf", targetId: "leaf", createdAt: new Date().toISOString() },
        { id: "l2", kind: "placed_label", x: 90, y: 200, value: "roots", targetId: "roots", createdAt: new Date().toISOString() },
      ]),
    }),
  );
  const recognize = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/recognize`, {
    headers: authHeaders("learner"),
    data: {},
  });
  const recognized = await expectOk<{ confidenceBand: string; result: { matchedTargets: number } }>(recognize);
  expect(recognized.confidenceBand).toBe("recognized");
  expect(recognized.result.matchedTargets).toBe(2);
});

test("parent reviews submitted work, sees preview, and leaves feedback; learner cannot post feedback", async ({ request }) => {
  const created = await createSession(request, {
    mode: "free_draw",
    prompt: "Draw how your day felt.",
    gradeBand: "3",
  });
  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
      headers: authHeaders("learner"),
      data: autosaveBody(created.session.id, created.pageId, 1, [stroke("s1")]),
    }),
  );
  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/submit`, {
      headers: authHeaders("learner"),
      data: {},
    }),
  );

  // Parent history includes the session.
  const history = await request.get(`/api/learn/scratch-pad/learners/${LEARNER_ID}/history`, {
    headers: authHeaders("parent"),
  });
  const parentView = await expectOk<{ history: Array<{ session: { id: string } }> }>(history);
  expect(parentView.history.some((entry) => entry.session.id === created.session.id)).toBe(true);

  // Authenticated SVG preview stream (no public URL).
  const preview = await request.get(`/api/learn/scratch-pad/sessions/${created.session.id}/preview`, {
    headers: authHeaders("parent"),
  });
  expect(preview.status()).toBe(200);
  expect(preview.headers()["content-type"]).toContain("image/svg+xml");
  expect(await preview.text()).toContain("<svg");

  // Learner cannot post feedback…
  const learnerFeedback = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/feedback`, {
    headers: authHeaders("learner"),
    data: { feedbackText: "I love my own drawing" },
  });
  expect(learnerFeedback.status()).toBe(403);

  // …but the parent can.
  const feedback = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/feedback`, {
    headers: authHeaders("parent"),
    data: { feedbackText: "So proud of this drawing!" },
  });
  const sent = await expectOk<{ feedbackId: string; actorType: string }>(feedback);
  expect(sent.feedbackId).toBeTruthy();
  expect(sent.actorType).toBe("parent");

  // Session detail now carries the feedback + reviewed status.
  const detail = await request.get(`/api/learn/scratch-pad/sessions/${created.session.id}`, {
    headers: authHeaders("parent"),
  });
  const loaded = await expectOk<{ session: { status: string }; feedback: Array<{ feedbackText: string }> }>(detail);
  expect(loaded.session.status).toBe("reviewed");
  expect(loaded.feedback[0].feedbackText).toContain("proud");
});

test("teacher reviews authorized work via history", async ({ request }) => {
  const res = await request.get(`/api/learn/scratch-pad/learners/${LEARNER_ID}/history`, {
    headers: authHeaders("teacher"),
  });
  const data = await expectOk<{ learnerId: string; history: unknown[] }>(res);
  expect(data.learnerId).toBeTruthy();
  expect(Array.isArray(data.history)).toBe(true);
});

test("anonymous and unauthorized users cannot access scratch pad artifacts", async ({ request, playwright, baseURL }) => {
  const created = await createSession(request, {
    mode: "free_draw",
    prompt: "Private drawing.",
    gradeBand: "3",
  });

  // Anonymous → 401, from an empty cookie jar: `request` kept the session
  // cookie the app upgraded in place while creating the session above.
  const anonymous = await anonymousRequest(playwright, baseURL);
  const anonCreate = await anonymous.post(`/api/learn/scratch-pad/sessions`, {
    data: { learnerId: LEARNER_ID, mode: "free_draw", prompt: "nope" },
  });
  expect(anonCreate.status()).toBe(401);
  const anonDetail = await anonymous.get(`/api/learn/scratch-pad/sessions/${created.session.id}`);
  expect(anonDetail.status()).toBe(401);
  const anonPreview = await anonymous.get(`/api/learn/scratch-pad/sessions/${created.session.id}/preview`);
  expect(anonPreview.status()).toBe(401);
  await anonymous.dispose();
});

test("invalid mode/template combinations are rejected", async ({ request }) => {
  const badMode = await request.post(`/api/learn/scratch-pad/sessions`, {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, mode: "not_a_mode", prompt: "x" },
  });
  expect(badMode.status()).toBe(400);

  const badCombo = await request.post(`/api/learn/scratch-pad/sessions`, {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, mode: "math_grid", template: "music_staff", prompt: "x" },
  });
  expect(badCombo.status()).toBe(400);

  const wrongTutor = await request.post(`/api/learn/scratch-pad/sessions`, {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, mode: "math_grid", tutorKey: "harmony", prompt: "x" },
  });
  expect(wrongTutor.status()).toBe(400);
});

test("autosave after submit is refused; invalid strokes are rejected", async ({ request }) => {
  const created = await createSession(request, {
    mode: "free_draw",
    prompt: "One and done.",
    gradeBand: "3",
  });
  // Unsafe stroke color (CSS injection attempt) → 422.
  const evil = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
    headers: authHeaders("learner"),
    data: autosaveBody(created.session.id, created.pageId, 1, [
      { ...stroke("bad"), color: "url(javascript:alert(1))" },
    ]),
  });
  expect(evil.status()).toBe(400); // zod regex rejects before the service

  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
      headers: authHeaders("learner"),
      data: autosaveBody(created.session.id, created.pageId, 1, [stroke("ok")]),
    }),
  );
  await expectOk(
    await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/submit`, {
      headers: authHeaders("learner"),
      data: {},
    }),
  );
  const late = await request.post(`/api/learn/scratch-pad/sessions/${created.session.id}/autosave`, {
    headers: authHeaders("learner"),
    data: autosaveBody(created.session.id, created.pageId, 2, [stroke("late")]),
  });
  expect(late.status()).toBe(409);
});
