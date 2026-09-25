import { expect, type Browser, type Page } from "@playwright/test";
import { fixtureManifest, resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const FOCUS_ENTITLEMENT_ALIAS = "focus.entitlement";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(`E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — set ${how}.`);
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

function hasVerifiedFocusEntitlement() {
  const manifest = fixtureManifest();
  return Boolean(
    manifest?.entries.some(
      (entry) => entry.alias === FOCUS_ENTITLEMENT_ALIAS && entry.verification.status === "verified",
    ),
  );
}

test.describe("strict browser Focus lesson lock (real staging browser)", () => {
  test.describe.configure({ mode: "serial" });
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");

  test.beforeEach(() => {
    test.skip(
      !hasVerifiedFocusEntitlement(),
      `fixture alias "${FOCUS_ENTITLEMENT_ALIAS}" is not present and verified; refusing to fabricate Focus entitlement`,
    );
  });

  let policyContext: Awaited<ReturnType<Browser["newContext"]>> | null = null;

  test.beforeAll(async ({ browser }) => {
    if (!hasVerifiedFocusEntitlement()) return;
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    policyContext = await browser.newContext();
    const page = await policyContext.newPage();
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const policy = await page.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
      data: { config: { browserLessonLock: "strict" } },
    });
    expect(policy.ok()).toBeTruthy();
  });

  test.afterAll(async () => {
    if (policyContext) {
      const page = await policyContext.newPage();
      const learnerId = resolvedId("learner.alpha", "learnerId")!;
      await page.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
        data: { config: { browserLessonLock: "save_and_exit" } },
      });
      await policyContext.close();
      policyContext = null;
    }
  });

  test("strict mode keeps the learner in the lesson until guardian release", async ({ redactedPage: page }) => {
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);

    await page.goto("/learner/stage/nova");
    await expect(page.getByTestId("focus-guard-card")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("focus-guard-ask-unlock")).toBeVisible();
    await expect(page.getByTestId("focus-guard-save-exit")).toHaveCount(0);
  });

  test("save-and-exit remains available and terminal release succeeds in ordinary mode", async ({ redactedPage: page }) => {
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const policy = await page.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
      data: { config: { browserLessonLock: "save_and_exit" } },
    });
    expect(policy.ok()).toBeTruthy();
    await page.goto("/learner/stage/nova");
    await expect(page.getByTestId("focus-guard-card")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("focus-guard-save-exit")).toBeVisible();
    await page.getByTestId("focus-guard-save-exit").click();
    await expect(page).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
  });
});
