import { randomUUID } from "node:crypto";
import { test, expect, type Page, type Route } from "@playwright/test";
import { roleContext } from "../../utils/session";

/**
 * Journey assigned-quiz-open-submit (e2e/journeys/journey-manifest.yaml): a
 * learner following a quiz link lands DIRECTLY on the take surface, answers,
 * reviews and submits; the graded result renders; a failed submit keeps every
 * answer and retries; an unknown quiz is the honest not-found state; the
 * in-flight attempt survives leaving and coming back.
 *
 * Evidence class (the teacher-parity CLIENT-CONTRACT convention): the real
 * /quiz/[id] page and its real local attempt route (/api/quiz-sessions, the
 * web DB) run end to end in a browser. family-svc is not part of this
 * harness, so its learner quiz wire — GET /api/family/quizzes/:id (no answer
 * key) and POST /api/family/quizzes/:id/submit — is served at the BFF seam
 * with the service's own shapes (services/family-svc/src/routes/teacher-quizzes.ts).
 * The server-side grading itself is pinned by family-svc's own suite.
 */

type Question = { id: string; type: "multiple_choice" | "true_false"; prompt: string; options?: string[]; points: number };

function quizFixture() {
  const id = randomUUID(); // fresh per test: the attempt row is keyed by (learner, quiz)
  const questions: Question[] = [
    { id: randomUUID(), type: "multiple_choice", prompt: "What is 3 + 4?", options: ["6", "7", "8"], points: 1 },
    { id: randomUUID(), type: "true_false", prompt: "A triangle has four sides.", points: 1 },
  ];
  const key: Record<string, string> = { [questions[0].id]: "7", [questions[1].id]: "false" };
  return { id, title: "Quick check E2E", questions, key };
}

type Fixture = ReturnType<typeof quizFixture>;

async function serveFamilyQuizWire(page: Page, fx: Fixture, opts: { failFirstSubmit?: boolean } = {}) {
  const submissions: Array<{ answers: Array<{ questionId: string; response: string | null }> }> = [];
  let failNext = !!opts.failFirstSubmit;
  await page.route("**/api/bff/family/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (req.method() === "GET" && path.endsWith(`/api/family/quizzes/${fx.id}`)) {
      return json(200, {
        quiz: { id: fx.id, title: fx.title, subject: "math", description: null },
        questions: fx.questions,
      });
    }
    if (req.method() === "POST" && path.endsWith(`/api/family/quizzes/${fx.id}/submit`)) {
      if (failNext) {
        failNext = false;
        return json(503, { error: "family-svc unavailable" });
      }
      const body = req.postDataJSON() as (typeof submissions)[number];
      submissions.push(body);
      const results = fx.questions.map((q) => {
        const response = body.answers.find((a) => a.questionId === q.id)?.response ?? null;
        const isCorrect = response === fx.key[q.id];
        return { questionId: q.id, isCorrect, pointsEarned: isCorrect ? q.points : 0 };
      });
      const score = results.reduce((s, r) => s + r.pointsEarned, 0);
      const maxScore = fx.questions.reduce((s, q) => s + q.points, 0);
      return json(201, { submissionId: randomUUID(), score, maxScore, pctCorrect: Math.round((score / maxScore) * 100), results });
    }
    if (path.includes("/api/family/quizzes/")) return json(404, { error: "Quiz not available" });
    return json(503, { error: `not served by this harness: ${req.method()} ${path}` });
  });
  return submissions;
}

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

// Cold-compile allowance: /quiz/[id], /api/quiz-sessions/[quizId], and
// /learner/quizzes pay first-hit Next dev-server compiles (measured 15–29s
// on a cold CI runner), so their first waits get a wider budget.
const COLD_COMPILE_MS = 60_000;

async function answerBoth(page: Page, fx: Fixture) {
  await page
    .getByRole("radiogroup", { name: fx.questions[0].prompt })
    .getByRole("radio", { name: "7" })
    .click({ timeout: COLD_COMPILE_MS });
  await page.getByTestId("quiz-next").click();
  await expect(page.getByTestId("quiz-position")).toHaveText("Question 2 of 2", { timeout: COLD_COMPILE_MS });
  await page.getByRole("radiogroup", { name: fx.questions[1].prompt }).getByRole("radio", { name: "False" }).click();
}

