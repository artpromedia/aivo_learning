import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { armClerkTestingToken, clerkTestingConfigured } from "./clerk-testing-token";
import { assertPasswordlessInstancePolicy } from "./clerk-instance-preflight";
import { ensureClerkFixtureUser } from "./clerk-fixture-users";
import { msUntilUsableStep, totp, totpCounter } from "./totp";
import {
  classifyCodeSend,
  describeCodeSendRefusal,
  describeMissingStartField,
  isClerkSignInCreate,
  type ClerkSignInAnswer,
} from "./clerk-entry-diagnosis";
import {
  STEP_UP_DIAGNOSTIC_TIMEOUT_MS,
  collectStepUpStartDiagnostics,
  readBoundedRefusalText,
} from "./step-up-diagnosis";
import { AcceptInviteRefusalError, classifyAcceptInvite } from "./accept-invite-diagnosis";
import { V2_INVITATION_HEADING } from "./invitation-posture";
// OTP timeout budgets (red-team §A): the shared, dependency-free ladder in
// utils/otp-budget.ts — re-exported so journeys import ONE module. The
// module-load assert lives there; the per-journey enforcement is below.
import {
  OTP_SCREEN_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERY_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERIES,
  OTP_DRIVER_MAX_WAIT_MS,
  OTP_EXCHANGE_BUDGET_MS,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  EXCHANGE_DEFAULT_TIMEOUT_MS,
} from "./otp-budget";

export {
  OTP_SCREEN_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERY_WAIT_MS,
  OTP_RATE_LIMIT_RECOVERIES,
  OTP_DRIVER_MAX_WAIT_MS,
  OTP_EXCHANGE_BUDGET_MS,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  EXCHANGE_DEFAULT_TIMEOUT_MS,
};
export { PASSWORD_JOURNEY_TEST_TIMEOUT_MS } from "./otp-budget";

/**
 * WS-6 — shared helpers for the Clerk adult-auth journey matrix
 * (tests/staging/clerk-adult-journeys.spec.ts).
 *
 * Three concerns live here so the 19 journeys stay declarative:
 *
 *   1. FIXTURE CLIENT — the identity-svc WS-6 seams
 *      (services/identity-svc/src/routes/test-helpers.ts), reached the same
 *      way the deterministic fixture controller reaches every fixture route
 *      (scripts/ops/staging-fixture-controller.mts): through the deployed
 *      BFF at `{E2E_BASE_URL}/api/bff/identity/api/__test__/…` with the
 *      `x-fixture-auth` shared secret. The token comes from
 *      E2E_FIXTURE_AUTH_TOKEN (falling back to FIXTURE_AUTH_TOKEN, the name
 *      the controller itself reads). A 404 from these routes means the
 *      deployment's IDENTITY_TEST_MODE/FIXTURE_AUTH_TOKEN posture is dark —
 *      surfaced with the controller's own `staging-test-mode:` phrasing, never
 *      a silent pass.
 *
 *   2. SIGN-IN DRIVERS — real-browser walks of the unified Clerk surfaces
 *      (/signin → email / phone / password), using Clerk TEST MODE
 *      identifiers only: addresses containing `+clerk_test` and
 *      `+1…55501…`-style numbers short-circuit delivery on a development
 *      instance and accept the fixed OTP 424242. The OTP drivers are gated on
 *      E2E_CLERK_TEST_MODE=1 and refuse non-test identifiers outright, so a
 *      misconfigured run can never spray codes at a real inbox.
 *
 *   3. THE ASSERTION PACK — `assertClerkJourney` pins the invariants every
 *      flow in the WS-6 matrix converges on: Clerk authenticated, exchange
 *      status, "AIVO JWT sub is the existing AIVO UUID", role/tenant FROM
 *      AIVO (the /api/auth/clerk/session response body — identity-svc is the
 *      only authority; nothing here ever reads a role off the client), family
 *      data present, no duplicate user/tenant rows, and the audit event where
 *      the journey defines one. Every failure message names the journey and
 *      the invariant so a red staging run reads as a verdict, not a stack.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Environment
// ─────────────────────────────────────────────────────────────────────────────

/** Shared secret for the /api/__test__ fixture routes (x-fixture-auth). */
export const FIXTURE_AUTH_TOKEN =
  process.env.E2E_FIXTURE_AUTH_TOKEN ?? process.env.FIXTURE_AUTH_TOKEN;

/** Clerk development-instance test mode (fixed OTP, no real delivery). */
export const CLERK_TEST_MODE = process.env.E2E_CLERK_TEST_MODE === "1";

/** The fixed one-time code every +clerk_test identifier verifies with. */
export const CLERK_TEST_OTP = "424242";

/**
 * Fail fast when the ENCLOSING Playwright test cannot fit the OTP driver's
 * worst-case recovery: a journey killed mid-quota-sleep reads as a product
 * regression; this reads as the config error it is. timeout 0 = unlimited.
 */
function assertOtpBudgetFits(): void {
  let timeout: number;
  try {
    timeout = test.info().timeout;
  } catch {
    return; // not inside a test (ad-hoc script use) — nothing to check
  }
  if (timeout !== 0 && timeout < OTP_JOURNEY_TEST_TIMEOUT_MS) {
    throw new Error(
      `otp-budget: this test's Playwright timeout is ${timeout}ms but the OTP driver's ` +
        `rate-limit recovery needs ${OTP_JOURNEY_TEST_TIMEOUT_MS}ms (worst case ` +
        `${OTP_DRIVER_MAX_WAIT_MS}ms of waits + the exchange). Run it in a project with ` +
        `timeout: ${OTP_JOURNEY_TEST_TIMEOUT_MS} (staging-clerk-chromium) or call ` +
        `test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS) — do not raise the GLOBAL timeout.`,
    );
  }
}

const FIXTURE_HEADER = "x-fixture-auth";
const IDENTITY_FIXTURES = "/api/bff/identity/api/__test__";

/** Mirrors the controller's honest-failure class for a dark fixture route. */
const FIXTURES_DARK =
  "staging-test-mode: identity-svc is not exposing /api/__test__ fixture routes — " +
  "enable IDENTITY_TEST_MODE=1 and FIXTURE_AUTH_TOKEN in infra/helm/aivo-service/values-staging.yaml";

function fixtureHeaders(): Record<string, string> {
  if (!FIXTURE_AUTH_TOKEN) {
    throw new Error(
      "fixture-auth: E2E_FIXTURE_AUTH_TOKEN not provided — staging fixture routes stay dark without it",
    );
  }
  return { [FIXTURE_HEADER]: FIXTURE_AUTH_TOKEN, "content-type": "application/json" };
}

