/**
 * Clerk instance-policy preflight for the passwordless OTP journeys
 * (red-team §C).
 *
 * A recent staging run proved the dead end this guards: the instance was
 * configured to REQUIRE a password, so the enumeration-safe email-code
 * sign-up pivot verified the address, parked at
 * missing_requirements(["password"]), never minted a session, and the
 * exchange never fired — the journey burned its whole budget on a
 * misconfiguration no test can fix. captureExchange names that state when it
 * appears ON THE WIRE (utils/clerk-journey.ts); this preflight names it
 * BEFORE a browser is driven, from the instance's public environment
 * document — the same source scripts/ci/clerk-capability-gate.mjs reads in
 * the deploy pipeline (which enforces the same rule pre-deploy).
 *
 * Fail-soft on resolution: when no Frontend-API host can be derived (no
 * CLERK_FAPI, no publishable key in env, no deployed page to discover one
 * from) the preflight is a no-op — the wire-level detector still owns the
 * verdict. A REACHED instance that requires uncollected fields fails every
 * OTP journey immediately with the typed clerk-instance-config error.
 */

/** Attributes the passwordless email/phone-code creation wizard collects.
 *  Mirror of PASSWORDLESS_COLLECTED in scripts/ci/clerk-capability-gate.mjs. */
const PASSWORDLESS_COLLECTED = new Set(["email_address", "phone_number"]);

interface EnvironmentDoc {
  user_settings?: {
    attributes?: Record<string, { required?: boolean } | undefined>;
  };
}

/** Required-but-never-collected attribute names (empty = creation flow works). */
export function passwordlessCreationBlockers(envDoc: EnvironmentDoc | null): string[] {
  const attrs = envDoc?.user_settings?.attributes ?? {};
  return Object.entries(attrs)
    .filter(
      ([name, attr]) =>
        attr && typeof attr === "object" && attr.required === true && !PASSWORDLESS_COLLECTED.has(name),
    )
    .map(([name]) => name)
    .sort();
}

/** The Frontend-API host encoded in a publishable key (pk_test_/pk_live_ +
 *  base64("host$")). Publishable keys are public by design. */
export function fapiHostFromPublishableKey(pk: string | undefined): string | null {
  if (!pk) return null;
  const m = /^pk_(?:test|live)_([A-Za-z0-9+/=]+)$/.exec(pk.trim());
  if (!m) return null;
  try {
    const decoded = Buffer.from(m[1], "base64").toString("utf8");
    const host = decoded.replace(/\$$/, "").trim();
    return /^[a-z0-9.-]+$/i.test(host) && host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

async function resolveFapiHost(): Promise<string | null> {
  // 1) clerkSetup (clerk-testing-token.ts) stores the armed host here.
  const armed = (process.env.CLERK_FAPI ?? "").trim();
  if (armed) return armed.replace(/^https?:\/\//, "");
  // 2) Publishable key from env.
  const fromEnv = fapiHostFromPublishableKey(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? process.env.E2E_CLERK_PUBLISHABLE_KEY,
  );
  if (fromEnv) return fromEnv;
  // 3) The deployed page is the honest source (clerk-testing-token.ts
  // discovery precedent): the key baked into the bundle names the REAL host.
  const base = process.env.E2E_BASE_URL;
  if (!base) return null;
  try {
    const res = await fetch(new URL("/signin", base), { redirect: "follow" });
    const html = await res.text();
    return fapiHostFromPublishableKey(/pk_(?:test|live)_[A-Za-z0-9]+/.exec(html)?.[0]);
  } catch {
    return null;
  }
}

let verdict: Promise<void> | null = null;

/**
 * Throw the typed clerk-instance-config error when the instance's policy can
 * never complete a passwordless email-code account creation. Memoized per
 * worker process; resolution failures are a silent no-op (fail-soft).
 */
export function assertPasswordlessInstancePolicy(): Promise<void> {
  verdict ??= (async () => {
    const host = await resolveFapiHost();
    if (!host) return;
    let doc: EnvironmentDoc | null = null;
    try {
      const res = await fetch(`https://${host}/v1/environment`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) return;
      doc = (await res.json()) as EnvironmentDoc;
    } catch {
      return; // unreachable instance: the journeys themselves will say so
    }
    const blockers = passwordlessCreationBlockers(doc);
    if (blockers.length > 0) {
      throw new Error(
        `clerk-instance-config: the ${host} instance REQUIRES ${blockers.join(", ")} — field(s) ` +
          `the passwordless email-code account-creation flow never collects, so every new-user ` +
          `sign-up parks at missing_requirements and no session is ever minted. No OTP journey ` +
          `can pass until the instance is fixed: Clerk Dashboard → Configure → Email, phone, ` +
          `username → set ${blockers.join(", ")} to "Not required" (the verification code stays ` +
          `the authentication factor). scripts/ci/clerk-capability-gate.mjs enforces the same ` +
          `rule before deploys.`,
      );
    }
  })();
  return verdict;
}
