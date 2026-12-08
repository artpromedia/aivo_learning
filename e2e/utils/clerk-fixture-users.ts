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
 * Without CLERK_SECRET_KEY this is a no-op with a warning, as in
 * clerk-user-prune.ts; the sign-in driver then names Clerk's refusal itself.
 */

const BAPI_BASE = process.env.CLERK_API_URL ?? "https://api.clerk.com";

function fixtureEmailPattern(emailDomain: string): RegExp {
  const domain = emailDomain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^e2e-clerk-(?!boot-)[a-z0-9-]+\\+clerk_test@${domain}$`, "i");
}

export type FixtureUserOutcome = "exists" | "created" | "not-a-fixture-address" | "no-secret-key";

export async function ensureClerkFixtureUser(
  email: string,
  emailDomain = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com",
): Promise<FixtureUserOutcome> {
  if (!fixtureEmailPattern(emailDomain).test(email)) return "not-a-fixture-address";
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