test("the quiz link opens DIRECTLY on the take surface; review then submit renders the graded result", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const fx = quizFixture();
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  const submissions = await serveFamilyQuizWire(page, fx);

  await page.goto(`/quiz/${fx.id}`);
  const root = page.getByTestId("quiz-take-root");
  await expect(root).toHaveAttribute("data-record", fx.id, { timeout: COLD_COMPILE_MS });
  await expect(page.getByRole("heading", { level: 1, name: fx.title })).toBeVisible();
  await expect(page.getByTestId("quiz-position")).toHaveText("Question 1 of 2");

  await answerBoth(page, fx);
  await page.getByTestId("quiz-review-btn").click();
  await expect(page.getByTestId("quiz-review")).toContainText("2 questions answered");
  await page.getByTestId("quiz-take-submit").click();

  await expect(page.getByTestId("quiz-result")).toContainText("You scored 100%", { timeout: COLD_COMPILE_MS });
  await expect(page.getByTestId("quiz-result")).toContainText("2 of 2 points");
  expect(submissions).toHaveLength(1);
  expect(submissions[0].answers).toEqual([
    { questionId: fx.questions[0].id, response: "7" },
    { questionId: fx.questions[1].id, response: "false" },
  ]);
  await context.close();
});

test("a failed submit keeps every answer on screen and the retry lands", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const fx = quizFixture();
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  const submissions = await serveFamilyQuizWire(page, fx, { failFirstSubmit: true });

  await page.goto(`/quiz/${fx.id}`);
  await answerBoth(page, fx);
  await page.getByTestId("quiz-review-btn").click();
  await page.getByTestId("quiz-take-submit").click();
  await expect(page.getByTestId("quiz-submit-error")).toBeVisible({ timeout: COLD_COMPILE_MS });
  await expect(page.getByTestId("quiz-result")).toHaveCount(0);
  await expect(page.getByTestId("quiz-review")).toContainText("2 questions answered");

  await page.getByTestId("quiz-take-submit").click();
  await expect(page.getByTestId("quiz-result")).toContainText("You scored 100%", { timeout: COLD_COMPILE_MS });
  expect(submissions).toHaveLength(1);
  await context.close();
});

test("leaving for the quiz list and reopening restores the saved attempt", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const fx = quizFixture();
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  await serveFamilyQuizWire(page, fx);

  await page.goto(`/quiz/${fx.id}`);
  await page
    .getByRole("radiogroup", { name: fx.questions[0].prompt })
    .getByRole("radio", { name: "7" })
    .click({ timeout: COLD_COMPILE_MS });
  await expect(page.getByTestId("quiz-save-state")).toHaveText("Saved as you go.", { timeout: COLD_COMPILE_MS });

  await page.getByRole("link", { name: "Back to my quizzes" }).click();
  await expect(page).toHaveURL(/\/learner\/quizzes$/, { timeout: COLD_COMPILE_MS });

  await page.goto(`/quiz/${fx.id}`);
  await expect(page.getByTestId("quiz-resumed")).toBeVisible({ timeout: COLD_COMPILE_MS });
  await expect(
    page.getByRole("radiogroup", { name: fx.questions[0].prompt }).getByRole("radio", { name: "7" }),
  ).toHaveAttribute("aria-checked", "true");
  await context.close();
});

test("an unknown quiz id renders quiz-take-notfound with a route back to the list", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const fx = quizFixture();
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  await serveFamilyQuizWire(page, fx);

  await page.goto(`/quiz/${randomUUID()}`);
  await expect(page.getByTestId("quiz-take-notfound")).toContainText("This quiz is not open right now", {
    timeout: COLD_COMPILE_MS,
  });
  await expect(page.getByTestId("quiz-position")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Back to my quizzes" })).toHaveAttribute("href", "/learner/quizzes");
  await context.close();
});
