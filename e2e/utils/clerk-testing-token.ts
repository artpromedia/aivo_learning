import type { Page } from "@playwright/test";

/**
 * Clerk Testing Tokens — the documented bypass for Clerk's bot protection in
 * automated browsers (https://clerk.com/docs/testing/playwright).
 *
 * Why this exists (Deploy — Staging run 32615740477, attempt 3, e85d599):
 * the exchange-contract history-scrub journey timed out twice waiting for
 * auth-clerk-code-input, and the failure screenshot shows the sign-in card
 * wedged behind an INTERACTIVE Cloudflare Turnstile widget ("Verify you are
 * human", unchecked, CTA spinning). Clerk escalates its bot challenge for
 * datacenter runner IPs, signIn.create then blocks on a CAPTCHA a headless
 * browser can never solve, and the OTP screen never appears — a 45s generic
 * timeout that reads like a product regression but is pure environment.
 *
 * The supported fix: mint a testing token from the instance's secret key
 * (BAPI /testing_tokens) and append `__clerk_testing_token` to every
 * Frontend-API request, which makes Clerk skip bot detection for exactly
 * this run. @clerk/testing implements both halves: clerkSetup() mints the
 * token (env: CLERK_SECRET_KEY + NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, its
 * native precedence) and setupClerkTestingToken({ page }) installs the
 * context-scoped FAPI route (idempotent — the package dedupes per context).
 *
 * Fail-soft by design: with neither CLERK_SECRET_KEY nor CLERK_TESTING_TOKEN
 * in the env this module is a NO-OP and the drivers behave exactly as
 * before — submitTestOtp then names the Turnstile cause honestly if the
 * challenge fires. Half-provisioned (secret key without any publishable
 * key) fails loudly out of clerkSetup instead of silently running bare,
 * matching the repo's set-both-or-neither posture.
 */
let setupState: Promise<boolean> | null = null;

/** Whether the env carries enough to arm testing tokens at all. */
export function clerkTestingConfigured(): boolean {
  return Boolean(process.env.CLERK_SECRET_KEY || process.env.CLERK_TESTING_TOKEN);
}

async function ensureSetup(): Promise<boolean> {
  if (!clerkTestingConfigured()) return false;
  const { clerkSetup } = await import("@clerk/testing/playwright");
  // Mints the token once per worker process and stores CLERK_FAPI +
  // CLERK_TESTING_TOKEN in process.env for setupClerkTestingToken.
  await clerkSetup();
  return true;
}

/**
 * Arm the page's browser context with the testing token. Returns whether the
 * bypass is active (false = not configured; the caller proceeds bare).
 */
export async function armClerkTestingToken(page: Page): Promise<boolean> {
  setupState ??= ensureSetup();
  const armed = await setupState;
  if (!armed) return false;
  const { setupClerkTestingToken } = await import("@clerk/testing/playwright");
  await setupClerkTestingToken({ page });
  return true;
}
