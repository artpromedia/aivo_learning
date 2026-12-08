import { test, expect, type Page } from "@playwright/test";
import {
  CLERK_TEST_MODE,
  FIXTURE_AUTH_TOKEN,
  assertClerkJourney,
  clerkState,
  clerkTokenClaims,
  holdExchange,
  mintInvite,
  reactivateParent,
  seedCohort,
  signInWithClerkEmailCode,
  signInWithClerkPassword,
  signInWithClerkSmsCode,
  signUpFamilyWithClerkEmailCode,
  acceptInvitationWithClerkEmailCode,
  accessEntryServed,
  openInvitation,
  waitForAdultEntry,
  ACCESS_ENTRY_EMAIL_INPUT,
  ACCESS_ENTRY_TEST_ID,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  PRIVILEGED_STEP_UP_BUDGET_MS,
  completePrivilegedStepUp,
  type MintableInviteRole,
} from "../../utils/clerk-journey";
import { clearClerkFixtureMfa } from "../../utils/clerk-fixture-users";
import { pruneBootstrapClerkUsers } from "../../utils/clerk-user-prune";

/**
 * WS-6 — the Clerk adult-auth journey matrix as real-browser evidence against
 * a DEPLOYED environment (ADR 0022 rollout).
 *
 * Every journey drives the REAL sign-in surfaces in Chromium: the v1 unified
 * start (/signin → email / phone / password / legacy) or, with account entry
 * v2 on (AIVO_AUTH_ENTRY_V2, decision D1), AccessEntry (/signin → address →
 * discovery → password or email code; /signup for a new family; the
 * invitation card for invited adults). The drivers in utils/clerk-journey.ts
 * detect which entry the deployment serves. Each journey asserts the one seam that makes
 * the rollout safe: POST /api/auth/clerk/session — the context exchange whose
 * 200 body carries user{id,role,tenantId} FROM identity-svc (never the
 * client). "The AIVO JWT sub is the existing AIVO UUID" is asserted there,
 * and the fixture read-side (GET /api/__test__/clerk-state) proves the
 * database invariants a black-box browser cannot see: no duplicate user or
 * tenant rows, exactly one identity link per Clerk subject, and the audit
 * events the design contract requires.
 *
 * WRITE DISCIPLINE (staging-lane rule): the ONLY mutations are the WS-6
 * fixture seams (/api/__test__/clerk-cohort etc., x-fixture-auth gated) and
 * the product's own sign-in writes. Every fixture identity is a stable
 * `e2e-clerk-*` alias so seeding is idempotent run over run; destructive
 * states (deactivated account, suspended tenant) are restored in `finally`
 * so the suite is re-runnable. The one deliberate accretion is the bootstrap
 * journey (J6): proving "exactly one user + one tenant created" REQUIRES an
 * identity AIVO has never seen, so each certification run bootstraps one
 * fresh family through the product path — the same row a real signup writes.
 *
 * RE-RUN SEMANTICS: a first-time journey proves the JIT gate it names
 * (resolution `email` / `ledger` / `invitation`); on later runs the identity
 * link created by that first pass legitimately wins at gate 1 (resolution
 * `linked` — the product working as designed). Journeys therefore accept the
 * documented resolution SET while pinning the invariant that cannot drift:
 * the SAME AIVO UUID, exactly one link, no shadow rows.
 *
 * GATES (requireOrSkip — certification mode turns every skip red):
 *   E2E_BASE_URL                      always (whole file self-skips without it)
 *   E2E_FIXTURE_AUTH_TOKEN            fixture-backed journeys (clerk-cohort/-state)
 *   E2E_CLERK_TEST_MODE=1             OTP-driven flows (+clerk_test / 424242 on a
 *                                     Clerk DEVELOPMENT instance — never production)
 *   E2E_CLERK_MIGRATED_EMAIL/_PASSWORD the imported-password journey (J1): a
 *                                     credential the migration CLI imported into
 *                                     Clerk — not mintable from a fixture route
 *   E2E_CLERK_SMS=1                   the SMS-OTP journey (J12): staging must run
 *                                     CLERK_SMS_ENABLED (spend-bearing factor —
 *                                     see clerk-start-methods.yaml's framing)
 *   E2E_CLERK_SUBJECT                 optional J5 override (see the journey)
 *
 * NOT DEVICE-AUTOMATABLE (deviations, recorded in journey-manifest.yaml the
 * same way apps/mobile/.maestro/flows/clerk-start-methods.yaml frames them):
 *   - social OAuth (J3): the Google/Apple/Microsoft consent leg leaves the
 *     app for provider-owned UI; the certified inventory assertion (buttons
 *     render) is executable, the round-trip is `provider:` debt;
 *   - enterprise SSO (J10): the IdP round-trip is provider-owned; the
 *     CONTROLLED PRE-LINK lane below proves the post-IdP contract (link →
 *     staff UUID + role) and the SSO discovery door render is asserted.
 */

const BASE = process.env.E2E_BASE_URL;
const MIGRATED_EMAIL = process.env.E2E_CLERK_MIGRATED_EMAIL;
const MIGRATED_PASSWORD = process.env.E2E_CLERK_MIGRATED_PASSWORD;
const CLERK_SUBJECT = process.env.E2E_CLERK_SUBJECT;
const SMS_POSTURE = process.env.E2E_CLERK_SMS === "1";
// J3 social-provider posture: 1 once Apple + Microsoft SSO connections are
// enabled on the staging Clerk instance (the app renders provider buttons
// from the instance's enabled providers — UnifiedStart methodAvailable).
const SOCIAL_POSTURE = process.env.E2E_CLERK_SOCIAL === "1";
const TEST_PHONE = process.env.E2E_CLERK_TEST_PHONE ?? "+15555550100";
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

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

const FIXTURES = !!FIXTURE_AUTH_TOKEN;

/**
 * Stable fixture identities. `+clerk_test` addresses verify with the fixed
 * test-mode code on a Clerk development instance and never receive mail; the
 * SAME address maps to the SAME Clerk user run over run, which is what makes
 * the link-persistence re-run semantics above deterministic.
 */
