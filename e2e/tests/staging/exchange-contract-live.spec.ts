import { test, expect } from "@playwright/test";
import {
  CLERK_TEST_MODE,
  FIXTURE_AUTH_TOKEN,
  seedCohort,
  signInWithClerkEmailCode,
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
 *               hermetic suite that proves the row, so a red hermetic run is
 *               the row's failure signal and the fixme reads as a pointer,
 *               never a hole.
 *
 * This spec runs in the staging-contract-chromium project (e2e/playwright
 * .config.ts) — deliberately OUTSIDE the zero-skip ran-count gates, because
 * Playwright reports fixme as skipped; the deploy step still fails on any
 * real failure via the exit code.
 */

const BASE = process.env.E2E_BASE_URL;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const FIXTURES = !!FIXTURE_AUTH_TOKEN;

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

/** Same stable-alias discipline as clerk-adult-journeys.spec.ts. */
const EMAIL_DOMAIN = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com";
const clerkTestEmail = (tag: string) => `e2e-clerk-${tag}+clerk_test@${EMAIL_DOMAIN}`;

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
  // e2e/tests/staging/canonical-host.spec.ts (same staging-contract project,
  // gated on E2E_APEX_URL until apex DNS exists):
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
  // the first row's outcome), so they are proven in a single live journey:
  //   1. after success, history.back() never lands on /signin/* (the exchange
  //      navigated with REPLACE and every auth route carries the session
  //      guard — apps/web redirectForwardIfSignedIn);
  //   2. visiting /signin with a live session redirects forward.
  test("back() after success never re-enters /signin/*; live session on auth route redirects forward", async ({
    page,
    context,
  }) => {
    requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "history-scrub";
    const email = clerkTestEmail("scrub");

    await seedCohort(page.request, { kind: "pre_clerk_parent", email });
    const exchange = await signInWithClerkEmailCode(page, email);
    expect(exchange.status, `[${journey}] the sign-in journey must succeed first`).toBe(200);
    await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });

    // Cookie-write reference (contract 03 gate 3): the ONE live assertion
    // that a successful exchange minted aivo_session — every journey's
    // invariant pack (e2e/utils/clerk-journey.ts assertClerkJourney) re-proves
    // this posture per flow, present on 200 and absent on refusals.
    const cookies = await context.cookies();
    expect(
      cookies.some((c) => c.name === "aivo_session" && c.value.length > 0),
      `[${journey}] the successful exchange must have minted aivo_session (gate 3, cookie write)`,
    ).toBe(true);

    // Row 1: back() must never re-enter an auth surface. The verification
    // route itself was REPLACED; earlier /signin history entries are covered
    // by the session guard, which bounces a signed-in visitor forward.
    await page.goBack().catch(() => null);
    await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });
    expect(
      new URL(page.url()).pathname.startsWith("/signin"),
      `[${journey}] history.back() after success must never land on /signin/*`,
    ).toBe(false);

    // Row 2: a DIRECT visit to /signin with the live session redirects
    // forward — the guard is a property of the route, not of history.
    await page.goto("/signin");
    await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });
    expect(
      new URL(page.url()).pathname.startsWith("/signin"),
      `[${journey}] /signin with a live session must redirect forward`,
    ).toBe(false);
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
  test("tenant_legacy_only renders the legacy-door card with retained note", async () => {
    // No live journey drives a legacy-pinned tenant through a CLERK sign-in
    // (J15/J16 prove the legacy DOOR policy, not this card). The card render
    // (auth-legacy-door testid, primary action) IS proven hermetically in the
    // 16-row matrix; what stays live-only is a legacy-pinned Clerk journey.
    test.fixme(
      true,
      `card render hermetic in ${HERMETIC.matrix} (auth-legacy-door row); ` +
        `mapping in ${HERMETIC.machine}; live legacy-pinned Clerk journey pending a tenant seam`,
    );
  });
});

test.describe("learner-memory", () => {
  test("chooser on first device; restored + note on return; revocation falls back", async () => {
    // Needs a 2-learner parent cohort seam the WS-6 fixture routes do not
    // mint yet; the storage discipline (IDs only, revocation wins, one-shot
    // note) is proven hermetically.
    test.fixme(
      true,
      `fixture gap (2-learner cohort seam) — storage/restore rules hermetic in ${HERMETIC.memory}`,
    );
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
