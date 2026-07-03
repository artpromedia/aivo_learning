import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Adaptive Lesson Shell — core contract (design handoff specs/01+03).
 *
 * Black-box against the in-process lesson-shell backend: the tutor registry
 * is backend-authoritative (14 shells + homework mode), prepare returns a
 * composed six-stage lesson script — NEVER a bare chat prompt — with a
 * learner-safe render profile, and the endpoints enforce auth.
 */

const STAGES = ["ready", "learn", "guided", "practice", "show", "reflect"];

test("GET /api/lesson-shell/tutors → all 14 shells + homework mode", async ({ request }) => {
  const res = await request.get("/api/lesson-shell/tutors", { headers: authHeaders("learner") });
  const data = await expectOk<{ tutors: Array<{ slug: string; name: string; shell: string }>; homework: { slug: string } }>(res);
  expect(data.tutors).toHaveLength(14);
  const slugs = data.tutors.map((t) => t.slug).sort();
  expect(slugs).toEqual([
    "atlas", "cadence", "chrono", "compass", "echo", "forge", "harmony",
    "lingua", "muse", "nova", "pixel", "sage", "spark", "vigor",
  ]);
  // Homework is a mode, not a 15th tutor.
  expect(data.homework.slug).toBe("homework");
  expect(slugs).not.toContain("homework");
});

test("prepare (nova) → a structured six-stage lesson, never a chat prompt", async ({ request }) => {
  const res = await request.post("/api/lesson-shell/prepare", {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
  });
  const data = await expectOk<{
    status: string;
    sessionId: string;
    lesson: { title: string; objective: string; why: string; already: string[]; byEnd: string; steps: Array<{ id: string; stage: string; kind: string; prompt: string }> };
    renderProfile: Record<string, unknown>;
    tutor: { name: string; subject: string };
  }>(res);
  expect(data.status).toBe("ready");
  expect(data.sessionId).toBeTruthy();
  expect(data.tutor.name).toBe("Nova");

  // The 14-part lesson anatomy: title, objective, why, already-know, by-end.
  expect(data.lesson.title.length).toBeGreaterThan(0);
  expect(data.lesson.objective.length).toBeGreaterThan(0);
  expect(data.lesson.why.length).toBeGreaterThan(0);
  expect(data.lesson.byEnd.length).toBeGreaterThan(0);

  // Six stages, in roadmap order, opening with a welcome step.
  const stages = data.lesson.steps.map((s) => s.stage);
  for (const stage of STAGES) expect(stages).toContain(stage);
  expect(data.lesson.steps[0].kind).toBe("welcome");

  // The old chat-only tell-tale must be gone.
  const allPrompts = data.lesson.steps.map((s) => s.prompt).join(" ");
  expect(allPrompts).not.toContain("Say or tap what stood out to you");

  // Render profile is flags-only: no clinical or internal labels reach the client.
  const profileJson = JSON.stringify(data.renderProfile);
  expect(profileJson).not.toMatch(/diagnos|iep|disabilit|percentile|functioning/i);
});

test("lesson-shell endpoints require a session (401 anonymous)", async ({ request }) => {
  const prepare = await request.post("/api/lesson-shell/prepare", {
    data: { learnerId: LEARNER_ID, tutorSlug: "nova" },
  });
  expect(prepare.status()).toBe(401);
  const tutors = await request.get("/api/lesson-shell/tutors");
  expect(tutors.status()).toBe(401);
});

test("unknown tutor slug → 404, not a fallback chat", async ({ request }) => {
  const res = await request.post("/api/lesson-shell/prepare", {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, tutorSlug: "not-a-tutor" },
  });
  expect(res.status()).toBe(404);
});
