import { expect, type BrowserContext } from "@playwright/test";
import { mintCookie, SEEDED } from "./session";

/**
 * UI-journey provisioning (WS6) — set up a learner so the REAL sign-in UI can
 * log them in, using only the app's own write paths:
 *
 *   1. POST /api/parent/learners/:id/pin        (guardian sets the stage PIN —
 *      the same endpoint onboarding's Create-PIN step calls; scrypt-hashes into
 *      the web-local store because the harness runs without IDENTITY_SVC_URL)
 *   2. POST /api/auth/learner-profiles          (registers the learner on THIS
 *      device — writes the httpOnly `aivo_learner_profiles` cookie the
 *      server-rendered /signin/learner chooser resolves tiles from)
 *
 * The parent session used for provisioning is a minted cookie (existing
 * harness convention, same as every API spec); it is REMOVED before the
 * journey starts, so the learner's `aivo_session` can only come from the real
 * PIN-pad login. The device cookie survives — exactly like a family tablet
 * where a parent set things up earlier.
 */

export const UI_LEARNER = {
  id: "liam",
  name: "Liam",
  pin: "4321",
  guardianUserId: SEEDED.parent, // ppl-sarah — in liam's seeded guardianIds
} as const;
export type UiLearner = { id: string; name: string; pin: string; guardianUserId?: string };

const SESSION_COOKIE = "aivo_session";
const DEVICE_COOKIE = "aivo_learner_profiles";

/**
 * Provision the learner PIN + device profile inside `context`'s cookie jar,
 * then strip every session cookie so only the device registration remains.
 * Idempotent — safe to call once per test.
 */
export async function provisionLearnerForUiLogin(
  context: BrowserContext,
  baseURL: string,
  learner: UiLearner = UI_LEARNER,
): Promise<void> {
  const url = new URL(baseURL);
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: mintCookie("parent").split("=").slice(1).join("="),
      domain: url.hostname,
      path: "/",
    },
  ]);

  // context.request shares the browser cookie jar, so the device-profile
  // Set-Cookie lands where the page will read it.
  const pinRes = await context.request.post(
    `/api/parent/learners/${learner.id}/pin`,
    { data: { pin: learner.pin } },
  );
  expect(pinRes.status(), "guardian PIN write must succeed").toBe(200);

  const profileRes = await context.request.post("/api/auth/learner-profiles", {
    data: { learnerId: learner.id },
  });
  expect(profileRes.status(), "device profile registration must succeed").toBe(200);

  // Drop the parent session (and anything else) but KEEP the device cookie:
  // the journey must start signed out.
  const all = await context.cookies();
  const device = all.filter((c) => c.name === DEVICE_COOKIE);
  expect(device.length, "device profile cookie must exist after registration").toBeGreaterThan(0);
  await context.clearCookies();
  await context.addCookies(device);
}

/** True once the context carries a real `aivo_session` cookie minted by the app. */
export async function hasSessionCookie(context: BrowserContext): Promise<boolean> {
  const cookies = await context.cookies();
  return cookies.some((c) => c.name === SESSION_COOKIE && c.value.length > 0);
}
