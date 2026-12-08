import { test, expect, type Page } from "@playwright/test";
import {
  CLERK_TEST_MODE,
  FIXTURE_AUTH_TOKEN,
  OTP_EXCHANGE_BUDGET_MS,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  PASSWORD_JOURNEY_TEST_TIMEOUT_MS,
  captureExchange,
  seedCohort,
  signInWithClerkEmailCode,
  signInWithClerkPassword,
} from "../../utils/clerk-journey";

/**
 * WS-8 — the exchange→dashboard contract acceptance matrix, adopted from the
 * design handoff's acceptance stubs (design_handoff_exchange_contract/
 * acceptance/exchange.spec.ts; criteria in 10-acceptance-criteria.md), scoped
 * to what a LIVE deployed target can honestly prove.
 *
 * CERTIFICATION HONESTY — nothing here skips silently. Every original
 * describe survives, and each row is exactly one of:
 *   LIVE      — asserted below against the deployment;
 *   DELEGATED — asserted by a named sibling live spec/journey (comment names
 *               it; the row is not duplicated here);
 *   test.fixme — a row a live lane CANNOT drive (it requires mocking the
 *               bridge into a server-fault state, which would mean faulting
 *               the deployment under certification). Each fixme names the
 *               hermetic suite (and isolated fault spec) that proves the row,
 *               so a red hermetic run is the row's failure signal and the
 *               fixme reads as a pointer, never a hole.
 *
 * This spec runs in the staging-clerk-exchange-chromium project
 * (e2e/playwright.config.ts), separate from the provider-independent
 * staging-contract-chromium project. It is deliberately OUTSIDE the zero-skip
 * ran-count gates because Playwright reports fixme as skipped; the deploy
 * step still fails on any real failure via the exit code.
 */

const BASE = process.env.E2E_BASE_URL;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const FIXTURES = !!FIXTURE_AUTH_TOKEN;
const EMAIL_DOMAIN = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com";
const exchangeTestEmail = (tag: string) => `e2e-clerk-${tag}+clerk_test@${EMAIL_DOMAIN}`;
const LEGACY_DOOR_EMAIL =
  process.env.E2E_LEGACY_DOOR_EMAIL ?? exchangeTestEmail("ex-legacy-b2b");
const LEARNER_MEMORY_EMAIL =
  process.env.E2E_LEARNER_MEMORY_EMAIL ?? exchangeTestEmail("ex-memory");
/**
 * The history-scrub contract proves NAVIGATION and route-guard behavior — it
 * must not depend on email delivery quotas, sign-up instance policy, or the
 * shared Clerk OTP throttle (red-team §B: the OTP lane's rate-limit recovery
 * belongs to the 21-journey matrix, which keeps full email/SMS coverage).
 * It signs in with a stable PASSWORD-backed Clerk fixture instead: a
 * dedicated E2E_HISTORY_SCRUB_EMAIL/_PASSWORD identity when provisioned
 * (so this lane never competes with the matrix for the same identity),
 * falling back to the already-provisioned migrated-credential fixture.
 */
const HISTORY_EMAIL =
  process.env.E2E_HISTORY_SCRUB_EMAIL ?? process.env.E2E_CLERK_MIGRATED_EMAIL;
const HISTORY_PASSWORD =
  process.env.E2E_HISTORY_SCRUB_PASSWORD ?? process.env.E2E_CLERK_MIGRATED_PASSWORD;

/** Fail closed in certification mode; skip only in ad-hoc local runs. */
function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

/** The contract's 11-state failure matrix (design handoff 03). */
const STATES = [
  "exchange_failed",
  "identity_unreachable",
  "identity_temporarily_unavailable",
  "rate_limited",
  "offline",
  "session_write_failed",
  "bridge_failed",
  "identity_review",
  "tenant_legacy_only",
  "account_deactivated",
  "tenant_suspended",
] as const;