async function fixturePost<T>(
  api: APIRequestContext,
  route: string,
  data: Record<string, unknown>,
): Promise<T> {
  const res = await api.post(`${IDENTITY_FIXTURES}/${route}`, {
    headers: fixtureHeaders(),
    data,
  });
  if (res.status() === 404) throw new Error(FIXTURES_DARK);
  if (res.status() >= 400) {
    throw new Error(`fixture ${route} answered ${res.status()}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixture client — POST clerk-cohort / GET clerk-state (+ mint-invite)
// ─────────────────────────────────────────────────────────────────────────────

export type ClerkCohortKind =
  | "pre_clerk_parent"
  | "ledger_prelink"
  | "identity_link"
  | "duplicate_email"
  | "duplicate_phone"
  | "staff"
  | "platform_prelink"
  | "deactivate"
  | "suspend_tenant"
  | "pin_tenant"
  | "b2b_legacy_member"
  | "parent_multi_learners"
  | "unlink_parent_learner"
  | "restore_parent_learner";

export interface CohortSeedResult {
  userId?: string;
  tenantId?: string;
  userIds?: string[];
  learnerIds?: string[];
  unlinkedLearnerId?: string;
  restoredLearnerId?: string;
}

/** Seed one WS-6 cohort precondition. Idempotent per the route's contract. */
export function seedCohort(
  api: APIRequestContext,
  body: { kind: ClerkCohortKind } & Record<string, unknown>,
): Promise<CohortSeedResult> {
  return fixturePost<CohortSeedResult>(api, "clerk-cohort", body);
}

export interface ClerkStateResult {
  usersByEmail?: Array<{ userId: string; role: string; tenantId: string | null; deactivated: boolean }>;
  tenantCount?: number;
  tenants?: Array<{ id: string; status: string | null; authProvider: string | null }>;
  links?: Array<{ userId: string; status: string; migrationSource: string | null }>;
  auditEvents?: string[];
}

/** Read-side journey assertions: users/tenants by email, links/audit by subject. */
export async function clerkState(
  api: APIRequestContext,
  query: { email?: string; subject?: string },
): Promise<ClerkStateResult> {
  const params = new URLSearchParams();
  if (query.email) params.set("email", query.email);
  if (query.subject) params.set("subject", query.subject);
  const res = await api.get(`${IDENTITY_FIXTURES}/clerk-state?${params.toString()}`, {
    headers: fixtureHeaders(),
  });
  if (res.status() === 404) throw new Error(FIXTURES_DARK);
  if (res.status() >= 400) {
    throw new Error(`fixture clerk-state answered ${res.status()}: ${await res.text()}`);
  }
  return (await res.json()) as ClerkStateResult;
}

export type MintableInviteRole = "TEACHER" | "CAREGIVER" | "THERAPIST";

/** Mint a district-console-equivalent new-account invitation (raw token in the response ONLY). */
export function mintInvite(
  api: APIRequestContext,
  input: { email: string; role: MintableInviteRole; ttlMinutes?: number },
): Promise<{ token: string; publicRef?: string; expiresAt: string; kind: "identity" }> {
  return fixturePost(api, "mint-invite", input);
}

/**
 * Reactivation seam: /api/__test__/seed-parent resets deactivatedAt to null
 * for an existing PARENT fixture (same tenant — the `E2E Family <email>`
 * name both routes derive) AND restores any Clerk identity link the
 * deactivation reconcile suspended (the inverse of reconcileClerkDeactivations)
 * — otherwise a suspended link leaks across runs and the exchange keeps
 * refusing the reactivated account at gate 1. The deactivated-account journey
 * restores its fixture through this in `finally` so the suite is re-runnable.
 */
export async function reactivateParent(
  api: APIRequestContext,
  input: { email: string; password: string },
): Promise<void> {
  // The BFF only forwards /api/__test__/* when x-fixture-auth clears the web
  // fixture gate; without it the proxy answers 404 before identity-svc sees it.
  const res = await api.post(`${IDENTITY_FIXTURES}/seed-parent`, {
    headers: fixtureHeaders(),
    data: input,
  });
  if (res.status() === 404) throw new Error(FIXTURES_DARK);
  if (res.status() >= 400) {
    throw new Error(`fixture seed-parent answered ${res.status()}: ${await res.text()}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Exchange capture — the /api/auth/clerk/session seam
// ─────────────────────────────────────────────────────────────────────────────

export interface ExchangeSessionBody {
  user?: { id: string; email: string | null; name: string | null; role: string; tenantId: string | null };
  availableRoles?: string[];
  contexts?: { workspaces?: unknown[]; learners?: Array<{ id: string; name: string }>; schools?: string[] };
  onboarding?: { state: string; isNewUser: boolean; resolution: string };
  error?: string;
}

export interface ExchangeCapture {
  status: number;
  body: ExchangeSessionBody | null;
}

const EXCHANGE_PATH = "/api/auth/clerk/session";

/**
 * Run `act` (which triggers the browser's context exchange) and resolve with
 * the first TERMINAL POST /api/auth/clerk/session response. The client state
 * machine auto-retries 429/5xx (and retries a single 401 after a token
 * refresh), so transient statuses are skipped rather than reported — the
 * capture reflects the verdict the UI acted on, not a hiccup en route.
 */
/**
 * Pending holdExchange gates, keyed by page. captureExchange's route handler
 * awaits the gate before forwarding the FIRST exchange request, which is what
 * lets both seams share ONE route registration (two independent page.route
 * handlers on the same path cannot compose: whichever runs first either
 * swallows the response or bypasses the other via route.continue()).
 */
const EXCHANGE_HOLDS = new WeakMap<Page, { run: () => Promise<void> }>();

export async function captureExchange(
  page: Page,
  act: () => Promise<void>,
  timeoutMs = EXCHANGE_DEFAULT_TIMEOUT_MS,
): Promise<ExchangeCapture> {
  // ROUTE-based capture, not a response listener (Deploy — Staging run
  // 32671260190): the genuine history scrub (red-team §B) makes the app
  // REPLACE-navigate the instant the exchange succeeds, and a document
  // navigation evicts the fetch response body — response.json() from a
  // page.on("response") listener then loses the race intermittently and the
  // capture came back {status: 200, body: null}, failing the UUID/bootstrap
  // assertions with `undefined` on journeys that actually PASSED on the
  // wire (J2/J4/J5/J6/J8/J9/J10, flaky across retries). Intercepting the
  // request reads the body in Node BEFORE the browser ever sees the
  // response, so the navigation can never evict it.
  const pattern = `**${EXCHANGE_PATH}`;
  let attempts = 0;
  // The client's own attempt ceiling (apps/web/src/lib/auth/clerk-exchange-client.ts):
  // the first attempt plus three automatic retries for transient failures,
  // plus at most one extra attempt after a first-attempt 401 (token refresh)
  // and one after a 429 (bounded Retry-After) — neither consumes a retry.
  // Once the client has spent its last attempt on a retryable status it
  // renders its failed card and never calls again, so the capture resolves
  // with THAT status instead of waiting out its whole timeout: Deploy —
  // Staging #1089 J10 burned 2 × 200 s on four Cloudflare 502s before the
  // status could be read from the trace.
  let refreshAttempt = false;
  let rateLimitAttempt = false;
  let settled = false;
  let resolveTerminal!: (v: ExchangeCapture) => void;
  let rejectTerminal!: (err: Error) => void;
  const terminal = new Promise<ExchangeCapture>((resolve, reject) => {
    resolveTerminal = resolve;
    rejectTerminal = reject;
  });
  const cleanup = () => {
    settled = true;
    clearTimeout(timer);
    page.off("response", onSignUpAttempt);
    void page.unroute(pattern, onExchangeRoute).catch(() => {});
  };
  const timer = setTimeout(() => {
    cleanup();
    rejectTerminal(new Error(`no terminal POST ${EXCHANGE_PATH} response within ${timeoutMs}ms`));
  }, timeoutMs);
  const onExchangeRoute = async (route: import("@playwright/test").Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    // The deterministic-subject seam: a pending holdExchange gate runs its
    // prepare() BEFORE the first exchange request reaches the server.
    const hold = EXCHANGE_HOLDS.get(page);
    if (hold) await hold.run();
    attempts += 1;
    let status: number;
    let body: ExchangeSessionBody | null = null;
    try {
      const response = await route.fetch();
      status = response.status();
      try {
        body = (await response.json()) as ExchangeSessionBody;
      } catch {
        body = null; // non-JSON terminal body — capture the status regardless
      }
      await route.fulfill({ response });
    } catch {
      // The fetch itself failed (context tearing down) — let the browser try.
      await route.fallback().catch(() => {});
      return;
    }
    if (status === 401 && attempts === 1) refreshAttempt = true;
    if (status === 429) rateLimitAttempt = true;
    const retryable = status === 429 || status >= 500 || (status === 401 && attempts === 1);
    const ceiling = 4 + (refreshAttempt ? 1 : 0) + (rateLimitAttempt ? 1 : 0);
    if (retryable && attempts < ceiling) return; // the client will retry — wait for its verdict
    if (settled) return;
    cleanup();
    resolveTerminal({ status, body });
  };
    // Deploy — Staging run 32649371231: with the testing token finally
    // clearing bot protection end to end, the journey STILL burned its whole
    // timeout — attempt_verification ACCEPTED the code but held the sign-up
    // at missing_requirements (missing_fields: ["password"]) because the
    // staging Clerk instance demands a password the passwordless email-code
    // pivot never collects. No session, no exchange, ever; the app rendered
    // its designed "couldn't finish setting up" card (clerk-errors.ts
    // signUpBlockedField). Detect that terminal state on the wire and name
    // the INSTANCE-CONFIG cause instantly instead of a mute exchange timeout.
    const onSignUpAttempt = (resp: import("@playwright/test").Response) => {
      if (!/\/v1\/client\/sign_ups\/[^/]+\/attempt_verification/.test(resp.url())) return;
      void resp
        .json()
        .catch(() => null)
        .then((body) => {
          if (settled) return;
          const doc = (body as { response?: { status?: string; missing_fields?: string[] } } | null)
            ?.response;
          if (!doc || doc.status !== "missing_requirements") return;
          const missing = Array.isArray(doc.missing_fields) && doc.missing_fields.length > 0
            ? doc.missing_fields.join(", ")
            : "unknown";
          cleanup();
          rejectTerminal(
            new Error(
              `clerk-instance-config: the verification code was ACCEPTED but Clerk held the ` +
                `sign-up at missing_requirements (missing: ${missing}) — the instance requires ` +
                `fields the passwordless email-code flow never collects, so the enumeration-safe ` +
                `sign-up pivot can never mint a session and the exchange will never fire. Fix the ` +
                `Clerk instance for this deployment (Dashboard → Configure → Email, phone, ` +
                `username): set "${missing}" to not required — email verification code stays the ` +
                `authentication factor. The app showed its designed "couldn't finish setting up" ` +
                `card, exactly as clerk-errors.ts documents for this misconfiguration.`,
            ),
          );
        });
    };
  await page.route(pattern, onExchangeRoute);
  page.on("response", onSignUpAttempt);
  try {
    await act();
  } catch (err) {
    cleanup();
    // Prevent an unhandled rejection if a response listener already rejected terminal.
    terminal.catch(() => {});
    throw err;
  }
  return terminal;
}

/**
 * Hold the FIRST exchange request while `prepare` runs, then release it.
 * This is the deterministic-subject seam: after Clerk verification the
 * browser owns a session token naming the REAL issuer + subject, and the
 * exchange has not landed yet — so `prepare` can read those claims
 * (clerkTokenClaims) and seed subject-keyed fixtures (ledger_prelink,
 * identity_link) that the very first resolution then honours. Returns a
 * promise that rejects with `prepare`'s failure so a broken seed fails the
 * test with the fixture error, never a downstream mystery.
 */
export function holdExchange(
  page: Page,
  prepare: (page: Page) => Promise<void>,
): { released: Promise<void> } {
  // No route of its own any more: captureExchange owns the ONE exchange
  // route (see its route-based-capture rationale) and awaits this gate
  // before forwarding the first request. Two page.route handlers on the
  // same path cannot compose — route.continue() from one bypasses the
  // other entirely, which would silently break either the hold or the
  // body capture depending on registration order.
  let resolveReleased!: () => void;
  let rejectReleased!: (err: unknown) => void;
  const released = new Promise<void>((res, rej) => {
    resolveReleased = res;
    rejectReleased = rej;
  });
  let held = false;
  EXCHANGE_HOLDS.set(page, {
    run: async () => {
      if (held) return;
      held = true;
      EXCHANGE_HOLDS.delete(page);
      try {
        await prepare(page);
        resolveReleased();
      } catch (err) {
        // Always release: a failed prepare still lets the flow terminate so
        // the test fails on the seeding error instead of a hung exchange.
        rejectReleased(err);
      }
    },
  });
  return { released };
}

/**
 * The browser's current Clerk session token claims — {iss, sub} — read from
 * the page's own Clerk client. Deterministic: on a Clerk development instance
 * the same +clerk_test identifier always resolves to the same Clerk user, so
 * `sub` is stable run over run. Retries around navigation (the exchange
 * routes onward the moment it succeeds).
 */
export async function clerkTokenClaims(page: Page): Promise<{ iss: string; sub: string }> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await page.evaluate(async () => {
        const g = globalThis as unknown as {
          Clerk?: { session?: { getToken(): Promise<string | null> } };
          atob(s: string): string;
        };
        for (let i = 0; i < 50; i++) {
          const token = await g.Clerk?.session?.getToken?.().catch(() => null);
          if (token) {
            const payload = JSON.parse(
              g.atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")),
            ) as { iss?: unknown; sub?: unknown };
            return { iss: String(payload.iss), sub: String(payload.sub) };
          }
          await new Promise((r) => setTimeout(r, 200));
        }
        throw new Error("no Clerk session token available in the page");
      });
    } catch (err) {
      lastErr = err; // execution context destroyed by navigation — retry
      await page.waitForTimeout(500);
    }
  }
  throw new Error(`could not read Clerk token claims from the page: ${String(lastErr)}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sign-in drivers (Clerk TEST MODE only)
// ─────────────────────────────────────────────────────────────────────────────

function requireTestModeIdentifier(kind: "email" | "phone", identifier: string): void {
  if (!CLERK_TEST_MODE) {
    throw new Error(
      `signInWithClerk*: E2E_CLERK_TEST_MODE=1 is required to drive Clerk OTP flows — ` +
        `refusing to send a real ${kind} verification`,
    );
  }
  const isTest =
    kind === "email" ? identifier.includes("+clerk_test") : /^\+\d*55501\d\d$/.test(identifier);
  if (!isTest) {
    throw new Error(
      `signInWithClerk*: "${identifier}" is not a Clerk test-mode ${kind} ` +
        `(${kind === "email" ? "+clerk_test address" : "…55501XX number"}) — refusing to drive it`,
    );
  }
}

interface OtpScreen {
  /** The one real code input. */
  input: Locator;
  /** The control that submits the code. */
  submit: Locator;
  /** Names the screen in failure messages (a test id or a short description). */
  name: string;
  /**
   * The v1 screens submit themselves once six digits are in; account entry v2
   * does not, so its submit must be clicked and must be enabled.
   */
  autoSubmits: boolean;
  /**
   * Account entry v2 is enumeration-safe: when Clerk refuses the sign-in
   * create it still shows the code screen, and any code then fails. Check
   * Clerk's own answer once the screen is up instead of typing into a dead end.
   */
  refusalStillShowsScreen: boolean;
}

/** Submit the 6-digit test code on the shared verify screen. `fill` completes the
 *  OTP input which auto-verifies; the explicit CTA click is a belt-and-braces
 *  fallback and is swallowed when auto-verify already made it busy.
 *
 *  Rate-limit recovery: the shared dev instance throttles sign-in creates
 *  under matrix load — the entry screen keeps its "couldn't send a code /
 *  try again in a few minutes" alert and the verify screen never mounts,
 *  which used to surface as a bare 45s locator timeout (staging #588). With
 *  a `resend` callback the driver waits out the quota window (bounded, two
 *  recoveries) and re-requests; still limited afterwards fails NAMING the
 *  limit so the gate log reads as a verdict, not a stack.
 *
 *  Account entry v2 has no auto-verify: the code step's Continue is clicked
 *  once it enables, and a refused sign-in create is named before any code
 *  is typed (see OtpScreen). */
async function submitTestOtp(
  page: Page,
  screen: OtpScreen,
  resend?: () => Promise<void>,
  lastSignIn?: () => ClerkSignInAnswer | null,
): Promise<void> {
  const codeInput = screen.input;
  const inputTestId = screen.name;
  const RATE_COPY = /try again in a few minutes|too many|couldn't send/i;
  for (let attempt = 0; ; attempt++) {
    try {
      await codeInput.waitFor({ state: "visible", timeout: OTP_SCREEN_WAIT_MS });
      break;
    } catch (err) {
      // Deploy — Staging 32615740477: this exact timeout was Clerk's bot
      // protection raising an interactive Turnstile challenge for the runner —
      // signIn.create blocked on a CAPTCHA no headless browser can solve, so
      // the OTP screen could never appear. Name that cause instead of leaving
      // a generic 45s timeout that reads like a product regression.
      //
      // Detection is FRAME-based, not locator-based: Turnstile mounts its
      // iframe inside a CLOSED shadow root, which Playwright locators cannot
      // pierce — run 32637976010 had the widget dead-center in the failure
      // screenshot while an iframe[src*=...] locator counted zero. frames()
      // is browser-level and sees every frame regardless of shadow DOM.
      const challenged = page
        .frames()
        .some((f) => f.url().includes("challenges.cloudflare.com"));
      if (challenged) {
        throw new Error(
          `clerk-bot-protection: the ${inputTestId} screen never appeared because Clerk raised an ` +
            `interactive Cloudflare Turnstile challenge for this runner${
              clerkTestingConfigured()
                ? " EVEN THOUGH a testing token was armed — verify CLERK_SECRET_KEY belongs to the same instance as the app's publishable key"
                : ". Provision CLERK_SECRET_KEY (+ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) so the journeys run under a Clerk testing token (__clerk_testing_token skips bot detection — utils/clerk-testing-token.ts), or relax bot protection for the development instance in the Clerk dashboard"
            }.`,
        );
      }
      // Clerk refused THIS identifier (Deploy — Staging run 44560008297, J13
      // retry: three 403s for a user AIVO's deactivation reconcile had locked).
      // The app shows the same "try again in a few minutes" alert for that as
      // for the quota below, so read Clerk's own answer before believing the
      // copy: a refusal is named at once instead of slept through twice.
      const answer = lastSignIn?.() ?? null;
      if (answer && classifyCodeSend(answer) === "refused") {
        throw new Error(describeCodeSendRefusal(answer));
      }
      // Shared-dev-instance quota: the entry screen keeps its "couldn't send
      // a code / try again in a few minutes" alert and the verify screen never
      // mounts. With a `resend` callback the driver waits out the window
      // (bounded, two recoveries) and re-requests; still limited afterwards
      // fails NAMING the limit so the gate log reads as a verdict, not a stack.
      const limited = await page
        .getByRole("alert")
        .filter({ hasText: RATE_COPY })
        .first()
        .isVisible()
        .catch(() => false);
      if (!limited) throw err;
      if (!resend || attempt >= OTP_RATE_LIMIT_RECOVERIES) {
        throw new Error(
          `Clerk test-instance rate limit: the code send was refused${
            resend ? ` after ${OTP_RATE_LIMIT_RECOVERIES} recovery waits` : ""
          } — the shared dev instance is throttling sign-in creates (matrix load). Not an app fault.`,
        );
      }
      await page.waitForTimeout(OTP_RATE_LIMIT_RECOVERY_WAIT_MS);
      await resend();
    }
  }
  if (screen.refusalStillShowsScreen) {
    const answer = lastSignIn?.() ?? null;
    if (answer && classifyCodeSend(answer) === "refused") {
      throw new Error(describeCodeSendRefusal(answer));
    }
  }
  await codeInput.fill(CLERK_TEST_OTP);
  if (screen.autoSubmits) {
    if (await screen.submit.isEnabled().catch(() => false)) {
      await screen.submit.click({ timeout: 2_000 }).catch(() => {});
    }
    return;
  }
  await expect(screen.submit, `${screen.name}: the code submit must enable once six digits are in`).toBeEnabled({
    timeout: METHOD_ENTRY_BUDGET_MS,
  });
  await screen.submit.click();
}

/** The v1 unified-start code screens (/signin/email and /signin/phone/verify). */
function v1OtpScreen(page: Page, inputTestId: string): OtpScreen {
  return {
    input: page.getByTestId(inputTestId),
    submit: page.getByTestId("auth-clerk-code-submit"),
    name: inputTestId,
    autoSubmits: true,
    refusalStillShowsScreen: false,
  };
}

/**
 * /signin → address → "Continue" → /signin/email (address carried) → test
 * OTP. Enumeration-safe by product design: a known address prepares a
 * sign-in code, an unknown one silently pivots to sign-up — either way the
 * SAME verify screen and the SAME exchange run, which is exactly what the
 * JIT-link and bootstrap journeys need. Resolves with the terminal exchange
 * verdict.
 *
 * The redesigned unified start (apps/web UnifiedStart, 728b6fd9) asks for the
 * address ON /signin: `#auth-start-email` is a `required` field and the
 * `auth-clerk-email-method` control is that form's submit ("Continue"), which
 * hands off to /signin/email with the address in `?email=` so the entry
 * screen is prefilled. Clicking the submit on an EMPTY field never navigates
 * (native required validation), so the address must be typed first.
 */
export async function signInWithClerkEmailCode(page: Page, email: string): Promise<ExchangeCapture> {
  requireTestModeIdentifier("email", email);
  assertOtpBudgetFits();
  // Instance-policy preflight (red-team §C): the passwordless email-code flow
  // can NEVER mint a session when the Clerk instance requires a password —
  // fail with the typed clerk-instance-config error before driving a browser.
  await assertPasswordlessInstancePolicy();
  // Before any Frontend-API traffic: bot-protection bypass when provisioned
  // (utils/clerk-testing-token.ts) — Turnstile must never wedge the card.
  await armClerkTestingToken(page);
  // Account entry v2 never creates a Clerk user from sign-in (the release
  // imports adults into Clerk first), so a v2 sign-in needs the fixture's
  // Clerk account to exist. Checked before the browser touches Clerk.
  await ensureClerkFixtureUser(email);
  await page.goto("/signin");
  if ((await fillAdultEntryEmail(page, email)) === "v2") {
    return signInWithAccessEntryCode(page, email);
  }
  await page.getByTestId("auth-clerk-email-method").click();
  await page.waitForURL(/\/signin\/email/);
  // The hand-off contract: the entry screen opens with the address the user
  // already typed (EmailEntry seeds its field from `?email=`). A blank field
  // here is a product regression in the journey, not something to paper over
  // by typing the address a second time.
  await expect(
    page.locator("#email-entry"),
    "/signin/email must open prefilled with the address entered on the unified start",
  ).toHaveValue(email);
  const requestCode = async () => {
    await page.locator('button[type="submit"]').first().click();
  };
  const signIn = watchSignInCreate(page);
  try {
    return await captureExchange(
      page,
      async () => {
        await requestCode();
        await submitTestOtp(page, v1OtpScreen(page, "auth-clerk-code-input"), requestCode, signIn.last);
      },
      OTP_EXCHANGE_BUDGET_MS,
    );
  } finally {
    signIn.stop();
  }
}

/**
 * Remember Clerk's last answer to a sign-in create, so a code send that never
 * reaches the verify screen can be named for what Clerk said rather than for
 * the alert copy. Best-effort: an unread body leaves the code null, and
 * nothing observed leaves the driver's own reading in place.
 */
function watchSignInCreate(page: Page): { last: () => ClerkSignInAnswer | null; stop: () => void } {
  let last: ClerkSignInAnswer | null = null;
  const onResponse = (response: import("@playwright/test").Response) => {
    if (!isClerkSignInCreate(response.request().method(), response.url())) return;
    const answer: ClerkSignInAnswer = { status: response.status(), code: null };
    last = answer;
    if (answer.status < 400) return;
    void response
      .json()
      .then((body: unknown) => {
        const code = (body as { errors?: Array<{ code?: unknown }> } | null)?.errors?.[0]?.code;
        // Only annotate the answer it belongs to; a later create replaces `last`.
        if (typeof code === "string" && last === answer) answer.code = code;
      })
      .catch(() => {});
  };
  page.on("response", onResponse);
  return { last: () => last, stop: () => page.off("response", onResponse) };
}

/** Which adult entry /signin served: account entry v2 (AccessEntry) or the v1 unified start. */
export type AdultEntryScreen = "v1" | "v2";

/**
 * Wait, bounded, for the adult entry's address field and say which entry
 * rendered. A bare `fill` waits for the field until the TEST times out, and
 * the timeout then kills the journey's own `finally` cleanup too: Deploy —
 * Staging run 44560008297 left the J13 fixture deactivated that way for four
 * minutes, long enough for the deactivation reconcile to lock its Clerk user.
 * Fail within the entry budget and say what the page is showing instead.
 */
export async function waitForAdultEntry(page: Page): Promise<AdultEntryScreen> {
  const v2Field = page.locator(ACCESS_ENTRY_EMAIL_INPUT);
  const v1Field = page.locator(UNIFIED_START_EMAIL_INPUT);
  try {
    await v2Field.or(v1Field).first().waitFor({ state: "visible", timeout: METHOD_ENTRY_BUDGET_MS });
  } catch {
    const lifecycleCard = await page
      .getByTestId("auth-lifecycle-card")
      .isVisible()
      .catch(() => false);
    throw new Error(describeMissingStartField({ url: page.url(), lifecycleCard }, METHOD_ENTRY_BUDGET_MS));
  }
  return (await v2Field.isVisible()) ? "v2" : "v1";
}

/** Type the address into whichever adult entry rendered, and say which one it was. */
async function fillAdultEntryEmail(page: Page, email: string): Promise<AdultEntryScreen> {
  const screen = await waitForAdultEntry(page);
  const field = page.locator(screen === "v2" ? ACCESS_ENTRY_EMAIL_INPUT : UNIFIED_START_EMAIL_INPUT);
  await field.fill(email, { timeout: METHOD_ENTRY_BUDGET_MS });
  return screen;
}

// ─────────────────────────────────────────────────────────────────────────────
// Account entry v2 (AIVO_AUTH_ENTRY_V2, decision D1)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Account entry v2 (apps/web AccessEntry) replaces the unified start on
 * /signin. The address comes first; Continue asks identity-svc's discovery
 * (POST /api/auth/discover) which door the address uses. "sso" sends the
 * adult to the organization's enterprise connection; "password" opens the
 * password step, which also offers "Forgot password?" and "Email me a code
 * instead". Phone sign-in, the /signin/email, /signin/password, /signin/phone
 * and /signin/sso pages and the "Other ways to sign in" disclosure are gone:
 * each of those pages redirects to /signin?adult=1. Sign-in never creates a
 * Clerk user; a new parent comes through "Create a family account"
 * (/signup → /signin?intent=signup), which discovers and then sends a sign-up
 * code straight away. The copy below is the English catalog
 * (apps/web/messages/en.json auth.*, apps/web/messages/access/en.json), the
 * locale every staging journey runs in.
 */
export const ACCESS_ENTRY_TEST_ID = "auth-entry-v2";
export const ACCESS_ENTRY_EMAIL_INPUT = "#aivo-entry-email";
const ACCESS_ENTRY_PASSWORD_INPUT = "#aivo-entry-password";
/** OtpInput's default id; AccessEntry renders one code input at a time. */
const ACCESS_ENTRY_CODE_INPUT = "#otp-input";

function accessEntry(page: Page): Locator {
  return page.getByTestId(ACCESS_ENTRY_TEST_ID);
}

/** The v2 submit while the address or code step is showing ("Continue"). */
function accessEntryContinue(page: Page): Locator {
  return accessEntry(page).getByRole("button", { name: "Continue", exact: true });
}

function accessEntryCodeScreen(page: Page): OtpScreen {
  return {
    input: accessEntry(page).locator(ACCESS_ENTRY_CODE_INPUT),
    submit: accessEntryContinue(page),
    name: "account entry v2 code step",
    autoSubmits: false,
    refusalStillShowsScreen: true,
  };
}

/**
 * Press Continue on the v2 address step and read discovery's answer. Every
 * fixture address is on a domain no staging tenant has claimed for SSO, so
 * anything but HTTP 200 `mode: "password"` is a fault in discovery or in the
 * fixture, named here rather than left to a locator timeout.
 */
async function continueThroughDiscovery(page: Page): Promise<void> {
  const discovery = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith("/api/auth/discover"),
    { timeout: METHOD_ENTRY_BUDGET_MS * 3 },
  );
  // Continue stays disabled until Clerk's sign-in, sign-up and auth resources
  // load; the click waits for it.
  await accessEntryContinue(page).click({ timeout: METHOD_ENTRY_BUDGET_MS * 3 });
  const response = await discovery;
  const mode = response.ok()
    ? ((await response.json().catch(() => null)) as { mode?: unknown } | null)?.mode
    : undefined;
  if (mode !== "password") {
    throw new Error(
      `clerk-entry-discovery: POST /api/auth/discover answered HTTP ${response.status()} ` +
        `mode=${typeof mode === "string" ? mode : "unread"}; the fixture address must reach the ` +
        `password/code door. A "sso" answer means a tenant claimed the fixture domain for SSO.`,
    );
  }
}

/** v2 address step → discovery → password step (no Clerk call yet). */
async function openAccessEntryPasswordStep(page: Page): Promise<void> {
  await continueThroughDiscovery(page);
  await page.locator(ACCESS_ENTRY_PASSWORD_INPUT).waitFor({ state: "visible", timeout: METHOD_ENTRY_BUDGET_MS });
}

/**
 * v2 email-code sign-in, from an address already typed on /signin: discovery
 * → password step → "Email me a code instead" (signIn.create + the email_code
 * first factor) → test OTP → Continue → exchange. A rate-limited send keeps
 * the password step and its alert, so the recovery re-presses the same button.
 */
async function signInWithAccessEntryCode(page: Page, email: string): Promise<ExchangeCapture> {
  await openAccessEntryPasswordStep(page);
  const requestCode = async () => {
    await accessEntry(page).getByRole("button", { name: "Email me a code instead", exact: true }).click();
  };
  const signIn = watchSignInCreate(page);
  try {
    return await captureExchange(
      page,
      async () => {
        await requestCode();
        await submitTestOtp(page, accessEntryCodeScreen(page), requestCode, signIn.last);
      },
      OTP_EXCHANGE_BUDGET_MS,
    );
  } finally {
    signIn.stop();
  }
}

/**
 * Whether this deployment serves account entry v2 on /signin. Navigates to
 * /signin; callers that branch on the answer navigate again afterwards.
 */
export async function accessEntryServed(page: Page): Promise<boolean> {
  await page.goto("/signin");
  return (await waitForAdultEntry(page)) === "v2";
}

/**
 * A NEW parent creates a family account by email code: /signup →
 * /signin?intent=signup → address → Continue (discovery) → sign-up code →
 * test OTP → Continue → exchange with intent family_signup. Under v2 this is
 * the only browser path that bootstraps a parent: identity-svc refuses a
 * sign_in exchange for an address it has never seen (signup_disabled). On
 * the v1 unified start the same address on /signin pivots to sign-up, so
 * that deployment runs the v1 email-code driver unchanged.
 */
export async function signUpFamilyWithClerkEmailCode(page: Page, email: string): Promise<ExchangeCapture> {
  requireTestModeIdentifier("email", email);
  assertOtpBudgetFits();
  await assertPasswordlessInstancePolicy();
  await armClerkTestingToken(page);
  await page.goto("/signup");
  if ((await waitForAdultEntry(page)) === "v1") return signInWithClerkEmailCode(page, email);
  await expect(
    accessEntry(page).getByRole("heading", { name: "Create a family account" }),
    "/signup must open account entry v2 framed as family account creation",
  ).toBeVisible();
  await page.locator(ACCESS_ENTRY_EMAIL_INPUT).fill(email, { timeout: METHOD_ENTRY_BUDGET_MS });
  // A refused sign-up send keeps the address step and its alert; the
  // recovery presses Continue again, which re-runs discovery and the send.
  const requestCode = async () => {
    await accessEntryContinue(page).click({ timeout: METHOD_ENTRY_BUDGET_MS * 3 });
  };
  const screen: OtpScreen = { ...accessEntryCodeScreen(page), refusalStillShowsScreen: false };
  return captureExchange(
    page,
    async () => {
      await continueThroughDiscovery(page);
      await submitTestOtp(page, screen, requestCode);
    },
    OTP_EXCHANGE_BUDGET_MS,
  );
}

/** Which invitation surface /invite/<token> served. */
export type InvitationScreen = "v1" | "v2";

/**
 * Open an invitation link. v1 bounces a signed-out visitor to /signin with
 * the invite captured in the signed auth-state cookie; v2 keeps the visitor
 * on the invitation (AccessInvitation, V2_INVITATION_HEADING) and rewrites the
 * address to /invite/access once the context loads.
 */
export async function openInvitation(page: Page, token: string): Promise<InvitationScreen> {
  await page.goto(`/invite/${encodeURIComponent(token)}`);
  const v2Card = page.getByRole("heading", { name: V2_INVITATION_HEADING });
  await Promise.race([
    page.waitForURL(/\/signin/, { timeout: 30_000 }).catch(() => {}),
    v2Card.waitFor({ state: "visible", timeout: 30_000 }).catch(() => {}),
  ]);
  if (/\/signin/.test(new URL(page.url()).pathname)) return "v1";
  await expect(v2Card, "the invitation link must open the invitation or the sign-in entry").toBeVisible();
  return "v2";
}

/**
 * v2 invitation, signed out: "Sign in" on the invitation card → the address
 * is the invited one and read-only → Continue sends the sign-in code at once
 * (no discovery for an invitation) → test OTP → Continue → the card returns
 * signed in → optional `beforeAccept` hook (e.g. linking a converged recipient
 * account) → "Accept invitation" (POST /api/auth/clerk/accept-invite) → the
 * exchange. Any non-2xx response from accept-invite fails immediately with its
 * status and error code instead of waiting out the exchange timeout. The
 * invited adult's Clerk account must already exist, as for any v2 sign-in.
 */
export async function acceptInvitationWithClerkEmailCode(
  page: Page,
  email: string,
  options?: { beforeAccept?: (page: Page) => Promise<void> },
): Promise<ExchangeCapture> {
  requireTestModeIdentifier("email", email);
  assertOtpBudgetFits();
  await assertPasswordlessInstancePolicy();
  await armClerkTestingToken(page);
  await ensureClerkFixtureUser(email);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.locator(ACCESS_ENTRY_EMAIL_INPUT),
    "the invitation's sign-in must carry the invited address, read-only",
  ).toHaveValue(email);
  const requestCode = async () => {
    await accessEntryContinue(page).click({ timeout: METHOD_ENTRY_BUDGET_MS * 3 });
  };
  const accept = page.getByRole("button", { name: "Accept invitation", exact: true });
  const signIn = watchSignInCreate(page);
  try {
    // Sign-in refreshes the invitation card instead of starting the session
    // exchange, so complete OTP and any pre-accept linking first, then click
    // Accept inside captureExchange while checking POST /api/auth/clerk/accept-invite.
    await requestCode();
    await submitTestOtp(page, accessEntryCodeScreen(page), requestCode, signIn.last);
    await accept.waitFor({ state: "visible", timeout: 30_000 });
    if (options?.beforeAccept) {
      await options.beforeAccept(page);
    }
    return await captureExchange(
      page,
      async () => {
        const acceptResponsePromise = page.waitForResponse(
          (r) => {
            try {
              return (
                r.request().method() === "POST" &&
                new URL(r.url()).pathname === "/api/auth/clerk/accept-invite"
              );
            } catch {
              return false;
            }
          },
          { timeout: 30_000 },
        );
        // Prevent an unhandled rejection if clicking Accept fails before any response arrives.
        acceptResponsePromise.catch(() => {});
        await accept.click({ timeout: 30_000 });
        const acceptResponse = await acceptResponsePromise;
        const acceptStatus = acceptResponse.status();
        const acceptBody = await acceptResponse.json().catch(() => null);
        const classification = classifyAcceptInvite(acceptStatus, acceptBody);
        if (classification.kind !== "accepted") {
          throw new AcceptInviteRefusalError(classification);
        }
      },
      OTP_EXCHANGE_BUDGET_MS,
    );
  } finally {
    signIn.stop();
  }
}

