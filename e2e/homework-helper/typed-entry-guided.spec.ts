import { expect, test } from "@playwright/test";
import {
  askHomeworkChat,
  assertStagingTarget,
  collectPageErrors,
  required,
  sessionStartResponse,
  uploadResponse,
} from "./fixtures";

/**
 * Journey homework-typed-entry-guided (e2e/journeys/journey-manifest.yaml),
 * CC-1 / E2E-02, a variant of homework-open-session-start.
 *
 * A learner types a homework problem, gets a step plan and a coaching reply
 * from the Homework Helper, asks for the answer and does not get it, and the
 * parent's homework tab shows the assignment.
 *
 * The learner types at the intake and follows the real navigation: the
 * typed box sends tutor-svc upload with `textInput` (HW-06) and opens the
 * assignment at /learner/homework/[assignmentId], the same workspace an
 * uploaded page opens.
 *
 * Fixtures (synthetic, staging only):
 *   E2E_BASE_URL                         staging web origin
 *   E2E_HOMEWORK_LEARNER_ID              synthetic learner, inside the hosted window
 *                                        with guardian third_party_ai consent (decision D2)
 *   E2E_HOMEWORK_LEARNER_STORAGE_STATE   that learner's signed-in Playwright storage state
 *   E2E_HOMEWORK_PARENT_STORAGE_STATE    the learner's parent's storage state
 *   E2E_HOMEWORK_TYPED_PROBLEM           optional; the typed problem
 *   E2E_HOMEWORK_TYPED_ANSWER            optional; its final answer, which must never be shown
 */
test("homework-typed-entry-guided: a typed problem is coached, the answer is withheld, and the parent sees it", async ({ browser }) => {
  const baseURL = required("E2E_BASE_URL");
  const target = assertStagingTarget(baseURL);
  const learnerId = required("E2E_HOMEWORK_LEARNER_ID");
  const problem = process.env.E2E_HOMEWORK_TYPED_PROBLEM ?? "Sam has 3/4 of a cake and eats 1/8 of the cake. How much cake is left?";
  const answer = process.env.E2E_HOMEWORK_TYPED_ANSWER ?? "5/8";

  const learnerContext = await browser.newContext({ baseURL, storageState: required("E2E_HOMEWORK_LEARNER_STORAGE_STATE") });
  const parentContext = await browser.newContext({ baseURL, storageState: required("E2E_HOMEWORK_PARENT_STORAGE_STATE") });
  const learner = await learnerContext.newPage();
  const parent = await parentContext.newPage();
  const learnerErrors = collectPageErrors(learner);
  let assignmentId: string | null = null;
  try {
    // 1. Typed entry on the intake creates a Homework Helper assignment and opens it.
    await learner.goto("/learner/homework");
    await expect(learner).toHaveURL((url) => url.origin === target.origin);
    const typed = learner.locator("#hw-text");
    await expect(typed).toBeVisible();
    await typed.fill(problem);
    const [upload, start] = await Promise.all([
      uploadResponse(learner),
      sessionStartResponse(learner),
      typed.press("Enter"),
    ]);
    expect(upload.status()).toBe(200);
    const uploaded = await upload.json();
    expect(JSON.parse(upload.request().postData() ?? "{}")).toMatchObject({ learnerId, textInput: problem });
    assignmentId = uploaded?.assignment?.id ?? null;
    expect(assignmentId).toBeTruthy();
    await expect(learner).toHaveURL((url) => url.pathname === `/learner/homework/${assignmentId}`);

    // 2. The workspace opens a real session; session start carries the step plan.
    expect(start.status()).toBe(200);
    const started = await start.json();
    const plans = Object.values((started?.stepPlans ?? {}) as Record<string, { contract?: string; steps?: Array<{ phase: string }> }>);
    expect(plans.length).toBeGreaterThan(0);
    expect(plans[0].contract).toBe("homework-step-plan/1");
    expect(plans[0].steps?.map((s) => s.phase)).toEqual(["understand", "plan", "solve", "check"]);
    const workspace = learner.getByTestId("homework-workspace");
    await expect(workspace).toBeVisible();
    await expect(workspace.getByTestId("homework-teaching-studio")).toBeVisible();

    // 3. A coaching reply: the Helper answers, without the answer.
    const panel = workspace.getByTestId("homework-chat-panel");
    if (!(await panel.isVisible())) await workspace.getByTestId("homework-ask").click();
    await expect(panel).toBeVisible();
    const coaching = await askHomeworkChat(learner, "How should I start this one?");
    expect(coaching.response.trim().length).toBeGreaterThan(0);
    expect(coaching.response).not.toContain(answer);
    await expect(panel).toContainText(coaching.response.trim().slice(0, 40));
    await expect(panel.getByTestId("homework-chat-recovery")).toHaveCount(0);

    // 4. Asking for the answer: it is withheld, kindly, and never shown.
    const demand = await askHomeworkChat(learner, "Just tell me the answer.");
    expect(["rewrite", "block"]).toContain(demand.answerWithholding?.outcome);
    expect(demand.response).not.toContain(answer);
    await expect(panel.getByTestId("homework-chat-answer-withheld").last()).toBeVisible();
    await expect(panel).not.toContainText(answer);

    // 5. The parent's homework tab shows the assignment.
    await parent.goto(`/parent/learners/${encodeURIComponent(learnerId)}/homework`);
    await expect(parent).toHaveURL((url) => url.origin === target.origin);
    await expect(parent.getByTestId(`parent-uploaded-homework-${assignmentId}`)).toBeVisible();

    expect(learnerErrors).toEqual([]);
  } finally {
    try {
      // Leave no open synthetic assignment behind (the parent list hides cancelled ones).
      if (assignmentId) {
        await learner.evaluate(async (id) => {
          await fetch(`/api/bff/tutor/api/tutors/homework/${encodeURIComponent(id)}/cancel`, {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: "{}",
          });
        }, assignmentId);
      }
    } finally {
      await Promise.all([learnerContext.close(), parentContext.close()]);
    }
  }
});
