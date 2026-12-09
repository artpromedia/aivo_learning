/**
 * Make sure a stable Clerk fixture identity has a Clerk account before an
 * account-entry-v2 sign-in drives it.
 *
 * Why: the v1 unified start turned an unknown address into a Clerk sign-up,
 * so a journey's first run created its own Clerk user. Account entry v2
 * (AIVO_AUTH_ENTRY_V2, decision D1) never does: sign-in assumes the adult is
 * already in Clerk, because the release imports existing adults first
 * (docs/auth/account-entry-v2-release.md, step 3). For an address Clerk does
 * not know, v2 still shows the code step (enumeration safety) and every code
 * then fails, so a missing fixture account would read as a broken OTP.
 * Creating the account here stands in for that import. It writes no AIVO
 * row and no identity link: the exchange under test still resolves the AIVO
 * account through its own gates (link, ledger, invitation, verified email).
 *
 * SAFETY: only stable fixture addresses are touched, exactly
 * `e2e-clerk-<tag>+clerk_test@<fixture domain>`. J6's per-run bootstrap
 * addresses (`e2e-clerk-boot-*`) are excluded: that journey must create its
 * Clerk user through the product's own family sign-up. `+clerk_test`
 * addresses exist only on a development instance and never receive mail.
 * The one other address is the collaboration invitation's recipient,
 * `<parent>+e2e-collab+clerk_test@<fixture domain>`, which the fixture
 * controller seeds as an existing AIVO account (staging run 1284: without
 * its Clerk account the verified acceptance stopped at Clerk's
 * `form_identifier_not_found`).
 * Without CLERK_SECRET_KEY this is a no-op with a warning, as in
 * clerk-user-prune.ts; the sign-in driver then names Clerk's refusal itself.
 */

const BAPI_BASE = process.env.CLERK_API_URL ?? "https://api.clerk.com";

function fixtureEmailPattern(emailDomain: string): RegExp {
  const domain = emailDomain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^e2e-clerk-(?!boot-)[a-z0-9-]+\\+clerk_test@${domain}$`, "i");
}

/** The collaboration recipient the controller derives from the parent address (deriveEmail, `e2e-collab+clerk_test`). */
function collabRecipientPattern(emailDomain: string): RegExp {
  const domain = emailDomain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^[a-z0-9._-]+\\+e2e-collab\\+clerk_test@${domain}$`, "i");
}

/** Whether ensureClerkFixtureUser may create a Clerk account for this address. */
export function isClerkFixtureAccountAddress(email: string, emailDomain: string): boolean {
  return fixtureEmailPattern(emailDomain).test(email) || collabRecipientPattern(emailDomain).test(email);
}

export type FixtureUserOutcome = "exists" | "created" | "not-a-fixture-address" | "no-secret-key";

export async function ensureClerkFixtureUser(
  email: string,
  emailDomain = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com",
): Promise<FixtureUserOutcome> {
  if (!isClerkFixtureAccountAddress(email, emailDomain)) return "not-a-fixture-address";
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    console.warn(
      "clerk fixture account check skipped: CLERK_SECRET_KEY unset. An account-entry-v2 sign-in " +
        "needs the fixture's Clerk account to exist already.",
    );
    return "no-secret-key";
  }
  const headers = { Authorization: `Bearer ${secretKey}`, "content-type": "application/json" };
  const lookup = new URL("/v1/users", BAPI_BASE);
  lookup.searchParams.append("email_address", email);
  const found = await fetch(lookup, { headers });
  if (!found.ok) {
    throw new Error(`clerk-fixture-account: Clerk user lookup answered HTTP ${found.status}`);
  }
  if (((await found.json()) as unknown[]).length > 0) return "exists";

  const created = await fetch(new URL("/v1/users", BAPI_BASE), {
    method: "POST",
    headers,
    body: JSON.stringify({ email_address: [email], skip_password_requirement: true }),
  });
  if (created.ok) return "created";
  // A concurrent worker may have created it between the lookup and the create.
  const body = (await created.json().catch(() => null)) as { errors?: { code?: string }[] } | null;
  if (body?.errors?.some((e) => e.code === "form_identifier_exists")) return "exists";
  throw new Error(
    `clerk-fixture-account: creating the fixture's Clerk account answered HTTP ${created.status} ` +
      `(${body?.errors?.[0]?.code ?? "error code not read"})`,
  );
}

export type FixtureMfaOutcome = "cleared" | "none" | "no-account" | "not-a-fixture-address" | "no-secret-key";

/**
 * Remove every second factor (authenticator app, SMS code, backup codes)
 * from a stable fixture's Clerk account, so a journey that enrols an
 * authenticator through the product (J10's privileged step-up) starts from
 * an account with none. Without this, the second run would meet an
 * authenticator the run before enrolled, whose setup key it no longer has.
 *
 * SAFETY: the same fixture-address rule as ensureClerkFixtureUser; any other
 * address is left alone. Only the fixture's Clerk factors change: no AIVO
 * row, link or audit is touched, and identity-svc still refuses the staff
 * session until the journey proves a fresh second factor.
 */
export async function clearClerkFixtureMfa(
  email: string,
  emailDomain = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com",
): Promise<FixtureMfaOutcome> {
  if (!fixtureEmailPattern(emailDomain).test(email)) return "not-a-fixture-address";
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) return "no-secret-key";
  const headers = { Authorization: `Bearer ${secretKey}`, "content-type": "application/json" };
  const lookup = new URL("/v1/users", BAPI_BASE);
  lookup.searchParams.append("email_address", email);
  const found = await fetch(lookup, { headers });
  if (!found.ok) {
    throw new Error(`clerk-fixture-mfa: Clerk user lookup answered HTTP ${found.status}`);
  }
  const users = (await found.json()) as Array<{
    id?: string;
    two_factor_enabled?: boolean;
    totp_enabled?: boolean;
    backup_code_enabled?: boolean;
  }>;
  if (users.length === 0) return "no-account";
  let cleared = false;
  for (const user of users) {
    if (!user.id) continue;
    if (!user.two_factor_enabled && !user.totp_enabled && !user.backup_code_enabled) continue;
    const res = await fetch(new URL(`/v1/users/${encodeURIComponent(user.id)}/mfa`, BAPI_BASE), {
      method: "DELETE",
      headers,
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`clerk-fixture-mfa: removing the fixture's second factors answered HTTP ${res.status}`);
    }
    cleared = true;
  }
  return cleared ? "cleared" : "none";
}