/** Hermetic suites that prove the rows a live lane cannot drive. */
const HERMETIC = {
  machine: "apps/web/src/lib/auth/__tests__/clerk-exchange-client.test.ts",
  states: "apps/web/src/lib/auth/__tests__/exchange-analytics-states.test.ts",
  allowlist: "apps/web/src/lib/auth/__tests__/auth-analytics-fuzz.test.ts",
  supportRef: "apps/web/src/lib/auth/__tests__/support-ref.test.ts",
  memory: "apps/web/src/lib/auth/__tests__/context-memory.test.ts",
  // Render-level 16-row card matrix (testids, focus, live regions, no-retry
  // fetch counts, history scrub) — landed in the same wave as this file.
  matrix: "apps/web/src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx",
} as const;

/** States the live journey matrix ALSO proves end-to-end (real refusals). */
const LIVE_TWIN: Partial<Record<(typeof STATES)[number], string>> = {
  identity_review: "clerk-adult-journeys.spec.ts J11/J12/J19",
  tenant_legacy_only: "exchange-contract-live.spec.ts review-and-lifecycle.legacy",
  account_deactivated: "clerk-adult-journeys.spec.ts J13",
  tenant_suspended: "clerk-adult-journeys.spec.ts J14",
};

test.describe("never-stranded", () => {
  // Every row of the 11-state matrix requires MOCKING the bridge into the
  // state ("mock bridge → state; visit /signin/callback/complete") — a live
  // certification lane must not fault its own deployment, so the matrix is
  // proven hermetically: the client state machine's class/retry mapping per
  // state in clerk-exchange-client.test.ts and the all-11-state fuzz in
  // exchange-analytics-states.test.ts. States that ALSO occur as REAL
  // refusals are additionally proven live by the journey matrix (LIVE_TWIN).
  for (const state of STATES) {
    test(`typed outcome for ${state}`, async () => {
      const twin = LIVE_TWIN[state];
      test.fixme(
        true,
        `mock-bridge row — hermetic: ${HERMETIC.machine} + ${HERMETIC.states}` +
          (twin ? `; live twin: ${twin}` : ""),
      );
    });
  }
});

test.describe("canonical-host", () => {
  // DELEGATED — all three rows are asserted LIVE, redirects disabled, in
  // e2e/tests/staging/canonical-host.spec.ts (the separate
  // staging-contract-chromium project, gated on E2E_APEX_URL until apex DNS
  // exists):
  //   "apex /signin 308s to app host preserving allowlist"  → its per-path
  //     308 tests (/signin, /welcome, /parent; plan+locale carried, email
  //     stripped, path preserved);
  //   "no PII in any hop URL"                               → its fuzz test
  //     (email/phone/token/subject probes walked hop by hop);
  //   "POST /api/auth/** absent on apex (no redirect)"      → its www
  //     credential-POST 404 test.
  // The hermetic twin is apps/web/src/lib/auth/__tests__/canonical-host.test.ts.
});