/**
 * /signin → phone method → test number → test SMS OTP. `phone` must be an
 * E.164 Clerk test number (+1XXX55501XX); the national digits are typed into
 * the country-aware field (US default).
 */
/** Short budget for an entry control to RENDER — not for OTP/exchange work. */
const METHOD_ENTRY_BUDGET_MS = 10_000;

/**
 * Bounded capability check before clicking a method's entry control. /signin
 * renders only methods the server resolves `available`, so a missing control
 * is a capability fault (stale/absent manifest, flag off, provider outage),
 * not a slow page. Fail fast with the resolved state from the deployed
 * capability endpoint instead of spending the OTP budget on a click timeout
 * (run 38675319380: J12 burned its whole budget on a withdrawn phone control).
 */
export async function expectMethodOffered(page: Page, method: string, testId: string): Promise<void> {
  const control = page.getByTestId(testId);
  try {
    await control.waitFor({ state: "visible", timeout: METHOD_ENTRY_BUDGET_MS });
    return;
  } catch {
    // fall through to the diagnostic
  }
  let diagnostic = "GET /api/auth/capabilities unavailable on this build";
  try {
    const res = await page.request.get("/api/auth/capabilities", { timeout: 10_000 });
    if (res.ok()) {
      const data = (await res.json())?.data ?? {};
      diagnostic =
        `resolved ${method}=${data.capabilities?.methods?.[method] ?? "missing"}; ` +
        `manifest status=${data.manifest?.status} generatedAt=${data.manifest?.generatedAt} ` +
        `age=${data.manifest?.ageHours}h/${data.manifest?.maxAgeHours}h pod=${data.pod}`;
    }
  } catch {
    // keep the default diagnostic
  }
  throw new Error(
    `[capability] /signin does not offer ${method} (data-testid=${testId}) within ${METHOD_ENTRY_BUDGET_MS}ms — ${diagnostic}. ` +
      "Refresh the manifest (seed-clerk-vault.yml mode=refresh-capabilities); do not waive the journey.",
  );
}