const EMAIL_DOMAIN = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com";
const clerkTestEmail = (tag: string) => `e2e-clerk-${tag}+clerk_test@${EMAIL_DOMAIN}`;
const plainEmail = (tag: string) => `e2e-clerk-${tag}@${EMAIL_DOMAIN}`;

/**
 * Stable password for the LEGACY-door fixture parents (J13 reactivation,
 * J15/J16). Seeded only into isolated `E2E Family` fixture tenants behind the
 * x-fixture-auth routes; changing the env value orphans the previously seeded
 * hash — pick new fixture tags or reset via seed-parent if you rotate it.
 */
const FIXTURE_PASSWORD = process.env.E2E_CLERK_FIXTURE_PASSWORD ?? "E2e-clerk-fixture-2026!";

/** The deterministic inviter every minted invite hangs off — pinning ITS
 *  tenant pins the shared "E2E Fixture District" B2B tenant's door policy
 *  (tenants default to authProvider=legacy, which refuses B2B Clerk
 *  exchanges with tenant_legacy_only — staff journeys need dual). */
const DISTRICT_INVITER_EMAIL = "fixture-inviter@e2e.test";

const SIGNED_OUT = /\/signin/;

/** The URL never left the auth surface AND no aivo_session exists. */
async function expectStillSignedOut(page: Page, journey: string): Promise<void> {
  await expect(page, `[${journey}] refusal must keep the browser on the auth surface`).toHaveURL(
    SIGNED_OUT,
  );
}

/**
 * Exchange-contract C14 (screen specs 06): a 409 identity_review is fronted
 * by an ENTRY card (auth-review-entry) so the assertive announcement lands on
 * one clear step; the full review surface (auth-identity-review) mounts only
 * after its explicit "Start the review" primary.
 */
async function enterIdentityReview(page: Page, journey: string): Promise<void> {
  const entry = page.getByTestId("auth-review-entry");
  await expect(entry, `[${journey}] the C14 review-entry card must front the 409`).toBeVisible({
    timeout: 30_000,
  });
  await entry.getByRole("button").first().click();
  await expect(
    page.getByTestId("auth-identity-review"),
    `[${journey}] the full review surface must mount after the entry step`,
  ).toBeVisible();
}