test.describe("history-scrub", () => {
  // Both stub rows share one real sign-in (the second row's precondition IS
  // the first row's outcome), so they are proven in a single live journey,
  // SPLIT into named steps so a failure report names the exact boundary:
  //   1. a stable password-backed Clerk exchange answers 200;
  //   2. the aivo_session cookie was written;
  //   3. Back cannot restore an authentication page (evidence records the
  //      URLs, history.length, the goBack response status, whether any
  //      /signin document/RSC request occurred, and whether the page came
  //      back from BFCache with pageshow persisted=true — distinguishing
  //      "server guard failed" from "old page restored without a request");
  //   4. a hard direct /signin visit in a SECOND page of the same context
  //      redirects forward — the guard is a property of the route, not of
  //      the first page's history mechanics.
  test("successful auth is removed from history and auth routes redirect forward", async ({
    page,
    context,
  }) => {
    // Password exchange + four navigation assertions comfortably fit 180s;
    // captureExchange's default deadline (120s) stays below it by contract
    // (tests/otp-budget-contract.spec.ts).
    test.setTimeout(PASSWORD_JOURNEY_TEST_TIMEOUT_MS);
    requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
    requireOrSkip(
      !HISTORY_EMAIL || !HISTORY_PASSWORD,
      "a stable password-backed Clerk fixture",
      "E2E_HISTORY_SCRUB_EMAIL/_PASSWORD (or E2E_CLERK_MIGRATED_EMAIL/_PASSWORD)",
    );
    const journey = "history-scrub";
    // PII discipline: evidence carries PATHS and booleans only — never the
    // email, a token, or a cookie value.
    const evidence: Record<string, unknown> = {};

    // BFCache probe: an init script runs in EVERY document of this context,
    // so after goBack we can read whether the restored/loaded document saw
    // pageshow with persisted=true (BFCache restore — no server request) or
    // a fresh load (persisted=false).
    await context.addInitScript(() => {
      window.addEventListener("pageshow", (event) => {
        (window as unknown as { __aivoPageshowPersisted?: boolean }).__aivoPageshowPersisted =
          (event as PageTransitionEvent).persisted;
      });
    });
    // Track whether the Back step caused ANY /signin document/RSC request —
    // the discriminator between "guard failed on a fresh request" and "the
    // old page was restored without a server request".
    let signinRequestsDuringBack = 0;
    let trackSigninRequests = false;
    page.on("request", (req) => {
      if (!trackSigninRequests) return;
      try {
        const u = new URL(req.url());
        if (
          u.pathname.startsWith("/signin") &&
          (req.resourceType() === "document" || req.resourceType() === "fetch")
        ) {
          signinRequestsDuringBack += 1;
        }
      } catch {
        /* non-URL request (data:) — ignore */
      }
    });

    await test.step("complete a stable password-backed Clerk exchange", async () => {
      const exchange = await signInWithClerkPassword(page, HISTORY_EMAIL!, HISTORY_PASSWORD!);
      expect(exchange.status, `[${journey}] the password exchange must answer 200`).toBe(200);
      await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });
      evidence.landing = new URL(page.url()).pathname;
    });

    await test.step("prove the AIVO session cookie was written", async () => {
      // Cookie-write reference (contract 03 gate 3): the ONE live assertion
      // that a successful exchange minted aivo_session — every journey's
      // invariant pack (assertClerkJourney) re-proves this posture per flow.
      const cookies = await context.cookies();
      const hasSession = cookies.some((c) => c.name === "aivo_session" && c.value.length > 0);
      evidence.aivoSessionPresent = hasSession;
      expect(
        hasSession,
        `[${journey}] the successful exchange must have minted aivo_session (gate 3, cookie write)`,
      ).toBe(true);
    });

    await test.step("Back cannot restore an authentication page", async () => {
      evidence.beforeBack = new URL(page.url()).pathname;
      evidence.historyLength = await page.evaluate(() => history.length);
      trackSigninRequests = true;
      const response = await page.goBack({ waitUntil: "domcontentloaded" }).catch(() => null);
      evidence.backResponseStatus = response?.status() ?? null;
      evidence.afterBackImmediate = new URL(page.url()).pathname;
      evidence.pageshowPersisted = await page
        .evaluate(
          () =>
            (window as unknown as { __aivoPageshowPersisted?: boolean }).__aivoPageshowPersisted ??
            null,
        )
        .catch(() => null);
      // The re-entry guard may need a beat (session/status round trip) —
      // poll the PATH, and on failure the message carries the evidence:
      // backResponseStatus null + persisted true  → BFCache restored the old
      //   page and the guard did not fire; persisted false + a /signin
      //   document request → the SERVER guard returned the page.
      await expect
        .poll(() => new URL(page.url()).pathname, {
          timeout: 30_000,
          message: `[${journey}] history.back() after success must never leave an auth page visible — ${JSON.stringify(evidence)}`,
        })
        .not.toMatch(/^\/signin(?:\/|$)/);
      evidence.signinRequestsDuringBack = signinRequestsDuringBack;
      trackSigninRequests = false;
      evidence.afterBack = new URL(page.url()).pathname;
    });

    await test.step("a hard direct visit to /signin redirects forward", async () => {
      // A SECOND page in the SAME browser context: this assertion runs
      // independently of the first page's history mechanics, and the guard
      // must hold for a brand-new document too.
      const direct: Page = await context.newPage();
      try {
        const response = await direct.goto("/signin", { waitUntil: "domcontentloaded" });
        evidence.directStatus = response?.status() ?? null;
        expect(
          response?.status() ?? 0,
          `[${journey}] /signin with a live session must answer a redirect/success, not an error`,
        ).toBeLessThan(400);
        await expect
          .poll(() => new URL(direct.url()).pathname, {
            timeout: 30_000,
            message: `[${journey}] /signin with a live session must redirect forward — ${JSON.stringify(evidence)}`,
          })
          .not.toMatch(/^\/signin(?:\/|$)/);
      } finally {
        await direct.close();
      }
    });
  });
});