/** The unified start's own email field (the primary door on /signin). */
export const UNIFIED_START_EMAIL_INPUT = "#auth-start-email";

/**
 * Open the unified start's "Other ways to sign in" disclosure.
 *
 * The redesign (apps/web UnifiedStart, 728b6fd9) keeps only the email form,
 * the certified providers and the learner door in view; phone, passkey,
 * password, the legacy (pre-Clerk) door and enterprise SSO keep their
 * data-testids but are NOT in the DOM until the `aria-expanded` disclosure
 * button is open. Every driver that clicks one of those links calls this
 * first. Idempotent: an already-open disclosure is left alone. Resolves once
 * the password link — rendered unconditionally inside the disclosure — is
 * visible, so a caller's next click can never race the expansion.
 */
export async function openOtherWaysToSignIn(page: Page): Promise<void> {
  const disclosure = page
    .getByTestId("auth-clerk-start-screen")
    .getByRole("button", { name: /other ways to sign in/i });
  await disclosure.waitFor({ state: "visible", timeout: METHOD_ENTRY_BUDGET_MS });
  if ((await disclosure.getAttribute("aria-expanded")) !== "true") {
    await disclosure.click();
  }
  await page
    .getByTestId("auth-clerk-password-link")
    .waitFor({ state: "visible", timeout: METHOD_ENTRY_BUDGET_MS });
}

