import { expect, test } from "@playwright/test";
import { openLessonReady } from "../utils/learner-shell";

test("a model-generated lesson reaches the learner's playable stage", async ({ browser, baseURL }) => {
  if (!baseURL) throw new Error("Set E2E_BASE_URL to the generated-lesson candidate.");
  const origin = new URL(baseURL);
  if (!["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
    throw new Error("Generated lesson acceptance requires synthetic staging or loopback.");
  }
  const storageState = process.env.E2E_GENERATED_LEARNER_STORAGE_STATE;
  if (!storageState) throw new Error("Set E2E_GENERATED_LEARNER_STORAGE_STATE to the candidate's synthetic learner session.");
  const tutor = process.env.E2E_GENERATED_LEARNER_TUTOR ?? "nova";
  const context = await browser.newContext({ baseURL: origin.origin, storageState });
  try {
    const page = await context.newPage();
    const [prepare, state] = await Promise.all([
      page.waitForResponse(async (response) => {
        const request = response.request();
        if (request.method() !== "POST" || !new URL(response.url()).pathname.endsWith("/lesson-shell/prepare")) {
          return false;
        }
        if (request.postDataJSON()?.tutorSlug !== tutor) return false;
        const result = await response.json();
        return (result.data ?? result).status !== "resume";
      }),
      openLessonReady(page, tutor, { resume: "start-fresh" }),
    ]);
    expect(prepare.ok()).toBe(true);
    const result = await prepare.json();
    const data = result.data ?? result;
    expect(data?.status).toBe("ready");
    expect(data?.contentSource, "the candidate must serve a generated lesson").toMatch(/^generated(_reviewed)?$/);
    expect(data?.fallbackReason ?? null).toBeNull();
    expect(typeof data?.lesson?.title).toBe("string");
    await expect(page.getByTestId("lesson-shell-root")).toBeVisible();
    if (state === "welcome") {
      await page.getByTestId("lesson-start").click();
    }
    await expect(page.getByTestId("lesson-step-counter")).toBeVisible();
  } finally {
    await context.close();
  }
});