test.describe("deterministic-no-retry", () => {
  test("exactly one request; fault card immediate; alert fired once; ref copyable", async () => {
    // Requires mocking session_write_failed / bridge_failed /
    // identity_unconfigured — server faults a live lane must not induce.
    test.fixme(
      true,
      `server-fault row — hermetic: ${HERMETIC.machine} ("deterministic faults — ZERO auto-retries": ` +
        `one request per state, no backoff) + ${HERMETIC.supportRef} (ref derivation) + ` +
        `${HERMETIC.states} (fault alert/analytics per state)`,
    );
  });
});

test.describe("transient-backoff", () => {
  for (const row of [
    "3 auto-retries at 1s/2s/4s then success",
    "exhaustion -> manual card with truthful attempt caption",
    "manual retry re-runs exchange only (Clerk session untouched)",
  ]) {
    test(row, async () => {
      // Timing-controlled 502 sequences require an injectable clock + mocked
      // fetch — impossible against a healthy deployment.
      test.fixme(
        true,
        `mocked-timing row — hermetic: ${HERMETIC.machine} ` +
          `("transient failures (backoff ×2, max 3 auto-retries)" + retry-count/attempt caption inputs)`,
      );
    });
  }
});

test.describe("stale-token", () => {
  test("single uncounted refresh-retry on first 401; restart on second", async () => {
    test.fixme(
      true,
      `mocked-401 row — hermetic: ${HERMETIC.machine} ` +
        `("401 → refresh clerk token once, retry once, then unauthorized" / "401 then 200 after refresh")`,
    );
  });
});

test.describe("review-and-lifecycle", () => {
  // DELEGATED — the REAL refusals are proven live by the journey matrix
  // (clerk-adult-journeys.spec.ts), which is stronger than a mocked bridge:
  //   "409 keeps Clerk session, creates nothing, shows review entry"
  //     → J11/J12/J19: invariant pack asserts the Clerk cookie still exists,
  //       expectedLinks 0 / stable user counts (nothing created), no
  //       aivo_session, and the C14 review-entry card renders.
  //   "each 403 variant renders its exact lifecycle card"
  //     → J13 (account_deactivated card) and J14 (tenant_suspended card with
  //       the notify-admin control), each with sessionCookie:false.
  test("tenant_legacy_only renders the legacy-door card with retained note", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");

    const journey = "review-and-lifecycle.legacy";
    const api = page.request;
    await seedCohort(api, { kind: "b2b_legacy_member", email: LEGACY_DOOR_EMAIL });
    try {
      const exchange = await signInWithClerkEmailCode(page, LEGACY_DOOR_EMAIL);
      expect(exchange.status, `[${journey}] legacy-pinned B2B tenant must refuse exchange with 403`).toBe(403);
      expect(exchange.body?.error, `[${journey}] refusal envelope must carry tenant_legacy_only`).toBe(
        "tenant_legacy_only",
      );

      const card = page.getByTestId("auth-lifecycle-card");
      await expect(card, `[${journey}] legacy-door lifecycle card must render`).toBeVisible({
        timeout: 30_000,
      });
      await expect(
        page.getByTestId("auth-legacy-door"),
        `[${journey}] legacy-door marker must be attached`,
      ).toBeAttached();

      const cookies = await context.cookies();
      expect(
        cookies.some((c) => c.name === "aivo_session" && c.value.length > 0),
        `[${journey}] tenant_legacy_only refusal must never mint aivo_session`,
      ).toBe(false);
      expect(
        cookies.some((c) => /^(__session|__client|__clerk)/.test(c.name) && c.value.length > 0),
        `[${journey}] Clerk session cookie must remain intact on legacy-door refusal`,
      ).toBe(true);

      await card.getByRole("button").first().click();
      await expect(page, `[${journey}] primary action must route to /signin/legacy`).toHaveURL(
        /\/signin\/legacy/,
        { timeout: 15_000 },
      );
    } finally {
      await seedCohort(api, { kind: "pin_tenant", email: LEGACY_DOOR_EMAIL, authProvider: "clerk" }).catch(
        () => {},
      );
    }
  });
});