export async function signInWithClerkSmsCode(page: Page, phone: string): Promise<ExchangeCapture> {
  requireTestModeIdentifier("phone", phone);
  assertOtpBudgetFits();
  await assertPasswordlessInstancePolicy();
  await armClerkTestingToken(page);
  await page.goto("/signin");
  if ((await waitForAdultEntry(page)) === "v2") {
    throw new Error(
      "clerk-phone-withdrawn: this deployment serves account entry v2, which has no phone sign-in " +
        "(docs/auth/account-entry-v2-release.md step 2). Drive the closed phone door instead " +
        "(clerk-adult-journeys J12).",
    );
  }
  await openOtherWaysToSignIn(page);
  await expectMethodOffered(page, "phone_code", "auth-clerk-phone-method");
  await page.getByTestId("auth-clerk-phone-method").click();
  await page.waitForURL(/\/signin\/phone/);
  const national = phone.startsWith("+1") ? phone.slice(2) : phone.replace(/^\+/, "");
  await page.locator("#phone-input").fill(national);
  const requestCode = async () => {
    await page.getByTestId("auth-clerk-phone-submit").click();
  };
  const signIn = watchSignInCreate(page);
  try {
    return await captureExchange(
      page,
      async () => {
        await requestCode();
        await submitTestOtp(page, v1OtpScreen(page, "auth-clerk-sms-input"), requestCode, signIn.last);
      },
      OTP_EXCHANGE_BUDGET_MS,
    );
  } finally {
    signIn.stop();
  }
}

