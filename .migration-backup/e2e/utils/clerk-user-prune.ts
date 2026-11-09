/**
 * Backstage sweep of J6's deliberate accretion (Deploy — Staging run #724):
 * the bootstrap journey creates one fresh `e2e-clerk-boot-*+clerk_test` user
 * per certification run BY DESIGN, and a Clerk development instance caps at
 * 100 users. Run #724 hit that wall — sign-up attempt_verification answered
 * 403 user_quota_exceeded ("please use a Production instance"), no session
 * was ever minted, and the journey surfaced as an opaque exchange timeout.
 *
 * The fix is a sweep, not a posture change: before J6 mints its fresh
 * identity, delete PREVIOUS runs' bootstrap users via the Backend API using
 * the same CLERK_SECRET_KEY that arms the testing token. The current run's
 * evidence row survives until the next certification run, the steady-state
 * population stays at ~1 boot user, and the deliberate-accretion contract
 * ("one bootstrap family per run, the same row a real signup writes") holds.
 *
 * SAFETY: deletion is allowlisted to addresses matching the J6 fixture shape
 * exactly — `e2e-clerk-boot-<runid>+clerk_test@<fixture domain>` — so no
 * stable fixture identity (j02, invite-*, …) and no real user can ever
 * match. Fail-soft like clerk-testing-token.ts: without CLERK_SECRET_KEY the
 * sweep no-ops with a warning and J6 proceeds (and, at the cap, fails on the
 * quota it would have failed on anyway).
 */

const BAPI_BASE = process.env.CLERK_API_URL ?? "https://api.clerk.com";

type ClerkBapiUser = {
  id: string;
  email_addresses?: { email_address?: string }[];
};

function bootstrapEmailPattern(emailDomain: string): RegExp {
  const domain = emailDomain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^e2e-clerk-boot-[a-z0-9]+\\+clerk_test@${domain}$`, "i");
}

/**
 * Delete previous runs' J6 bootstrap users from the Clerk dev instance.
 * Returns the number of users deleted; -1 when the sweep could not run.
 */
export async function pruneBootstrapClerkUsers(emailDomain: string): Promise<number> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    console.warn(
      "clerk bootstrap sweep skipped — CLERK_SECRET_KEY unset. The J6 accretion " +
        "keeps growing toward the dev instance's 100-user cap (user_quota_exceeded).",
    );
    return -1;
  }
  const headers = { Authorization: `Bearer ${secretKey}` };
  const pattern = bootstrapEmailPattern(emailDomain);
  let deleted = 0;
  try {
    // One page of 100 covers the whole instance: the cap that motivates this
    // sweep is itself 100 users.
    const url = new URL("/v1/users", BAPI_BASE);
    url.searchParams.set("query", "e2e-clerk-boot-");
    url.searchParams.set("limit", "100");
    const listRes = await fetch(url, { headers });
    if (!listRes.ok) {
      console.warn(`clerk bootstrap sweep: user listing failed (${listRes.status}) — proceeding unswept`);
      return -1;
    }
    const users = (await listRes.json()) as ClerkBapiUser[];
    const stale = users.filter((u) =>
      u.email_addresses?.some((e) => e.email_address && pattern.test(e.email_address)),
    );
    for (const user of stale) {
      const delRes = await fetch(new URL(`/v1/users/${user.id}`, BAPI_BASE), {
        method: "DELETE",
        headers,
      });
      if (delRes.ok) deleted += 1;
      else console.warn(`clerk bootstrap sweep: DELETE ${user.id} failed (${delRes.status})`);
    }
    console.log(
      `clerk bootstrap sweep: deleted ${deleted}/${stale.length} stale e2e-clerk-boot-* user(s)`,
    );
    return deleted;
  } catch (err) {
    console.warn(`clerk bootstrap sweep failed — proceeding unswept: ${String(err)}`);
    return -1;
  }
}
