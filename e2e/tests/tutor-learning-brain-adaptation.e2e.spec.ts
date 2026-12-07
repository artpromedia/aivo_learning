import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Scenarios B + C — learning-brain personalization and explicit setup states.
 *
 * Seeded matrix (apps/web/src/server/db/seed.ts):
 *   liam — approved brain (SUPPORTED profile) + baseline → ready, adapted
 *   eli  — brain, NO baseline                            → baseline_required
 *   kai  — NO brain                                      → missing_brain
 * None of these ever fall back to a generic chat.
 */

test("supported profile morphs the render profile (same script, adapted rendering)", async ({ request }) => {
  const prep = await expectOk<{
    status: string;
    renderProfile: { chunking: boolean; visualsFirst: boolean; breakReminders: boolean; readAloudAuto: boolean; reducedChoices?: boolean; supports: string[]; brainLine: string };
    lesson: { steps: Array<{ kind: string; simplePrompt?: string; reduced?: number[]; chunks?: string[] }> };
  }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  expect(prep.status).toBe("ready");

  // D1 (CC5): the functioning level sets no render flag. liam's supports come
  // from the accommodations on his brain (visual schedule, sensory breaks,
  // text to speech), so the SUPPORTED level alone does not turn chunking on.
  expect(prep.renderProfile.visualsFirst).toBe(true);
  expect(prep.renderProfile.breakReminders).toBe(true);
  expect(prep.renderProfile.readAloudAuto).toBe(true);
  expect(prep.renderProfile.chunking).toBe(false);
  expect(prep.renderProfile.supports.length).toBeGreaterThan(0);
  // The "Made for you" line is authored learner-safe copy.
  expect(prep.renderProfile.brainLine).not.toMatch(/diagnos|iep|functioning|deficit/i);

  // The SAME script carries the morphing metadata the shell renders from:
  // chunked teach cards and simplified prompt variants.
  const steps = prep.lesson.steps;
  expect(steps.some((s) => (s.chunks?.length ?? 0) > 1)).toBe(true);
  expect(steps.some((s) => Boolean(s.simplePrompt))).toBe(true);
  // The reduced choice subset always contains the key, so it is an
  // elimination hint for any learner whose render profile does not reduce
  // choices. Liam's accommodations turn on visuals, breaks and read aloud but
  // not `reducedChoices`, so the subset must NOT travel to this learner (C03):
  // the wire lesson carries it only for the accommodated learner.
  expect(prep.renderProfile.reducedChoices).toBeFalsy();
  expect(steps.every((s) => s.reduced === undefined)).toBe(true);
});

test("missing learning brain → explicit missing_brain state (no chat fallback)", async ({ request }) => {
  const prep = await expectOk<{ status: string; lesson?: unknown; tutor: { name: string } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner", "kai"),
      data: { learnerId: "kai", tutorSlug: "nova" },
    }),
  );
  expect(prep.status).toBe("missing_brain");
  expect(prep.lesson).toBeUndefined();
});

test("baseline not completed → explicit baseline_required state", async ({ request }) => {
  const prep = await expectOk<{ status: string; lesson?: unknown }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner", "eli"),
      data: { learnerId: "eli", tutorSlug: "nova" },
    }),
  );
  expect(prep.status).toBe("baseline_required");
  expect(prep.lesson).toBeUndefined();
});

test("a learner cannot prepare another learner's lesson (tenant/scope isolation)", async ({ request }) => {
  const res = await request.post("/api/lesson-shell/prepare", {
    headers: authHeaders("learner"), // liam
    data: { learnerId: "eli", tutorSlug: "nova" },
  });
  expect([401, 403]).toContain(res.status());
});