/**
 * /signin → password link → email + password → submit. Drives the
 * migrated-credential lane (design contract screen P): the password is
 * verified by CLERK (imported hash), then the exchange resolves the AIVO
 * account. No test-mode gate — no OTP is sent — but the credentials must be a
 * provisioned migrated identity (E2E_CLERK_MIGRATED_EMAIL/_PASSWORD).
 *
 * Account entry v2: /signin → address → Continue (discovery) → password step
 * → "Sign in" (signIn.create with the password) → exchange.
 */
export async function signInWithClerkPassword(
  page: Page,
  email: string,
  password: string,
): Promise<ExchangeCapture> {
  // Password sign-ins hit the same signIn.create bot check as the OTP lanes.
  await armClerkTestingToken(page);
  await page.goto("/signin");
  if ((await waitForAdultEntry(page)) === "v2") {
    await page.locator(ACCESS_ENTRY_EMAIL_INPUT).fill(email, { timeout: METHOD_ENTRY_BUDGET_MS });
    await openAccessEntryPasswordStep(page);
    await page.locator(ACCESS_ENTRY_PASSWORD_INPUT).fill(password);
    return captureExchange(page, async () => {
      await accessEntry(page).getByRole("button", { name: "Sign in", exact: true }).click();
    });
  }
  await openOtherWaysToSignIn(page);
  await page.getByTestId("auth-clerk-password-link").click();
  await page.waitForURL(/\/signin\/password/);
  await page.locator("#password-email").fill(email);
  await page.locator("#password-password").fill(password);
  return captureExchange(page, async () => {
    await page.locator('button[type="submit"]').first().click();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Privileged step-up (account entry v2)
// ─────────────────────────────────────────────────────────────────────────────

/** PrivilegedVerification's English copy (apps/web/messages/en.json auth.mfa.title). */
const STEP_UP_TITLE = "Confirm it's you";
/** PrivilegedVerification's enrollment heading (apps/web/messages/access/en.json setupAuthenticator). */
const STEP_UP_ENROLL_TITLE = "Set up your authenticator";
/** Stable hook on PrivilegedVerification's <form> across start/enroll/verify steps. */
const STEP_UP_FORM_TEST_ID = "auth-step-up";
/** The heading of Clerk's own re-verification dialog (its UserVerification modal). */
const CLERK_REVERIFICATION_TITLE = "Verification required";

/**
 * Wall clock the step-up may add to a journey: the enrolment and challenge
 * round trips to Clerk, at most one wait for a later 30-second code step,
 * and the exchange the page then runs again.
 */
export const PRIVILEGED_STEP_UP_BUDGET_MS = 150_000;

/**
 * Account entry v2 refuses a staff session whose Clerk token carries no
 * fresh second factor (identity-svc clerk-exchange: 403 mfa_required), and
 * the exchange runner then shows PrivilegedVerification ("Confirm it's
 * you"). This drives that step the way an adult with an authenticator app
 * does: Continue, add the setup key the page shows, type the app's code,
 * then answer Clerk's fresh challenge with a code from a later step. It
 * resolves with the exchange the page runs once Clerk marks the second
 * factor verified, so the journey asserts the session that the step-up
 * actually earned.
 *
 * The journey must clear the fixture's Clerk factors before it signs in
 * (clearClerkFixtureMfa): enrolment starts from none, and a challenge for
 * an authenticator this run never enrolled fails here by name.
 */
export async function completePrivilegedStepUp(page: Page, journey: string): Promise<ExchangeCapture> {
  const form = page.getByTestId(STEP_UP_FORM_TEST_ID);
  const startForm = form.filter({ has: page.getByRole("heading", { name: STEP_UP_TITLE }) });
  await expect(
    startForm,
    `[${journey}] a staff session refused for mfa_required must open "${STEP_UP_TITLE}"`,
  ).toBeVisible({ timeout: 30_000 });
  const proceed = form.getByRole("button", { name: "Continue", exact: true });
  const codeInput = form.locator("#otp-input");
  const setupKey = form.locator("p.font-mono");
  const refusal = form.getByTestId("auth-error-banner");
  const refused = async (stage: string): Promise<never> => {
    const text = await readBoundedRefusalText(refusal);
    throw new Error(`[${journey}] the step-up was refused at ${stage}: "${text}"`);
  };
  const typeCode = async (key: string, afterCounter?: number): Promise<number> => {
    const wait = msUntilUsableStep(Date.now(), { afterCounter });
    if (wait > 0) await page.waitForTimeout(wait);
    const now = Date.now();
    await codeInput.fill(totp(key, now));
    return totpCounter(now);
  };

  // Clerk re-verifies the adult before it lets them add an authenticator
  // (PrivilegedVerification runs createTOTP under useReverification): it
  // opens its own dialog and emails a code. Deploy — Staging #1282 (J10): that
  // dialog opened over "Confirm it's you", and the setup key could not come
  // until the code was typed. In Clerk test mode the emailed code is the
  // fixed test OTP, as for every other email code the journeys type.
  const reverification = page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: CLERK_REVERIFICATION_TITLE }) });
  const answerReverification = async (stage: string): Promise<void> => {
    const code = reverification.getByRole("textbox", { name: "Enter verification code" });
    await expect(code, `[${journey}] step-up: Clerk's re-verification at ${stage} must ask for an email code`).toBeVisible({
      timeout: 10_000,
    });
    await code.fill(CLERK_TEST_OTP);
    // Clerk submits a complete code itself; a dialog still open after that gets its Continue.
    const closed = await reverification.waitFor({ state: "hidden", timeout: 5_000 }).then(
      () => true,
      () => false,
    );
    if (!closed) {
      const submit = reverification.getByRole("button", { name: "Continue" });
      // Bounded: with no Continue button, a bare isEnabled() waits out the test timeout.
      if (await submit.isEnabled({ timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS }).catch(() => false)) await submit.click();
      await expect(
        reverification,
        `[${journey}] step-up: Clerk's re-verification at ${stage} must accept the test code`,
      ).toBeHidden({ timeout: 30_000 });
    }
  };
  /** The first of the step-up's outcomes to show; a Clerk re-verification is answered and the wait goes on. */
  const settle = async (stage: string, outcomes: Record<string, () => Promise<boolean>>): Promise<string> => {
    let deadline = Date.now() + 30_000;
    for (;;) {
      if (await reverification.isVisible()) {
        await answerReverification(stage);
        deadline = Date.now() + 30_000;
        continue;
      }
      for (const [name, shows] of Object.entries(outcomes)) if (await shows()) return name;
      if (Date.now() > deadline) {
        throw new Error(
          `[${journey}] step-up: nothing happened at ${stage} within 30 s (expected ${Object.keys(outcomes).join(" or ")})`,
        );
      }
      await page.waitForTimeout(250);
    }
  };

  // 1. Start: Clerk is asked for a second-factor check. An account with no
  //    second factor gets the enrolment step and its setup key.
  let started = "";
  const exchangeStatusesAfterClick: number[] = [];
  const onExchangeResponse = (res: { url: () => string; status: () => number }) => {
    try {
      if (new URL(res.url()).pathname === "/api/auth/clerk/session") {
        exchangeStatusesAfterClick.push(res.status());
      }
    } catch {
      // Ignore unparseable URLs.
    }
  };
  page.on("response", onExchangeResponse);
  try {
    await proceed.click();
    started = await settle("start", {
      refused: () => refusal.isVisible(),
      enrolment: async () => (await codeInput.isVisible()) && (await setupKey.count()) > 0,
      challenge: async () => (await codeInput.isVisible()) && (await setupKey.count()) === 0,
    });
  } catch (err) {
    // Non-secret failure snapshot: record structural page state and exchange HTTP
    // statuses only — never setup keys, tokens, or response bodies.
    const clerkDialog = page.locator(
      '.cl-modalBackdrop, .cl-modalContent, .cl-reverification, [data-clerk-component], [role="dialog"], [role="alertdialog"]',
    );
    const snapshot = await collectStepUpStartDiagnostics({
      journey,
      form,
      codeInput,
      setupKey,
      refusal,
      proceed,
      visibleHeading: page.locator("h1:visible").first(),
      clerkDialog,
      exchangeStatusesAfterClick,
    });
    try {
      await test.info().attach("j10-step-up-start-diagnostics.json", {
        body: JSON.stringify(snapshot, null, 2),
        contentType: "application/json",
      });
    } catch {
      // Outside a Playwright test context, skip attachment.
    }
    if (err instanceof Error) {
      err.message = `${err.message}\n[${journey}] step-up start diagnostics: ${JSON.stringify(snapshot)}`;
    }
    throw err;
  } finally {
    page.off("response", onExchangeResponse);
  }
  if (started === "refused") await refused("start");
  if (started === "challenge") {
    throw new Error(
      `[${journey}] Clerk asked for a code from an authenticator this run never enrolled: the ` +
        `fixture's Clerk factors were not cleared before sign-in (clearClerkFixtureMfa).`,
    );
  }
  await expect(
    form,
    `[${journey}] step-up enrolment must set data-step="enroll"`,
  ).toHaveAttribute("data-step", "enroll", { timeout: 5_000 });
  await expect(
    form.getByRole("heading", { name: STEP_UP_ENROLL_TITLE }),
    `[${journey}] step-up enrolment must open "${STEP_UP_ENROLL_TITLE}"`,
  ).toBeVisible({ timeout: 5_000 });
  const key = (await setupKey.innerText({ timeout: 5_000 })).trim();

  // 2. Enrol: the authenticator's first code. Enrolment alone never upgrades
  //    the session; the page then asks Clerk for a fresh challenge.
  const enrolledAt = await typeCode(key);
  await proceed.click();
  const enrolled = await settle("enrolment", {
    refused: () => refusal.isVisible(),
    challenge: async () =>
      (await form.getAttribute("data-step", { timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS }).catch(() => null)) === "verify" &&
      (await form.getByRole("heading", { name: STEP_UP_TITLE }).isVisible()) &&
      (await codeInput.isVisible()) &&
      (await setupKey.count()) === 0,
  });
  if (enrolled === "refused") await refused("enrolment");

  // 3. Challenge: a code from a later step than the enrolment code, so a
  //    verifier that refuses a code it has already accepted still passes it.
  await typeCode(key, enrolledAt);
  const exchange = captureExchange(page, () => proceed.click());
  const challengeRefused = refusal
    .waitFor({ state: "visible", timeout: EXCHANGE_DEFAULT_TIMEOUT_MS })
    .then(() => refused("challenge"));
  return Promise.race([exchange, challengeRefused]);
}

