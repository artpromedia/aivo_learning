import { expect, test } from "@playwright/test";
import { assertStagingTarget, capabilitiesResponse, collectPageErrors, required, uploadResponse } from "./fixtures";

/**
 * Journey homework-photo-unavailable-typed-entry
 * (e2e/journeys/journey-manifest.yaml), CC-1 / E2E-02, decision LJ-D4, a
 * variant of homework-open-session-start.
 *
 * Photo reading is unavailable for the learner's tenant (the production
 * default: aivo-vision is not served). The intake leads with typed entry,
 * offers no camera or gallery control, says why in one line, keeps PDF
 * upload, and nothing errors. Typing the homework still opens it in the
 * Homework Helper workspace (HW-06); the journey cancels that assignment.
 *
 * Fixtures (synthetic, staging only):
 *   E2E_BASE_URL                         staging web origin
 *   E2E_HOMEWORK_NO_PHOTO_LEARNER_STORAGE_STATE
 *                                        signed-in storage state of a synthetic learner whose
 *                                        tenant has no photo reading (capabilities ocr: "unavailable")
 */
test("homework-photo-unavailable-typed-entry: no camera is offered and typed entry leads", async ({ browser }) => {
  const baseURL = required("E2E_BASE_URL");
  const target = assertStagingTarget(baseURL);
  const context = await browser.newContext({ baseURL, storageState: required("E2E_HOMEWORK_NO_PHOTO_LEARNER_STORAGE_STATE") });
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  let assignmentId: string | null = null;
  try {
    const [capabilities] = await Promise.all([capabilitiesResponse(page), page.goto("/learner/homework")]);
    await expect(page).toHaveURL((url) => url.origin === target.origin);
    expect(capabilities.status()).toBe(200);
    const caps = await capabilities.json();
    // Fixture precondition, not the behaviour under test: this learner's tenant reads no photos.
    expect(caps?.ocr, "fixture: E2E_HOMEWORK_NO_PHOTO_LEARNER must be in a tenant without photo reading").toBe("unavailable");
    expect(caps?.typedEntry).toBe(true);
    expect(caps?.pdf?.textLayer).toBe(true);

    const options = page.getByRole("group", { name: "Ways to add your homework" });
    await expect(options).toBeVisible();
    // One truthful line, no reason code.
    await expect(page.getByTestId("hw-photo-unavailable")).toHaveText(
      "Photo reading is off right now. Type your homework, or upload a PDF that has text.",
    );
    // No camera or gallery control anywhere on the page.
    await expect(options.getByRole("button", { name: /Take a photo/ })).toHaveCount(0);
    await expect(options.getByRole("button", { name: /From my gallery/ })).toHaveCount(0);
    await expect(page.locator("input[capture]")).toHaveCount(0);
    await expect(page.getByTestId("hw-camera-input")).toHaveCount(0);
    await expect(page.getByTestId("hw-gallery-input")).toHaveCount(0);
    // Typed entry leads; PDF upload with text stays.
    await expect(options.getByRole("button").first()).toContainText("Type it in");
    await expect(options.getByRole("button", { name: /Upload a PDF/ })).toHaveCount(1);
    await expect(page.getByTestId("hw-pdf-input")).toHaveCount(1);
    await expect(page.locator("body")).not.toContainText(/model_not_served|capability_check_failed|\bOCR\b/);

    // The typed path really works: the words become a Homework Helper assignment that opens.
    await options.getByRole("button").first().click();
    const typed = page.locator("#hw-text");
    await expect(typed).toBeFocused();
    await typed.fill("Circle the bigger fraction: 1/3 or 1/4");
    const [upload] = await Promise.all([uploadResponse(page), typed.press("Enter")]);
    expect(upload.status()).toBe(200);
    assignmentId = (await upload.json())?.assignment?.id ?? null;
    expect(assignmentId).toBeTruthy();
    await expect(page).toHaveURL((url) => url.pathname === `/learner/homework/${assignmentId}`);
    await expect(page.getByTestId("homework-workspace")).toBeVisible();

    // Nothing errored on the way: no upload-failure or unavailable card, no uncaught error.
    await expect(page.getByText(/didn't go through|can't read homework photos right now|Something went wrong/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    try {
      // Leave no open synthetic assignment behind.
      if (assignmentId) {
        await page.evaluate(async (id) => {
          await fetch(`/api/bff/tutor/api/tutors/homework/${encodeURIComponent(id)}/cancel`, {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: "{}",
          });
        }, assignmentId);
      }
    } finally {
      await context.close();
    }
  }
});