test.describe("learner-memory", () => {
  test("chooser on first device; restored + note on return; revocation falls back", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");

    const journey = "learner-memory";
    const api = page.request;
    const learnerNames = ["E2ELearnerA", "E2ELearnerB", "E2ELearnerC"];
    const seed = await seedCohort(api, {
      kind: "parent_multi_learners",
      email: LEARNER_MEMORY_EMAIL,
      learnerNames,
    });
    const adultUserId = seed.userId!;
    const learnerAId = seed.learnerIds?.[0];
    expect(adultUserId, `[${journey}] seeded parent UUID must be present`).toBeTruthy();
    expect(seed.learnerIds?.length, `[${journey}] 3 learners must be seeded`).toBe(3);

    try {
      await test.step("first device sign-in lands on /context chooser and persists IDs only", async () => {
        const exchange = await signInWithClerkEmailCode(page, LEARNER_MEMORY_EMAIL);
        expect(exchange.status, `[${journey}] initial exchange must succeed`).toBe(200);
        expect(exchange.body?.contexts?.learners?.length ?? 0).toBeGreaterThanOrEqual(3);

        await expect(page, `[${journey}] ambiguous multi-learner parent must land on /context`).toHaveURL(
          /\/context(?:\?|$)/,
          { timeout: 30_000 },
        );
        await expect(page.getByRole("button", { name: /E2ELearnerA/ })).toBeVisible({
          timeout: 15_000,
        });
        await expect(page.getByRole("button", { name: /E2ELearnerB/ })).toBeVisible();

        // The tile is server-rendered and visible before React attaches its
        // handler, so a click that lands in that window does nothing (first
        // staging run: clicked ~0.1 s after the document arrived, ~0.3 s
        // before the page's first client fetch; no navigation in 15 s).
        // Click until the navigation happens. A click only counts once the
        // handler runs, and after the navigation the tile is gone.
        await expect(async () => {
          if (!/\/signin\/learner/.test(page.url())) {
            await page.getByRole("button", { name: /E2ELearnerA/ }).click({ timeout: 5_000 });
          }
          await expect(page).toHaveURL(/\/signin\/learner/, { timeout: 5_000 });
        }, `[${journey}] choosing learner must navigate to /signin/learner`).toPass({ timeout: 30_000 });
        // The learner sign-in must hold for a signed-in parent, not flash by
        // on the way to /parent/home: the URL stays. Before account entry v2
        // the PIN pad renders for the parent to hand over. With v2 on, the
        // same route first asks the parent to sign out of this device
        // ("Sign out of this device?", Sign out / Stay signed in), and the
        // pad follows the sign-out (signin/learner/page.tsx).
        const pinKey = page.getByRole("button", { name: "5", exact: true });
        const handoff = page.getByRole("heading", { name: "Sign out of this device?" });
        await expect(
          pinKey.or(handoff).first(),
          `[${journey}] a signed-in parent must be served the learner hand-off`,
        ).toBeVisible({ timeout: 15_000 });
        if (await handoff.isVisible()) {
          await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeEnabled();
          await expect(page.getByRole("link", { name: "Stay signed in", exact: true })).toBeVisible();
        }
        await expect(page, `[${journey}] /signin/learner must not redirect a signed-in parent`).toHaveURL(
          /\/signin\/learner/,
        );

        const rawMemory = await page.evaluate(
          (id) => window.localStorage.getItem(`aivo_ctx:${id}`),
          adultUserId,
        );
        expect(rawMemory, `[${journey}] localStorage aivo_ctx:${adultUserId} must be populated`).toBeTruthy();
        const parsed = JSON.parse(rawMemory!) as Record<string, unknown>;
        expect(parsed.learnerId, `[${journey}] stored learnerId must match E2ELearnerA`).toBe(learnerAId);
        expect(typeof parsed.savedAt).toBe("number");
        expect(rawMemory).not.toContain("E2ELearnerA");
        expect(parsed).not.toHaveProperty("name");
      });

      await test.step("return exchange auto-restores learner A and renders one-shot ContextRestoredNote", async () => {
        await context.clearCookies({ name: "aivo_session" });
        const returnExchange = await captureExchange(
          page,
          async () => {
            await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
          },
          OTP_EXCHANGE_BUDGET_MS,
        );
        expect(returnExchange.status, `[${journey}] return exchange must answer 200`).toBe(200);

        await expect(page, `[${journey}] restored memory must bypass chooser to /parent/home`).toHaveURL(
          /\/parent\/home/,
          { timeout: 30_000 },
        );
        const note = page.getByTestId("auth-context-restored-note");
        await expect(note, `[${journey}] one-shot ContextRestoredNote must be visible`).toBeVisible({
          timeout: 15_000,
        });
        await expect(note).toContainText("E2ELearnerA");

        const remainingFlag = await page.evaluate(() =>
          window.sessionStorage.getItem("aivo_ctx_restored"),
        );
        expect(remainingFlag, `[${journey}] sessionStorage restore flag must clear after first read`).toBeNull();
      });

      await test.step("revoking learner A falls back cleanly to /context chooser", async () => {
        await seedCohort(api, {
          kind: "unlink_parent_learner",
          email: LEARNER_MEMORY_EMAIL,
          learnerId: learnerAId,
        });
        await context.clearCookies({ name: "aivo_session" });
        const revokedExchange = await captureExchange(
          page,
          async () => {
            await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
          },
          OTP_EXCHANGE_BUDGET_MS,
        );
        expect(revokedExchange.status, `[${journey}] post-revocation exchange must answer 200`).toBe(200);
        const returnedNames = (revokedExchange.body?.contexts?.learners ?? []).map((l) => l.name);
        expect(returnedNames, `[${journey}] revoked learner A must no longer be authorized`).not.toContain(
          "E2ELearnerA",
        );

        await expect(page, `[${journey}] revoked remembered learner must fall back to /context`).toHaveURL(
          /\/context(?:\?|$)/,
          { timeout: 30_000 },
        );
        await expect(page.getByRole("button", { name: /E2ELearnerB/ })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole("button", { name: /E2ELearnerA/ })).toHaveCount(0);
        await expect(page.getByTestId("auth-context-restored-note")).toHaveCount(0);
      });
    } finally {
      if (learnerAId) {
        await seedCohort(api, {
          kind: "restore_parent_learner",
          email: LEARNER_MEMORY_EMAIL,
          learnerId: learnerAId,
        }).catch(() => {});
      }
    }
  });
});

test.describe("a11y-states", () => {
  test("focus -> heading, live regions, 44px targets, axe clean per state", async () => {
    // The failure states cannot be induced live (see never-stranded). Focus
    // + live-region semantics per state ARE proven hermetically in the
    // 16-row matrix (h1 focus on entry, role=alert/status per 06); what
    // remains open here is the per-state axe pass + 44px pixel measurement,
    // which need a real browser against induced states.
    test.fixme(
      true,
      `focus/live-region hermetic in ${HERMETIC.matrix}; axe-per-state + 44px measurement pending a live mocked-state harness`,
    );
  });
});

test.describe("analytics-allowlist", () => {
  test("all 11 states emit only allowlisted enum properties", async () => {
    test.fixme(
      true,
      `mock-state fuzz row — hermetic: ${HERMETIC.states} (every state's emissions) + ${HERMETIC.allowlist} (closed allowlist)`,
    );
  });
});