test.describe("WS-6 Clerk adult journeys (deployed target)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  // ───────────────────────────────────────────────────────────────────────────
  // J1 — pre-Clerk parent signs in with the IMPORTED password.
  // The password hash was imported into Clerk by the migration CLI, so the
  // credential itself cannot be minted from a fixture route: the journey is
  // gated on a provisioned migrated identity (a half-set pair fails loud).
  // ───────────────────────────────────────────────────────────────────────────
  test("J1 pre-Clerk parent, imported password → same UUID, no new rows", async ({ page, context }) => {
    if (!!MIGRATED_EMAIL !== !!MIGRATED_PASSWORD) {
      throw new Error("E2E_CLERK_MIGRATED_EMAIL and E2E_CLERK_MIGRATED_PASSWORD must be set together");
    }
    requireOrSkip(!MIGRATED_EMAIL, "a migrated Clerk credential", "E2E_CLERK_MIGRATED_EMAIL/_PASSWORD");
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    const journey = "J1 imported-password parent";
    const api = page.request;

    // Idempotent AIVO-side family for the migrated identity (get-or-create).
    const seed = await seedCohort(api, {
      kind: "pre_clerk_parent",
      email: MIGRATED_EMAIL!,
      password: MIGRATED_PASSWORD!,
    });

    const exchange = await signInWithClerkPassword(page, MIGRATED_EMAIL!, MIGRATED_PASSWORD!);
    const claims = await clerkTokenClaims(page);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: seed.userId,
      expectedRole: "PARENT",
      expectedTenant: seed.tenantId,
      // First certified run proves the JIT gate (email — or ledger where the
      // migration CLI pre-linked); re-runs prove the link persisted (linked).
      resolutionOneOf: ["linked", "ledger", "email"],
      landing: /\/(parent|context|welcome)/,
      email: MIGRATED_EMAIL!,
      expectedUsers: 1,
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 1,
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J2 — pre-Clerk parent, email OTP + JIT link (gate 4). Staging runs the
  // migration flag ON, so the unique verified-email match links just-in-time.
  // ───────────────────────────────────────────────────────────────────────────
  test("J2 pre-Clerk parent, email OTP → JIT link, same UUID, family visible", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J2 email-OTP JIT link";
    const api = page.request;
    const email = clerkTestEmail("j02");

    const seed = await seedCohort(api, { kind: "pre_clerk_parent", email });
    const exchange = await signInWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: seed.userId,
      expectedRole: "PARENT",
      expectedTenant: seed.tenantId,
      resolutionOneOf: ["email", "linked"],
      familyLearnerName: "E2ELearner",
      email,
      expectedUsers: 1,
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 1,
      auditEvent: undefined,
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J3 — pre-Clerk parent via social OAuth JIT: NOT device-automatable. The
  // Google/Apple/Microsoft consent leg leaves the app for provider-owned UI
  // that a certification browser must not script. Exactly like the mobile
  // lane's clerk-start-methods.yaml ("Social providers (D) — the buttons must
  // exist even though the OAuth round-trip itself is not device-automatable"),
  // this journey pins the CERTIFIED PROVIDER INVENTORY — the buttons the
  // build actually offers — which is the cheapest guard against auth-config
  // drift. The post-consent contract (verified identifier → the same gate-4
  // JIT link) is proven by J2/J12 on the same resolution code path, and the
  // deviation is recorded as `provider:` debt in journey-manifest.yaml.
  // ───────────────────────────────────────────────────────────────────────────
  test("J3 social OAuth: certified provider inventory renders on /signin", async ({ page }) => {
    requireOrSkip(
      !SOCIAL_POSTURE,
      "staging social-provider posture (STAGING_CLERK_SOCIAL_PROVIDERS)",
      "E2E_CLERK_SOCIAL=1 once Apple + Microsoft SSO connections are enabled on the instance",
    );
    await page.goto("/signin");
    if ((await waitForAdultEntry(page)) === "v2") {
      // Account entry v2 renders the same certified inventory under the
      // address field, as named buttons (AccessEntry ProviderButton).
      const entry = page.getByTestId(ACCESS_ENTRY_TEST_ID);
      for (const [provider, label] of [
        ["google", "Continue with Google"],
        ["apple", "Continue with Apple"],
        ["microsoft", "Continue with Microsoft"],
      ] as const) {
        await expect(
          entry.getByRole("button", { name: label, exact: true }),
          `certified social provider "${provider}" must render on account entry v2`,
        ).toBeEnabled();
      }
      return;
    }
    await expect(page.getByTestId("auth-clerk-start-screen")).toBeVisible();
    for (const provider of ["google", "apple", "microsoft"] as const) {
      await expect(
        page.getByTestId(`auth-clerk-${provider}`),
        `certified social provider "${provider}" must render on the unified start`,
      ).toBeVisible();
    }
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J4 — unsupported-hash parent recovers passwordless. The fixture seeds a
  // digest Clerk cannot import ($unsupported-scheme$…); the account must
  // still recover through the email-OTP lane onto the SAME UUID.
  // ───────────────────────────────────────────────────────────────────────────
  test("J4 unsupported-hash parent recovers via email OTP → same UUID, no duplicate", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J4 unsupported-hash recovery";
    const api = page.request;
    const email = clerkTestEmail("j04-hash");

    const seed = await seedCohort(api, { kind: "pre_clerk_parent", email, unsupportedHash: true });
    const exchange = await signInWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: seed.userId,
      expectedRole: "PARENT",
      expectedTenant: seed.tenantId,
      resolutionOneOf: ["email", "linked"],
      familyLearnerName: "E2ELearner",
      email,
      expectedUsers: 1,
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 1,
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J5 — existing Clerk user reconciled through the migration LEDGER (gate 2).
  //
  // DETERMINISTIC-SUBJECT DESIGN: the ledger row must name the Clerk user id
  // BEFORE the first exchange resolves, but the id is only knowable after
  // Clerk authenticates. Two lanes, one code path:
  //   - E2E_CLERK_SUBJECT set (a pre-provisioned instance where the fixture
  //     email's Clerk user id is known): seed ledger_prelink up front;
  //   - otherwise HOLD the first exchange request (holdExchange), read the
  //     REAL {sub} from the browser's own Clerk session token — deterministic
  //     because a development instance maps the same +clerk_test address to
  //     the same Clerk user forever — seed ledger_prelink against it, then
  //     release. Gate 2 adopts the ledger row on that very first resolution.
  // Re-runs: the adopted link wins at gate 1 (`linked`), and its
  // migrationSource stays "migration" — asserted below, proving the link's
  // LEDGER provenance even when the ledger gate itself no longer fires.
  // ───────────────────────────────────────────────────────────────────────────
  test("J5 existing Clerk user reconciled via migration ledger → same UUID", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J5 ledger reconciliation";
    const api = page.request;
    const email = clerkTestEmail("j05-ledger");

    const seed = await seedCohort(api, { kind: "pre_clerk_parent", email });

    let held: { released: Promise<void> } | null = null;
    if (CLERK_SUBJECT) {
      await seedCohort(api, { kind: "ledger_prelink", email, clerkUserId: CLERK_SUBJECT });
    } else {
      held = holdExchange(page, async () => {
        const claims = await clerkTokenClaims(page);
        await seedCohort(api, { kind: "ledger_prelink", email, clerkUserId: claims.sub });
      });
    }

    const exchange = await signInWithClerkEmailCode(page, email);
    if (held) await held.released; // surface a failed ledger seed as ITS error
    const claims = await clerkTokenClaims(page);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: seed.userId,
      expectedRole: "PARENT",
      expectedTenant: seed.tenantId,
      resolutionOneOf: ["ledger", "linked"],
      familyLearnerName: "E2ELearner",
      email,
      expectedUsers: 1,
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 1,
    });

    // Ledger provenance survives re-runs: the one link is migration-sourced.
    const state = await clerkState(api, { subject: claims.sub });
    expect(
      state.links?.[0]?.migrationSource,
      `[${journey}] the identity link must carry migrationSource=migration (ledger adoption, not JIT)`,
    ).toBe("migration");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J6 — post-Clerk NEW parent bootstrap (gate 6). Proving "exactly ONE user
  // + ONE tenant" requires an identity AIVO has never seen, so this journey
  // uses a per-run unique +clerk_test address and diffs clerk-state
  // before/after — the one deliberate accretion in this file (one bootstrap
  // family per certification run, the same row a real signup writes).
  // ───────────────────────────────────────────────────────────────────────────
  test("J6 new-parent bootstrap → exactly one user + one tenant, /welcome", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J6 new-parent bootstrap";
    const api = page.request;
    // Sweep PREVIOUS runs' bootstrap users first: the per-run accretion below
    // collides with the dev instance's 100-user cap (user_quota_exceeded,
    // Deploy — Staging #724 — surfaced as an opaque exchange timeout).
    await pruneBootstrapClerkUsers(EMAIL_DOMAIN);
    const email = clerkTestEmail(
      `boot-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    );

    const before = await clerkState(api, { email });
    expect(
      before.usersByEmail?.length ?? 0,
      `[${journey}] the fresh identity must not exist before the journey`,
    ).toBe(0);

    // A new parent bootstraps through family account creation. Under account
    // entry v2 that is the only door: identity-svc refuses a sign_in
    // exchange for an address it has never seen (signup_disabled). On the v1
    // unified start the driver's /signin email lane pivots to sign-up.
    const exchange = await signUpFamilyWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);
    expect(
      exchange.body?.onboarding?.isNewUser,
      `[${journey}] the exchange must declare a NEW user (bootstrap)`,
    ).toBe(true);

    const after = await clerkState(api, { email });
    const bootstrappedId = after.usersByEmail?.[0]?.userId;

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: bootstrappedId,
      expectedRole: "PARENT",
      resolutionOneOf: ["bootstrap"],
      landing: /\/welcome/,
      email,
      expectedUsers: 1, // exactly ONE new user…
      expectedTenants: 1, // …and exactly ONE new tenant — never two
      subject: claims.sub,
      expectedLinks: 1,
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J7/J8/J9 — invited teacher / caregiver / therapist. The invite is minted
  // by the same fixture seam the district console's mint path shares
  // (mint-invite, role from the SENDER); the invited adult signs in with the
  // invited +clerk_test address and the role comes from the INVITE row —
  // asserted from clerk-state, never from anything the client sent.
  // First run: gate 3 consumes the invite during the exchange (resolution
  // `invitation`, CLERK_INVITE_ACCEPTED audited against the invite id) and
  // the /invite surface confirms with its already-accepted continue path.
  // Re-runs: the linked staff account accepts the freshly minted invite
  // through the explicit accept surface (join-organization semantics).
  // ───────────────────────────────────────────────────────────────────────────
  for (const role of ["TEACHER", "CAREGIVER", "THERAPIST"] as MintableInviteRole[]) {
    const n = { TEACHER: "J7", CAREGIVER: "J8", THERAPIST: "J9" }[role];
    test(`${n} invited ${role.toLowerCase()} accepts and gets the invite's role`, async ({ page, context }) => {
      requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
      requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
      const journey = `${n} invited ${role.toLowerCase()}`;
      const api = page.request;
      const email = clerkTestEmail(`invite-${role.toLowerCase()}`);

      const invite = await mintInvite(api, { email, role, ttlMinutes: 30 });
      // The shared B2B fixture district defaults to authProvider=legacy which
      // refuses Clerk exchanges (tenant_legacy_only) — pin it to dual, the
      // rollout posture, via the deterministic inviter row the mint ensured.
      await seedCohort(api, {
        kind: "pin_tenant",
        email: DISTRICT_INVITER_EMAIL,
        authProvider: "dual",
      });

      // v1: entering via the invitation link captures the invite context in
      // the signed auth-state cookie (middleware) and bounces to sign-in.
      // Account entry v2: the invitation card stays up, the adult signs in
      // from it with the invited address, then accepts; the acceptance links
      // the account to the invite's role and the exchange follows.
      const surface = await openInvitation(page, invite.token);
      let exchange;
      let claims;
      if (surface === "v2") {
        exchange = await acceptInvitationWithClerkEmailCode(page, email);
        claims = await clerkTokenClaims(page);
        expect(exchange.status, `[${journey}] exchange must succeed`).toBe(200);
        await page.waitForURL((u) => !u.pathname.startsWith("/invite"), { timeout: 30_000 });
      } else {
        exchange = await signInWithClerkEmailCode(page, email);
        claims = await clerkTokenClaims(page);
        expect(exchange.status, `[${journey}] exchange must succeed`).toBe(200);

        // The invite-accept surface renders for the signed-in adult…
        await page.waitForURL(/\/invite\//, { timeout: 30_000 });
        await expect(page.getByTestId("auth-invite-accept"), `[${journey}] invite accept surface`).toBeVisible();
        await page.getByTestId("auth-invite-accept").click();
        // …and completes either directly (fresh invite, join-organization) or
        // through the already-accepted confirmation (gate 3 consumed it during
        // the exchange on a first run).
        const alreadyContinue = page.getByRole("button", { name: /continue/i });
        await Promise.race([
          page.waitForURL((u) => !u.pathname.startsWith("/invite"), { timeout: 30_000 }).catch(() => {}),
          alreadyContinue.waitFor({ state: "visible", timeout: 30_000 }).catch(() => {}),
        ]);
        if (/\/invite\//.test(page.url())) {
          await alreadyContinue.click();
          await page.waitForURL((u) => !u.pathname.startsWith("/invite"), { timeout: 30_000 });
        }
      }
      const resolvedId = exchange.body?.user?.id;

      // Role FROM THE INVITE, read back from AIVO — and exactly one account.
      const state = await clerkState(api, { email });
      expect(
        state.usersByEmail?.map((u) => u.role),
        `[${journey}] the invited account's role must come from the invite row`,
      ).toEqual([role]);
      expect(
        state.usersByEmail?.[0]?.userId,
        `[${journey}] the exchange subject must be the invited account`,
      ).toBe(resolvedId);

      await assertClerkJourney({
        journey,
        page,
        context,
        api,
        exchange,
        expectedUuid: resolvedId,
        expectedRole: role,
        resolutionOneOf: ["invitation", "linked"],
        email,
        expectedUsers: 1,
        expectedTenants: 1,
        subject: claims.sub,
        expectedLinks: 1,
      });
    });
  }

  // ───────────────────────────────────────────────────────────────────────────
  // J10 — district/school staff. The enterprise-SSO IdP round-trip is NOT
  // automatable (provider-owned IdP UI + org secrets — same class of
  // deviation as J3, recorded as `provider:` debt in the manifest). What IS
  // deterministic is everything after the IdP: an ACTIVE identity link must
  // resolve the staff UUID with the STAFF role (staff accounts never
  // JIT-link — gate 4 refuses privileged roles by design, so the pre-link is
  // the only lane). This journey drives that CONTROLLED PRE-LINK lane with
  // the real browser identity, and pins the SSO discovery door render.
  //
  // Account entry v2 also refuses a staff session on a first factor alone
  // (identity-svc clerk-exchange: 403 mfa_required, then "Confirm it's
  // you"). Under v2 the journey proves that refusal and then earns the
  // session the way staff do: it enrols an authenticator from the setup key
  // the page shows and answers Clerk's challenge with a real TOTP code.
  // ───────────────────────────────────────────────────────────────────────────
  test("J10 district staff via controlled pre-link; SSO discovery door renders", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS + PRIVILEGED_STEP_UP_BUDGET_MS);
    const journey = "J10 staff controlled pre-link";
    const api = page.request;
    const email = clerkTestEmail("j10-staff");

    // The SSO discovery door itself must be served (the IdP leg starts here).
    // v1 serves it at /signin/sso (#sso-email). Account entry v2 folds it
    // into the address field: /signin/sso returns to /signin, where
    // Continue runs the same discovery and an SSO domain goes to its
    // organization's connection.
    await page.goto("/signin/sso");
    const ssoDoor = page.locator("#sso-email").or(page.locator(ACCESS_ENTRY_EMAIL_INPUT)).first();
    await expect(ssoDoor, `[${journey}] SSO discovery door`).toBeVisible();
    const v2Entry = await page.locator(ACCESS_ENTRY_EMAIL_INPUT).isVisible();
    if (v2Entry) {
      await expect(page, `[${journey}] v2 serves the discovery door on /signin`).toHaveURL(/\/signin(\?|$)/);
      await expect(page.locator(ACCESS_ENTRY_EMAIL_INPUT), `[${journey}] SSO discovery door`).toBeEditable();
      // The step-up below enrols an authenticator, so the fixture's Clerk
      // account must start with none (the previous run enrolled one).
      const mfa = await clearClerkFixtureMfa(email);
      expect(
        ["cleared", "none", "no-account"],
        `[${journey}] the fixture's Clerk second factors must be cleared before the step-up (got ${mfa})`,
      ).toContain(mfa);
    }

    const seed = await seedCohort(api, { kind: "staff", email, role: "DISTRICT_ADMIN" });
    await seedCohort(api, { kind: "pin_tenant", email, authProvider: "dual" });

    // Deterministic-subject seam (same design as J5): hold the first
    // exchange, link the REAL {issuer, subject} to the staff UUID, release.
    const held = holdExchange(page, async () => {
      const claims = await clerkTokenClaims(page);
      await seedCohort(api, {
        kind: "identity_link",
        email,
        clerkUserId: claims.sub,
        issuer: claims.iss,
      });
    });

    const firstFactor = await signInWithClerkEmailCode(page, email);
    await held.released;
    let exchange = firstFactor;
    if (v2Entry) {
      expect(
        { status: firstFactor.status, error: firstFactor.body?.error },
        `[${journey}] v2 must refuse the staff session until a second factor is verified ` +
          `(got ${firstFactor.status}: ${JSON.stringify(firstFactor.body)})`,
      ).toEqual({ status: 403, error: "mfa_required" });
      exchange = await completePrivilegedStepUp(page, journey);
    }
    const claims = await clerkTokenClaims(page);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      expectedUuid: seed.userId,
      expectedRole: "DISTRICT_ADMIN", // staff role from AIVO, never client-supplied
      expectedTenant: seed.tenantId,
      resolutionOneOf: ["linked"],
      landing: /\/(admin|context)/,
      email,
      expectedUsers: 1,
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 1,
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J11 — duplicate EMAIL collision → identity review, no shadow rows. Two
  // distinct parents hold the same verified address (the twin lives under a
  // synthetic twin-* account email, so usersByEmail counts the CANONICAL
  // holder: it must stay exactly 1 — a shadow bootstrap would make it 2).
  // ───────────────────────────────────────────────────────────────────────────
  test("J11 duplicate email → identity review with IR reference, no shadow rows", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J11 duplicate-email collision";
    const api = page.request;
    const email = clerkTestEmail("j11-dupe");

    await seedCohort(api, { kind: "duplicate_email", email });
    const exchange = await signInWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);

    // N1 safe adoption: identity verified, nothing created, review offered —
    // fronted by the C14 entry card the exchange contract added.
    await enterIdentityReview(page, journey);
    await page.getByTestId("auth-identity-review-request").click();
    await expect(
      page.getByTestId("auth-notice-banner"),
      `[${journey}] review request must return a support reference`,
    ).toContainText(/IR-[A-Z0-9]{4}-[A-Z0-9]{4}/);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      status: 409,
      error: "identity_review",
      email,
      expectedUsers: 1, // STILL the canonical holder only — no third row
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 0, // nothing adopted while the collision stands
      auditEvent: "CLERK_IDENTITY_COLLISION",
      sessionCookie: false,
    });
    await expectStillSignedOut(page, journey);

    // The one-tap intake wrote its additive audit row for the same subject.
    const state = await clerkState(api, { subject: claims.sub });
    expect(
      state.auditEvents ?? [],
      `[${journey}] review request must audit CLERK_IDENTITY_REVIEW_REQUESTED`,
    ).toContain("CLERK_IDENTITY_REVIEW_REQUESTED");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J12 — duplicate PHONE collision (the shared family number). Driving SMS
  // OTP needs a Clerk test number (…55501XX, code 424242) AND the staging
  // deployment running CLERK_SMS_ENABLED — SMS is the spend-bearing,
  // abuse-attractive factor (docs/auth/clerk-sms-operations.md), so its
  // posture is an explicit gate, mirroring clerk-start-methods.yaml. The
  // duplicate-phone twins live under synthetic dupphone-* emails, so the
  // no-shadow-row proof here is the 409 itself + zero adopted links + the
  // collision audit — the same review surface as J11, indistinguishable by
  // design.
  //
  // ACCOUNT ENTRY V2 (owner decision, 2026-12-08): v2 has no phone sign-in
  // (docs/auth/account-entry-v2-release.md step 2), so no browser can reach
  // the SMS collision. Under v2 J12 proves the phone door stays closed: the
  // adult entry offers no phone method, and /signin/phone and
  // /signin/phone/verify return to the email entry without a phone field.
  // Without v2 it runs the SMS collision journey below, unchanged.
  // ───────────────────────────────────────────────────────────────────────────
  test("J12 phone sign-in closed under account entry v2; otherwise duplicate phone via SMS OTP → same review surface, no shadow rows", async ({ page, context }) => {
    if (await accessEntryServed(page)) {
      const journey = "J12 closed phone door (account entry v2)";
      const entry = page.getByTestId(ACCESS_ENTRY_TEST_ID);
      await expect(entry, `[${journey}] account entry v2 on /signin`).toBeVisible();
      await expect(
        page.getByTestId("auth-clerk-phone-method"),
        `[${journey}] the adult entry must offer no phone method`,
      ).toHaveCount(0);
      await expect(
        entry.getByRole("button", { name: /phone/i }).or(entry.getByRole("link", { name: /phone/i })),
        `[${journey}] no control on the adult entry may lead to phone sign-in`,
      ).toHaveCount(0);
      await expect(page.locator(ACCESS_ENTRY_EMAIL_INPUT), `[${journey}] the entry asks for an email address`).toHaveAttribute(
        "type",
        "email",
      );
      for (const path of ["/signin/phone", "/signin/phone/verify"]) {
        await page.goto(path);
        await expect(page, `[${journey}] ${path} must return to the email entry`).toHaveURL(/\/signin\?adult=1$/);
        await expect(page.locator(ACCESS_ENTRY_EMAIL_INPUT), `[${journey}] ${path} lands on the email field`).toBeVisible();
        await expect(page.locator("#phone-input"), `[${journey}] ${path} must not serve a phone field`).toHaveCount(0);
      }
      return;
    }
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    requireOrSkip(!SMS_POSTURE, "staging SMS posture (CLERK_SMS_ENABLED)", "E2E_CLERK_SMS=1");
    const journey = "J12 duplicate-phone collision";
    const api = page.request;

    await seedCohort(api, { kind: "duplicate_phone", phone: TEST_PHONE });
    const exchange = await signInWithClerkSmsCode(page, TEST_PHONE);
    const claims = await clerkTokenClaims(page);

    await enterIdentityReview(page, journey);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      status: 409,
      error: "identity_review",
      subject: claims.sub,
      expectedLinks: 0,
      auditEvent: "CLERK_IDENTITY_COLLISION",
      sessionCookie: false,
    });
    await expectStillSignedOut(page, journey);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J13 — deactivated account fails closed. Deactivated users are invisible
  // to identifier matching by design (enumeration safety), so only a
  // pre-existing identity link can resolve one: phase A signs the ACTIVE
  // parent in once (creating the real link — the product-path equivalent of
  // the identity_link fixture, bound to the true issuer+subject), phase B
  // deactivates and proves the refusal. Restored in `finally` (seed-parent
  // resets deactivatedAt AND restores the Clerk link the deactivation reconcile
  // suspended) so the suite is re-runnable; the same reset runs FIRST to
  // self-heal a crashed prior run. Before that restore existed, a suspended
  // link leaked across runs — every later phase-A resolved the suspended link
  // (exchange gate 1) and failed 403 before it could deactivate (the exact
  // Deploy — Staging J13 regression this repair closes).
  // ───────────────────────────────────────────────────────────────────────────
  test("J13 deactivated account → 403, deactivated card, no session", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J13 deactivated account";
    const api = page.request;
    const email = clerkTestEmail("j13-deact");

    await reactivateParent(api, { email, password: FIXTURE_PASSWORD }); // self-heal
    const seed = await seedCohort(api, { kind: "pre_clerk_parent", email });
    try {
      // Phase A: active sign-in establishes the link on the SAME UUID.
      const first = await signInWithClerkEmailCode(page, email);
      expect(first.status, `[${journey}] phase A (active) must sign in`).toBe(200);
      expect(first.body?.user?.id, `[${journey}] phase A resolves the seeded UUID`).toBe(seed.userId);
      const claims = await clerkTokenClaims(page);

      // Phase B: deactivate, drop every session, sign in again.
      await seedCohort(api, { kind: "deactivate", email });
      // Leave the app BEFORE clearing cookies. clerk-js on a live page writes
      // its session cookies back, and a Clerk session that survives the clear
      // makes /signin resolve it at once: the lifecycle card is up before the
      // driver can type an address (run 44560008297, first attempt).
      await page.goto("about:blank");
      await context.clearCookies();
      const exchange = await signInWithClerkEmailCode(page, email);

      await expect(page.getByTestId("auth-lifecycle-card"), `[${journey}] deactivated card`).toBeVisible();
      await assertClerkJourney({
        journey,
        page,
        context,
        api,
        exchange,
        status: 403,
        error: "account_deactivated",
        email,
        expectedUsers: 1, // a refused deactivated sign-in writes no shadow row
        expectedTenants: 1,
        subject: claims.sub,
        expectedLinks: 1, // the link remains; access does not
        sessionCookie: false,
      });
      await expectStillSignedOut(page, journey);
    } finally {
      await reactivateParent(api, { email, password: FIXTURE_PASSWORD });
    }
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J14 — suspended tenant → lifecycle interstitial naming the human who can
  // act (notify-admin), nothing deleted, no session. Restored in `finally`.
  // ───────────────────────────────────────────────────────────────────────────
  test("J14 suspended tenant → lifecycle card with notify-admin, no session", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J14 suspended tenant";
    const api = page.request;
    const email = clerkTestEmail("j14-susp");

    await seedCohort(api, { kind: "pre_clerk_parent", email });
    await seedCohort(api, { kind: "suspend_tenant", email });
    try {
      const exchange = await signInWithClerkEmailCode(page, email);

      await expect(page.getByTestId("auth-lifecycle-card"), `[${journey}] lifecycle card`).toBeVisible();
      await expect(
        page.getByTestId("auth-lifecycle-notify-admin"),
        `[${journey}] the card must carry the notify-admin control`,
      ).toBeAttached();

      await assertClerkJourney({
        journey,
        page,
        context,
        api,
        exchange,
        status: 403,
        error: "tenant_suspended",
        sessionCookie: false,
      });
      await expectStillSignedOut(page, journey);
    } finally {
      await seedCohort(api, { kind: "suspend_tenant", email, restore: true });
    }
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J15 — legacy tenant fallback: a tenant pinned authProvider=legacy keeps
  // its password door. Same legacy-door conventions as the write-journey
  // lane (parent-write-journeys.spec.ts): /signin/legacy is mode-safe, and
  // success = the app's own login action minted aivo_session and left /signin.
  // ───────────────────────────────────────────────────────────────────────────
  test("J15 legacy-pinned tenant: password login still succeeds on /signin/legacy", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    const journey = "J15 legacy tenant fallback";
    const api = page.request;
    const email = plainEmail("j15-legacy");

    await seedCohort(api, { kind: "pre_clerk_parent", email, password: FIXTURE_PASSWORD });
    // seed-parent refreshes the hash so a rotated E2E_CLERK_FIXTURE_PASSWORD
    // can never strand this fixture on a stale credential.
    await reactivateParent(api, { email, password: FIXTURE_PASSWORD });
    await seedCohort(api, { kind: "pin_tenant", email, authProvider: "legacy" });

    await page.goto("/signin/legacy");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(FIXTURE_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).first().click();

    await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
    const cookies = await context.cookies();
    expect(
      cookies.some((c) => c.name === "aivo_session" && c.value.length > 0),
      `[${journey}] the legacy door must mint aivo_session for a legacy-pinned tenant`,
    ).toBe(true);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J16 — clerk-only tenant refuses the legacy password door. The WRONG
  // password stays the generic no-match error (enumeration-safe: the door
  // policy is only disclosed AFTER a verified credential); the CORRECT
  // password yields "right password, wrong door" — org named, no session.
  // ───────────────────────────────────────────────────────────────────────────
  test("J16 clerk-pinned tenant: legacy door refuses even the correct password", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    const journey = "J16 clerk-only tenant";
    const api = page.request;
    const email = plainEmail("j16-clerkonly");

    await seedCohort(api, { kind: "pre_clerk_parent", email, password: FIXTURE_PASSWORD });
    await reactivateParent(api, { email, password: FIXTURE_PASSWORD });
    await seedCohort(api, { kind: "pin_tenant", email, authProvider: "clerk" });

    // WRONG password first: the generic error, and NEVER the door notice —
    // an unverified caller must learn nothing about the tenant's policy.
    await page.goto("/signin/legacy");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill("definitely-not-the-password");
    await page.getByRole("button", { name: /sign in/i }).first().click();
    await page.waitForURL(/\/signin(\/legacy)?\?.*error=/, { timeout: 30_000 });
    await expect(
      page.getByTestId("auth-legacy-clerk-required"),
      `[${journey}] a wrong password must NOT disclose the clerk-required door policy`,
    ).toHaveCount(0);

    // CORRECT password: credential verified, no legacy session issued, the
    // authorized door offered with the org named (sealed notice cookie).
    await page.goto("/signin/legacy");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(FIXTURE_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).first().click();

    const notice = page.getByTestId("auth-legacy-clerk-required");
    await expect(notice, `[${journey}] "right password, wrong door" must render`).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      notice,
      `[${journey}] the notice must name the organization (sealed cookie, never a URL param)`,
    ).toContainText(/E2E Family/);
    await expect(page.getByTestId("auth-legacy-continue-org"), `[${journey}] continue control`).toBeVisible();

    const cookies = await context.cookies();
    expect(
      cookies.some((c) => c.name === "aivo_session" && c.value.length > 0),
      `[${journey}] NO session may be minted by a refused legacy login`,
    ).toBe(false);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J17 — identity-link invariant (web). For a Clerk subject there is exactly
  // ONE active identity link, and it resolves to the seeded AIVO UUID. This
  // is a DATABASE invariant (unique (issuer, subject) on identity_links), not
  // device parity: the mobile half stays a separate requirement, proven by the
  // Maestro exchange (apps/mobile/.maestro/flows/clerk-adult-signin.yaml) on
  // the mobile lane.
  //
  // Self-contained by design. Run 38675319380 failed J17 because it read a
  // module-level subject that J2/J5 had written in an EARLIER worker process:
  // Playwright discards the worker after any failing test (J3/J12 there), so
  // the next test starts in a fresh process with empty module state, even
  // with workers: 1. It now seeds its own
  // deterministic fixture (same address → same Clerk user every run, so the
  // fixture is idempotent) and performs its own real email-OTP exchange
  // before reading the link ledger. No state crosses tests, workers or runs.
  // ───────────────────────────────────────────────────────────────────────────
  test("J17 identity-link invariant: own real exchange → exactly one active link to the seeded UUID", async ({ page }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J17 identity-link invariant";
    const api = page.request;
    const email = clerkTestEmail("j17");

    const seed = await seedCohort(api, { kind: "pre_clerk_parent", email });
    const exchange = await signInWithClerkEmailCode(page, email);
    expect(exchange.status, `[${journey}] the real exchange must succeed (got ${exchange.status}: ${exchange.body?.error ?? "no error"})`).toBe(200);
    expect(exchange.body?.user?.id, `[${journey}] the exchange must resolve the seeded AIVO UUID`).toBe(seed.userId);
    const { sub } = await clerkTokenClaims(page);

    const state = await clerkState(api, { subject: sub });
    expect(state.links?.length, `[${journey}] subject ${sub} must hold exactly ONE identity link`).toBe(1);
    expect(
      state.links?.[0]?.userId,
      `[${journey}] the one link must resolve to the seeded AIVO UUID; (issuer,subject) is unique so a divergent link cannot exist`,
    ).toBe(seed.userId);
    expect(state.links?.[0]?.status, `[${journey}] the link must be active`).toBe("active");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J18 — cross-tenant wrong-role denial WITH a Clerk-minted session. The
  // parent signs in through Clerk (the cookie comes from the exchange bridge)
  // and then requests a district-admin surface — the same deny-by-default
  // envelope the legacy-session lane proves (admin-rbac.spec.ts district
  // routes; parent-write-journeys proves the data-plane twin). Refusal must
  // carry no data.
  // ───────────────────────────────────────────────────────────────────────────
  test("J18 Clerk parent session is refused district surfaces with no leakage", async ({ page }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J18 wrong-role denial";
    const api = page.request;
    const email = clerkTestEmail("j02"); // the J2 parent — idempotent re-seed

    await seedCohort(api, { kind: "pre_clerk_parent", email });
    const exchange = await signInWithClerkEmailCode(page, email);
    expect(exchange.status, `[${journey}] the parent sign-in must succeed first`).toBe(200);

    // page.request carries the browser's Clerk-minted aivo_session cookie.
    const res = await page.request.get("/api/bff/identity/api/district/analytics/engagement");
    expect(
      [401, 403],
      `[${journey}] a parent session must be refused the district surface (got ${res.status()})`,
    ).toContain(res.status());
    const text = await res.text();
    expect(text, `[${journey}] the refusal must not leak family data`).not.toContain("E2ELearner");
    expect(text, `[${journey}] the refusal must not leak analytics payloads`).not.toContain('"engagement"');
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J19 — staff/admin accounts NEVER auto-link by identifier match. Gate 4
  // (unique verified-email JIT) is PARENT-only by design; a privileged holder
  // of the matched address must land in the review lane, never be adopted.
  // Live twin of the hermetic proof (services/identity-svc/tests/
  // clerk-exchange.test.ts — "a staff account matched by email is 409
  // identity_review"): a SCHOOL_ADMIN holding the verified address with NO
  // identity link and NO ledger row (contrast J10, whose controlled pre-link
  // is the ONLY lane staff may enter through) signs in via the real email-OTP
  // surface. The exchange must answer 409 identity_review, render the C14
  // review-entry card, adopt ZERO links, audit the collision, and mint no
  // session. Re-runs are deterministic: the refusal never creates the link
  // that could win gate 1 on a later pass.
  // ───────────────────────────────────────────────────────────────────────────
  test("J19 staff email match never auto-links → 409 review entry, no link, no session", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J19 staff no-auto-link";
    const api = page.request;
    const email = clerkTestEmail("j19-staff");

    // Staff holder of the verified address — deliberately NO identity_link
    // and NO ledger_prelink seam. The refusal fires at resolution gate 4,
    // BEFORE the tenant door gate, so no pin_tenant is needed: the asserted
    // 409/identity_review envelope itself proves the refusal was the staff
    // no-auto-link rule and not tenant_legacy_only (which would be 403).
    await seedCohort(api, { kind: "staff", email, role: "SCHOOL_ADMIN" });

    const exchange = await signInWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);

    // The refusal is recorded on-screen as the C14 review ENTRY card — the
    // same enumeration-safe surface every identity_review renders.
    await expect(
      page.getByTestId("auth-review-entry"),
      `[${journey}] the review-entry card must render on the staff refusal`,
    ).toBeVisible({ timeout: 30_000 });

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      status: 409,
      error: "identity_review",
      email,
      expectedUsers: 1, // the staff row only — the refusal must not bootstrap a shadow parent
      expectedTenants: 1,
      subject: claims.sub,
      expectedLinks: 0, // NEVER auto-linked — the invariant this journey exists for
      auditEvent: "CLERK_IDENTITY_COLLISION",
      sessionCookie: false,
    });
    await expectStillSignedOut(page, journey);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J20 · wrong-surface resolution (red-team round 3, gap B): an UNLINKED
  // platform operator — no identity_links row, no ledger row, nothing but a
  // verified email AIVO recognizes — completes Clerk sign-in on the CUSTOMER
  // app. The exchange must answer the typed terminal
  // 403 {error: platform_surface_required, next: <control-plane login>},
  // create ZERO identity links (platform staff never hold a customer Clerk
  // link — round 3 withdrew the adoption lane), mint NO aivo_session and NO
  // access token, and render the "Continue to the AIVO control plane" card —
  // never the generic identity_review and never the pre-fix redirect loop.
  // ───────────────────────────────────────────────────────────────────────────
  test("J20 unlinked platform admin on the customer app → 403 platform_surface_required, zero links, handoff card", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    requireOrSkip(!CLERK_TEST_MODE, "Clerk test mode", "E2E_CLERK_TEST_MODE=1");
    const journey = "J20 wrong-surface handoff";
    const api = page.request;
    const email = clerkTestEmail("j20-platform");

    // Deliberately NO clerkUserId: the operator exists on the AIVO side with
    // a verified email only. No pre-link, no ledger, no hold-and-seed dance.
    await seedCohort(api, { kind: "platform_prelink", email });

    const exchange = await signInWithClerkEmailCode(page, email);
    const claims = await clerkTokenClaims(page);

    // The controlled terminal state: the handoff card, never a customer
    // dashboard, never the review screen, never the redirect loop.
    await expect(
      page.getByTestId("auth-platform-handoff"),
      `[${journey}] the control-plane handoff card must render on the refusal`,
    ).toBeVisible({ timeout: 30_000 });

    // The typed contract names the one supported door.
    expect(
      String((exchange.body as { next?: unknown } | null)?.next ?? ""),
      `[${journey}] the refusal envelope must carry the control-plane door in \`next\``,
    ).toMatch(/^https:\/\//);

    await assertClerkJourney({
      journey,
      page,
      context,
      api,
      exchange,
      status: 403,
      error: "platform_surface_required",
      email,
      expectedUsers: 1, // the operator row only — never a shadow parent
      subject: claims.sub,
      expectedLinks: 0, // the invariant this journey exists for (round 3)
      sessionCookie: false,
    });
    await expectStillSignedOut(page, journey);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // J21 · legacy district-door containment (red-team close-out): the OTHER
  // half of the platform-surface boundary. A platform operator with VALID
  // password credentials submits the customer district form. identity-svc
  // must refuse with 403 platform_surface_required BEFORE any MFA challenge
  // starts (the old "break-glass" allowance minted a customer session and a
  // platform-capable token here), the action must land on the
  // /platform-handoff interstitial via the sealed §17 notice, and no
  // aivo_session may exist. No Clerk involvement at all — which is the
  // point: every legacy door holds the same boundary the Clerk exchange does.
  // ───────────────────────────────────────────────────────────────────────────
  test("J21 district password form never mints a customer session for a platform admin", async ({ page, context }) => {
    requireOrSkip(!FIXTURES, "fixture-route access", "E2E_FIXTURE_AUTH_TOKEN");
    const journey = "J21 district-door platform containment";
    const api = page.request;
    const email = clerkTestEmail("j21-platform-district");
    const password = "E2e-Platform-D00r!42";

    await seedCohort(api, { kind: "platform_prelink", email, password });

    await page.goto("/signin/district");
    await page.locator("#district-email").fill(email);
    await page.locator("#district-password").fill(password);
    await page.locator('button[type="submit"]').first().click();

    // The server action seals the §17 notice and redirects to the handoff —
    // the card renders session-less; an MFA step must never have appeared.
    await expect(
      page.getByTestId("platform-handoff"),
      `[${journey}] the control-plane handoff must render after the refusal`,
    ).toBeVisible({ timeout: 30_000 });
    await expect(page, `[${journey}] the browser must be on /platform-handoff`).toHaveURL(
      /\/platform-handoff/,
    );

    const cookies = await context.cookies();
    expect(
      cookies.some((c) => c.name === "aivo_session" && c.value.length > 0),
      `[${journey}] no aivo_session may exist for a platform identity`,
    ).toBe(false);
  });
});