// ─────────────────────────────────────────────────────────────────────────────
// The per-flow assertion pack
// ─────────────────────────────────────────────────────────────────────────────

const AIVO_SESSION_COOKIE = "aivo_session";
/** Clerk client/session cookie prefixes: `__session` (production instances),
 *  `__client`/`__client_uat` and `__clerk_db_jwt` (development instances). */
const CLERK_COOKIE_PREFIX = /^(__session|__client|__clerk)/;

export interface ClerkJourneyExpectation {
  /** Human name used in every failure message, e.g. "J2 pre-Clerk parent email-OTP JIT link". */
  journey: string;
  page: Page;
  context: BrowserContext;
  /** Request context for the fixture read-side (clerk-state). */
  api: APIRequestContext;
  exchange: ExchangeCapture;
  /** Expected exchange HTTP status (default 200). */
  status?: number;
  /** Expected error envelope code for a refusal (403/409 journeys). */
  error?: string;
  /** The seeded AIVO UUID the exchange MUST resolve to (body.user.id). */
  expectedUuid?: string;
  /** Role/tenant the AIVO side must declare (from the exchange body — never the client). */
  expectedRole?: string;
  expectedTenant?: string;
  /** Allowed resolution values (first run vs. idempotent re-run may differ — see spec). */
  resolutionOneOf?: string[];
  /** Family/school data: learner name that must appear in body.contexts.learners AND on the page. */
  familyLearnerName?: string;
  /** Or: the landing surface the journey must reach (asserted against page.url()). */
  landing?: RegExp;
  /** Duplicate-row guard: clerk-state usersByEmail/tenantCount for this email. */
  email?: string;
  expectedUsers?: number;
  expectedTenants?: number;
  /** Link invariant: clerk-state links for this subject (count + every row → expectedUuid). */
  subject?: string;
  expectedLinks?: number;
  /** Audit invariant: clerk-state auditEvents (by subject) must include this event type. */
  auditEvent?: string;
  /** Whether an aivo_session cookie must exist (default: status === 200). */
  sessionCookie?: boolean;
}

