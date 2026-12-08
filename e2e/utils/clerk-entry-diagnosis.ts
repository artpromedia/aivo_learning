/**
 * What a Clerk sign-in driver should conclude when its entry screen is not the
 * one it expected. Pure and dependency-free: `node --test` loads it directly
 * (utils/clerk-entry-diagnosis.test.ts) and the Playwright drivers in
 * utils/clerk-journey.ts import the same functions.
 *
 * Deploy — Staging run 44560008297 (J13) is the incident behind both halves:
 *
 *   - the unified start's address field never rendered, because a Clerk
 *     session had survived a cookie clear and /signin resolved it at once. The
 *     driver's unbounded `fill` waited out the whole test, and the test
 *     timeout then killed the journey's own cleanup;
 *   - on the retry Clerk answered the sign-in create with 403, and the driver
 *     reported "rate limit" because the app shows the same "try again in a few
 *     minutes" alert for both. It slept through two quota windows that could
 *     not help.
 */

/** Clerk's last answer to a sign-in create (POST /v1/client/sign_ins), when it was observed. */
export interface ClerkSignInAnswer {
  status: number;
  /** `errors[0].code` from the response body, when it could be read. */
  code: string | null;
}

export type CodeSendVerdict = "rate_limited" | "refused" | "unknown";

/** True for the sign-in CREATE only, not for the `/sign_ins/<id>/…` follow-ups. */
export function isClerkSignInCreate(method: string, url: string): boolean {
  if (method.toUpperCase() !== "POST") return false;
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  return /\/v1\/client\/sign_ins\/?$/.test(pathname);
}

/**
 * - 429, or Clerk's `too_many_requests`: the shared instance's quota. Waiting helps.
 * - any other 4xx: Clerk refused THIS identifier. Waiting out a quota window does not help.
 * - nothing observed, a success, or a 5xx: not enough to say. The caller keeps its own reading.
 */
export function classifyCodeSend(answer: ClerkSignInAnswer | null): CodeSendVerdict {
  if (!answer) return "unknown";
  if (answer.status === 429 || answer.code === "too_many_requests") return "rate_limited";
  if (answer.status >= 400 && answer.status < 500) return "refused";
  return "unknown";
}

/** The error a driver throws when Clerk refused the sign-in create for the identifier it was given. */
export function describeCodeSendRefusal(answer: ClerkSignInAnswer): string {
  const code = answer.code ?? "error code not read";
  const missing =
    answer.code === "form_identifier_not_found"
      ? " Clerk has no account for this address. Account entry v2 never creates one from sign-in " +
        "(the release imports adults first), so the fixture's Clerk account must exist before the " +
        "journey (utils/clerk-fixture-users.ts), or a new parent must use family sign-up."
      : "";
  const locked =
    answer.code === "user_locked"
      ? " The Clerk user is locked. AIVO locks the Clerk account when the AIVO account is deactivated " +
        "(identity-svc reconcileClerkDeactivations), and it stays locked until identity-svc unlocks it " +
        "on reactivation or Clerk's lockout window ends."
      : "";
  return (
    `clerk-sign-in-refused: Clerk answered the sign-in create with HTTP ${answer.status} (${code}) ` +
    `for this identifier.${missing}${locked} This is not the shared instance's rate limit, so the driver did ` +
    `not wait out a quota window.`
  );
}

/** What the page was showing when the unified start's address field failed to render. */
export interface StartScreenFacts {
  /** `page.url()`. Only its pathname is ever put in a message. */
  url: string;
  /** `[data-testid="auth-lifecycle-card"]` is visible. */
  lifecycleCard: boolean;
}

/** The error a driver throws when /signin never offered the address field within its budget. */
export function describeMissingStartField(facts: StartScreenFacts, budgetMs: number): string {
  let pathname = "an unreadable URL";
  try {
    pathname = new URL(facts.url).pathname;
  } catch {
    // keep the fallback
  }
  if (facts.lifecycleCard) {
    return (
      `clerk-session-still-live: the address field never rendered within ${budgetMs}ms because ` +
      `${pathname} had already resolved a session and is showing the lifecycle card. A Clerk session ` +
      `from an earlier sign-in in this browser context is still alive. To sign in again as a fresh ` +
      `visitor, leave the app page first (about:blank) and then clear cookies: clerk-js on a live ` +
      `page writes its session cookies back.`
    );
  }
  return (
    `clerk-start-not-rendered: the address field never rendered within ${budgetMs}ms at ${pathname}, ` +
    `and no lifecycle card is showing. Read the page snapshot in the report for what is.`
  );
}
