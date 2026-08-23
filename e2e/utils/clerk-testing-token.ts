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

/**
 * The publishable key the DEPLOYED app actually ships — read from the live
 * page, never from a repository secret. Run 32637976010 proved why: the
 * token was minted and the FAPI route installed, yet the trace showed ZERO
 * requests carrying __clerk_testing_token, because the interception pattern
 * derives its host from the publishable key it was given and the
 * NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY repository secret decodes to a
 * DIFFERENT host than the one baked into the deployed bundle
 * (rare-beagle-802.clerk.accounts.dev, verified in the page HTML). The
 * browser called the real host, the route watched the wrong one, Turnstile
 * rendered, and the OTP screen never came. Publishable keys are public by
 * design, and the page IS the deployment under test — so the page is the
 * only honest source. Env keys remain the fallback when discovery fails.
 */
async function discoverPublishableKey(): Promise<string | undefined> {
  const base = process.env.E2E_BASE_URL;
  if (!base) return undefined;
  try {
    const res = await fetch(new URL("/signin", base), { redirect: "follow" });
    const html = await res.text();
    return /pk_(?:test|live)_[A-Za-z0-9]+/.exec(html)?.[0] ?? undefined;
  } catch {
    return undefined;
  }
}

async function ensureSetup(): Promise<boolean> {
  if (!clerkTestingConfigured()) return false;
  const { clerkSetup } = await import("@clerk/testing/playwright");
  const discovered = await discoverPublishableKey();
  // Mints the token once per worker process and stores CLERK_FAPI +
  // CLERK_TESTING_TOKEN in process.env for setupClerkTestingToken.
  await clerkSetup(discovered ? { publishableKey: discovered } : undefined);
  // The FAPI host is public (it is in every page load); log it so a
  // mismatch is diagnosable from the job log instead of a trace dig.
  console.log(
    `clerk testing token armed — FAPI ${process.env.CLERK_FAPI ?? "?"} ` +
      `(publishable key ${discovered ? "discovered from the deployed page" : "from env"})`,
  );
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