/**
 * The WS-6 invariant pack. Each check names the journey + invariant on
 * failure, so a red certification run reads as a verdict:
 *   (a) Clerk authenticated — a Clerk client/session cookie exists;
 *   (b) exchange verdict — status (and error envelope for refusals);
 *   (c) same AIVO UUID — body.user.id === the seeded UUID;
 *   (d) role + tenant FROM AIVO — body.user.role/tenantId (server authority);
 *   (e) family/school data present — seeded learner in body + on the page,
 *       or the promised landing surface;
 *   (f) no duplicate user/tenant — clerk-state counts for the email;
 *   (g) audit — the expected event type recorded against the Clerk subject;
 *   (+) session-cookie posture matches the verdict (present on 200, absent on
 *       refusals — a refused exchange must never leave a usable session).
 */
export async function assertClerkJourney(opts: ClerkJourneyExpectation): Promise<void> {
  const { journey, exchange } = opts;
  const tag = (invariant: string) => `[${journey}] ${invariant}`;

  // (a) Clerk authenticated — the identity leg completed in the real browser.
  const cookies = await opts.context.cookies();
  expect(
    cookies.some((c) => CLERK_COOKIE_PREFIX.test(c.name) && c.value.length > 0),
    tag("Clerk client/session cookie must exist after Clerk verification"),
  ).toBe(true);

  // (b) Exchange verdict.
  const wantStatus = opts.status ?? 200;
  expect(
    exchange.status,
    tag(`exchange must answer ${wantStatus} (got ${exchange.status}: ${JSON.stringify(exchange.body)})`),
  ).toBe(wantStatus);
  if (opts.error !== undefined) {
    expect(
      exchange.body?.error,
      tag(`exchange refusal must carry the "${opts.error}" envelope`),
    ).toBe(opts.error);
  }

  if (wantStatus === 200) {
    // (c) Same AIVO UUID — the linchpin: the session subject is the EXISTING
    // AIVO account, not a shadow row.
    if (opts.expectedUuid !== undefined) {
      expect(
        exchange.body?.user?.id,
        tag("exchange body.user.id must be the seeded AIVO UUID (no shadow account)"),
      ).toBe(opts.expectedUuid);
    }
    // (d) Role + tenant from AIVO.
    if (opts.expectedRole !== undefined) {
      expect(
        exchange.body?.user?.role,
        tag("exchange body.user.role must come from AIVO (identity-svc authority)"),
      ).toBe(opts.expectedRole);
    }
    if (opts.expectedTenant !== undefined) {
      expect(
        exchange.body?.user?.tenantId,
        tag("exchange body.user.tenantId must be the seeded AIVO tenant"),
      ).toBe(opts.expectedTenant);
    }
    if (opts.resolutionOneOf !== undefined) {
      expect(
        opts.resolutionOneOf,
        tag(
          `exchange onboarding.resolution must be one of ${opts.resolutionOneOf.join("/")} ` +
            `(got ${String(exchange.body?.onboarding?.resolution)})`,
        ),
      ).toContain(exchange.body?.onboarding?.resolution);
    }
  }

  // (e) Family/school data present.
  if (opts.familyLearnerName !== undefined) {
    const names = (exchange.body?.contexts?.learners ?? []).map((l) => l.name);
    expect(
      names,
      tag(`exchange contexts.learners must carry the seeded learner "${opts.familyLearnerName}"`),
    ).toContain(opts.familyLearnerName);
    await expect(
      // Visible matches only: the learner switcher's <option> carries the
      // name too, and an option never reads as visible.
      opts.page.getByText(opts.familyLearnerName).filter({ visible: true }).first(),
      tag(`the signed-in surface must show the seeded learner "${opts.familyLearnerName}"`),
    ).toBeVisible({ timeout: 30_000 });
  }
  if (opts.landing !== undefined) {
    await expect(opts.page, tag(`journey must land on ${opts.landing}`)).toHaveURL(opts.landing, {
      timeout: 30_000,
    });
  }

  // (f) No duplicate user/tenant rows.
  if (opts.email !== undefined) {
    const state = await clerkState(opts.api, { email: opts.email });
    if (opts.expectedUsers !== undefined) {
      expect(
        state.usersByEmail?.length ?? 0,
        tag(`clerk-state usersByEmail for ${opts.email} must be exactly ${opts.expectedUsers} (no shadow user)`),
      ).toBe(opts.expectedUsers);
    }
    if (opts.expectedTenants !== undefined) {
      expect(
        state.tenantCount ?? 0,
        tag(`clerk-state tenantCount for ${opts.email} must be exactly ${opts.expectedTenants} (no shadow tenant)`),
      ).toBe(opts.expectedTenants);
    }
  }

  // Link + (g) audit invariants, keyed by the Clerk subject.
  if (opts.subject !== undefined) {
    const state = await clerkState(opts.api, { subject: opts.subject });
    if (opts.expectedLinks !== undefined) {
      expect(
        state.links?.length ?? 0,
        tag(`clerk-state links for subject ${opts.subject} must be exactly ${opts.expectedLinks}`),
      ).toBe(opts.expectedLinks);
      if (opts.expectedLinks > 0 && opts.expectedUuid !== undefined) {
        for (const link of state.links ?? []) {
          expect(
            link.userId,
            tag("every identity link for this subject must point at the seeded AIVO UUID"),
          ).toBe(opts.expectedUuid);
        }
      }
    }
    if (opts.auditEvent !== undefined) {
      expect(
        state.auditEvents ?? [],
        tag(`audit trail for subject ${opts.subject} must record ${opts.auditEvent}`),
      ).toContain(opts.auditEvent);
    }
  }

  // Session-cookie posture must match the verdict.
  const wantCookie = opts.sessionCookie ?? wantStatus === 200;
  const hasSession = (await opts.context.cookies()).some(
    (c) => c.name === AIVO_SESSION_COOKIE && c.value.length > 0,
  );
  expect(
    hasSession,
    tag(
      wantCookie
        ? "a successful exchange must mint the aivo_session cookie"
        : "a refused exchange must NOT leave an aivo_session cookie granting access",
    ),
  ).toBe(wantCookie);
}
