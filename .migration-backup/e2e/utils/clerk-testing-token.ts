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
 * Flip every captcha_bypass=false the Frontend API piggybacks in a JSON
 * body. @clerk/testing's own handler flips only the top-level
 * `response.captcha_bypass` / `client.captcha_bypass` — and that gap is
 * exactly how Deploy — Staging run 32641738876 still wedged with the token
 * attached and honored: the enumeration-safe journey signs in with an
 * unknown address, sign_ins answers 422 form_identifier_not_found, and that
 * ERROR body carries `meta.client.captcha_bypass: false`. clerk-js adopts
 * the piggybacked meta.client as its freshest client state, so the bypass
 * granted on the earlier 200s is reset right before the app pivots to
 * signUp.create — which then renders the interactive Turnstile and waits
 * forever. Flipping meta.client too keeps the bypass alive across the
 * pivot; the testing token on the subsequent sign_ups request makes the
 * Frontend API accept it captcha-free.
 */
function flipCaptchaBypass(json: unknown): void {
  if (typeof json !== "object" || json === null) return;
  const doc = json as { response?: unknown; client?: unknown; meta?: { client?: unknown } };
  for (const holder of [doc.response, doc.client, doc.meta?.client]) {
    if (typeof holder === "object" && holder !== null && (holder as { captcha_bypass?: unknown }).captcha_bypass === false) {
      (holder as { captcha_bypass: boolean }).captcha_bypass = true;
    }
  }
}

const ARMED_CONTEXTS = new WeakSet<object>();

/**
 * Our own FAPI interception — the same mechanics as @clerk/testing's
 * setupClerkTestingToken (append __clerk_testing_token to every Frontend-API
 * request; flip captcha_bypass in the response) PLUS the meta.client flip
 * its handler misses on error bodies (see flipCaptchaBypass). Idempotent per
 * browser context.
 */
async function installFapiRoute(page: Page): Promise<void> {
  const context = page.context();
  if (ARMED_CONTEXTS.has(context)) return;
  const fapi = process.env.CLERK_FAPI;
  if (!fapi) throw new Error("CLERK_FAPI unset — clerkSetup must complete before the FAPI route installs");
  ARMED_CONTEXTS.add(context);
  const escaped = fapi.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await context.route(new RegExp(`^https://${escaped}/v1/.*$`), async (route) => {
    const url = new URL(route.request().url());
    const token = process.env.CLERK_TESTING_TOKEN;
    if (token) url.searchParams.set("__clerk_testing_token", token);
    try {
      const response = await route.fetch({ url: url.toString() });
      let json: unknown;
      try {
        json = await response.json();
      } catch {
        // Non-JSON (e.g. the 307 handshake redirect) passes through untouched.
        await route.fulfill({ response });
        return;
      }
      flipCaptchaBypass(json);
      await route.fulfill({ response, json: json as Record<string, unknown> });
    } catch {
      // Interception must never be the reason a journey dies: fall back to
      // letting the request through with the token still appended.
      await route.continue({ url: url.toString() }).catch(() => {});
    }
  });
}

/**
 * Arm the page's browser context with the testing token. Returns whether the
 * bypass is active (false = not configured; the caller proceeds bare).
 */
export async function armClerkTestingToken(page: Page): Promise<boolean> {
  setupState ??= ensureSetup();
  const armed = await setupState;
  if (!armed) return false;
  await installFapiRoute(page);
  return true;
}
