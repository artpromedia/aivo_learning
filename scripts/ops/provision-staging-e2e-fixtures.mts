/**
 * provision-staging-e2e-fixtures.mts — staging journey-evidence fixture accounts.
 * =============================================================================
 * WHY: Deploy — Staging's journey-evidence job runs write-path Playwright
 * journeys against the live staging deployment with E2E_REQUIRE_STAGING_CREDS=1,
 * so the four repo secrets
 *
 *   E2E_STAGING_PARENT_EMAIL / E2E_STAGING_PARENT_PASSWORD
 *   E2E_STAGING_LEARNER_ID   / E2E_STAGING_FOREIGN_LEARNER_ID
 *
 * must name a REAL parent account + learners in the staging platform database.
 * Nothing in the deploy seeds users (demo seeding is hard-disabled in deployed
 * pods), so without out-of-band provisioning every login lands on
 * /signin?error=login_failed and the certification gate stays red.
 *
 * WHAT IT DOES — entirely through the product's own public staging API, no
 * database access, no kubeconfig:
 *
 *   1. POST /api/auth/register        parent account (fresh B2C_FAMILY tenant;
 *                                     identity-svc accounts are usable
 *                                     immediately — login does not gate on the
 *                                     verification email)
 *   2. POST /api/auth/login           proves the EXACT email/password pair the
 *                                     operator will store as secrets actually
 *                                     authenticates (catches trailing-newline /
 *                                     typo'd secret values), and mints the
 *                                     aivo_session cookie
 *   3. POST /api/parent/learners      canonical learner in identity-svc
 *                                     (grade band g35 → "Grade 4": inside the
 *                                     approved v1 bank's ±3 adequacy window, so
 *                                     the baseline journey isn't 503'd by the
 *                                     coverage gate)
 *   4. repeat 1–3 for a SECOND parent (its own tenant) whose learner becomes
 *                                     E2E_STAGING_FOREIGN_LEARNER_ID — a real
 *                                     cross-tenant subject, so the fail-closed
 *                                     journey proves an actual denial, not a 404
 *
 * It is also the fastest DIAGNOSTIC for a red journey-evidence login: run with
 * --verify-only and the exact secret values — the JSON login route surfaces the
 * true identity-svc status code (401 no-such-user/wrong-password, 429 rate
 * limited, 500 DB error, 502 unreachable) that the browser flow collapses into
 * the generic error=login_failed redirect.
 *
 * RUN (zero dependencies — plain Node ≥22.6 with type stripping; `tsx` works
 * too where installed. Re-running with the same emails converges: register
 * 409s are tolerated and the existing account is verified by logging in):
 *
 *   node --experimental-strip-types scripts/ops/provision-staging-e2e-fixtures.mts \
 *     --base https://staging.aivolearning.com \
 *     --parent-email  e2e-parent@example.com  --parent-password  '<strong pw>' \
 *     --foreign-email e2e-foreign@example.com --foreign-password '<strong pw>'
 *
 *   # diagnose existing secrets without creating anything:
 *   ... --verify-only --parent-email <secret value> --parent-password <secret value>
 *
 * AFTERWARD: paste the printed values into the repo's Actions secrets and
 * re-run the journey-evidence job. These are real staging credentials while
 * they exist — rotate/deactivate per security policy when no longer needed.
 * =============================================================================
 */

interface Args {
  base: string;
  parentEmail: string;
  parentPassword: string;
  foreignEmail: string | null;
  foreignPassword: string | null;
  verifyOnly: boolean;
  /** Write `E2E_STAGING_LEARNER_ID=...` lines here (CI/automation seam). */
  idsOut: string | null;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string): string | null => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : null;
  };
  const base = get("--base");
  const parentEmail = get("--parent-email");
  const parentPassword = get("--parent-password");
  if (!base || !parentEmail || !parentPassword) {
    console.error(
      "usage: node --experimental-strip-types scripts/ops/provision-staging-e2e-fixtures.mts --base <url> " +
        "--parent-email <email> --parent-password <pw> " +
        "[--foreign-email <email> --foreign-password <pw>] [--verify-only]",
    );
    process.exit(2);
  }
  return {
    base: base.replace(/\/+$/, ""),
    parentEmail,
    parentPassword,
    foreignEmail: get("--foreign-email"),
    foreignPassword: get("--foreign-password"),
    verifyOnly: argv.includes("--verify-only"),
    idsOut: get("--ids-out"),
  };
}

/**
 * Operation reference for one add-learner save (see learnerOperationKey in
 * staging-fixture-controller.mts; the BFF validates
 * `^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$`). Minted here because this script is
 * self-contained and imports nothing.
 */
function learnerOperationKey(): string {
  return `fixture-learner.${globalThis.crypto.randomUUID()}`;
}

interface Envelope<T> {
  status?: string;
  data?: T;
  error?: { code?: string; message?: string; details?: string[] };
}

async function post<T>(
  url: string,
  body: unknown,
  cookie?: string,
  extraHeaders?: Record<string, string>,
): Promise<{ status: number; json: Envelope<T> | null; setCookies: string[] }> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
    redirect: "manual",
  });
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  const setCookies: string[] =
    typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : ([res.headers.get("set-cookie")].filter(Boolean) as string[]);
  return { status: res.status, json, setCookies };
}

/** "name=value" pairs from Set-Cookie headers, joined for a Cookie header. */
function cookieHeader(setCookies: string[]): string {
  return setCookies
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

async function getJson<T>(url: string, cookie: string): Promise<Envelope<T> | null> {
  try {
    const res = await fetch(url, { headers: { cookie, accept: "application/json" } });
    return (await res.json().catch(() => null)) as Envelope<T> | null;
  } catch {
    return null;
  }
}

/**
 * Canonical (services-visible) learner ids for this guardian, read through the
 * same family-svc feed the platform's own guardianship checks use. The web
 * roster (`/api/parent/learners`) prefers the BFF-local table, which can carry
 * dev/legacy rows that exist ONLY in the web database — assessment-svc answers
 * 404 "Learner not found" for those, which is exactly the journey failure this
 * probe screens out before an id is ever reused or printed. Fail-closed: a
 * probe that cannot answer is an error, not a pass.
 */
async function canonicalLearnerIds(base: string, userId: string, cookie: string): Promise<Set<string>> {
  const res = await fetch(
    `${base}/api/bff/family/api/family/activity-feed/${encodeURIComponent(userId)}`,
    { headers: { cookie, accept: "application/json" } },
  );
  if (!res.ok) {
    throw new Error(
      `canonical roster probe failed (${res.status}) — family-svc must answer before a learner id ` +
        `can be trusted; an unverified id reproduces the journeys' 404 "Learner not found".`,
    );
  }
  const wire = (await res.json().catch(() => null)) as { learners?: Array<{ id?: string }> } | null;
  if (!Array.isArray(wire?.learners)) {
    throw new Error("canonical roster probe returned an unexpected shape (no learners[]) — refusing to guess.");
  }
  return new Set(wire.learners.map((l) => l?.id).filter((id): id is string => Boolean(id)));
}

function explainLoginFailure(status: number, code: string | undefined, message: string | undefined): string {
  const detail = `${status}${code ? ` ${code}` : ""}${message ? ` — ${message}` : ""}`;
  if (status === 401) {
    return (
      `login rejected (${detail}). Either no account exists for this email in the STAGING ` +
      `platform database, or the password does not match (check the secret value for a ` +
      `trailing newline — 'gh secret set' from a file often adds one). This is exactly what ` +
      `the browser flow shows as /signin?error=login_failed.`
    );
  }
  if (status === 429) {
    return `rate limited (${detail}). The BFF caps login attempts per IP+email; wait for the window (default 5 min) and retry.`;
  }
  if (status === 503) {
    return `identity backend unconfigured on the web pod (${detail}) — IDENTITY_SVC_URL is not set; this is a deployment problem, not a credential problem.`;
  }
  return (
    `login failed with ${detail}. 5xx here usually means identity-svc errored (e.g. an ` +
    `unmigrated staging database makes the users query throw) or is unreachable from the web ` +
    `pod — check identity-svc pod logs for the http_request / request_error line.`
  );
}

async function ensureFamily(
  args: Args,
  label: string,
  email: string,
  password: string,
): Promise<{ learnerId: string | null; tenantId: string | null }> {
  const { base, verifyOnly } = args;

  if (!verifyOnly) {
    const reg = await post<{ userId: string; tenantId: string }>(`${base}/api/auth/register`, {
      name: label,
      email,
      password,
      role: "PARENT",
    });
    if (reg.json?.status === "success") {
      console.log(`[${label}] registered parent ${email} (tenant ${reg.json.data?.tenantId})`);
    } else if (reg.status === 409 || reg.json?.error?.code === "EMAIL_TAKEN") {
      console.log(`[${label}] ${email} already registered — verifying the password still matches`);
    } else {
      const reasons = reg.json?.error?.details?.length ? ` (${reg.json.error.details.join("; ")})` : "";
      throw new Error(
        `[${label}] registration failed: ${reg.status} ${reg.json?.error?.code ?? ""} ` +
          `${reg.json?.error?.message ?? ""}${reasons}`,
      );
    }
  }

  const login = await post<{ userId: string; tenantId: string }>(`${base}/api/auth/login`, {
    email,
    password,
  });
  if (login.json?.status === "mfa_required") {
    throw new Error(
      `[${label}] account requires MFA — the journey-evidence login cannot complete a code ` +
        `challenge. Use a fixture parent with MFA disabled.`,
    );
  }
  if (login.json?.status !== "success") {
    throw new Error(
      `[${label}] ${explainLoginFailure(login.status, login.json?.error?.code, login.json?.error?.message)}`,
    );
  }
  const tenantId = login.json.data?.tenantId ?? null;
  const cookie = cookieHeader(login.setCookies);
  if (!cookie.includes("aivo_session=")) {
    throw new Error(`[${label}] login succeeded but no aivo_session cookie was set — cannot continue.`);
  }
  console.log(`[${label}] login VERIFIED for ${email} (session minted, tenant ${tenantId})`);

  if (verifyOnly) return { learnerId: null, tenantId };

  const userId = login.json.data?.userId ?? null;
  if (!userId) {
    throw new Error(`[${label}] login response carried no userId — cannot verify canonical learners.`);
  }

  // Idempotent re-runs: reuse an existing learner rather than growing the
  // roster on every invocation — but ONLY a canonical one. The web roster can
  // surface stale BFF-local rows the services have never heard of (baseline
  // start → 404 "Learner not found"), so every candidate is screened against
  // the family-svc feed first.
  const canonical = await canonicalLearnerIds(base, userId, cookie);
  const roster = await getJson<Array<{ id?: string }>>(`${base}/api/parent/learners`, cookie);
  const candidates = roster?.status === "success" && Array.isArray(roster.data) ? roster.data : [];
  for (const cand of candidates) {
    if (!cand?.id) continue;
    if (canonical.has(cand.id)) {
      console.log(`[${label}] reusing existing canonical learner: ${cand.id}`);
      return { learnerId: cand.id, tenantId };
    }
    console.log(
      `[${label}] skipping roster learner ${cand.id} — web-local only, invisible to the services`,
    );
  }

  // g35 maps to "Grade 4" server-side — inside the approved v1 bank's ±3-grade
  // adequacy window, so the baseline journey isn't refused by the coverage gate.
  const learner = await post<{ id: string; firstName: string }>(
    `${base}/api/parent/learners`,
    { firstName: `${label} Learner`, grade: "g35" },
    cookie,
    // The BFF answers 428 IDEMPOTENCY_KEY_REQUIRED without an operation
    // reference; one per attempt, the same shape the fixture controller sends.
    { "idempotency-key": learnerOperationKey() },
  );
  if (learner.json?.status !== "success" || !learner.json.data?.id) {
    throw new Error(
      `[${label}] learner creation failed: ${learner.status} ` +
        `${learner.json?.error?.code ?? ""} ${learner.json?.error?.message ?? ""}`,
    );
  }
  const created = learner.json.data.id;
  // The create route falls back to a web-local insert when identity-svc is
  // unreachable — an id the services would 404. Certify the id is canonical
  // before printing it as a secret value; fail loudly otherwise.
  const after = await canonicalLearnerIds(base, userId, cookie);
  if (!after.has(created)) {
    throw new Error(
      `[${label}] learner ${created} was created but is NOT visible to family-svc — the web BFF ` +
        `fell back to its local store (identity-svc unset/unreachable from the web pod). The ` +
        `baseline journeys would 404 on this id; fix IDENTITY_SVC_URL on the web deployment and re-run.`,
    );
  }
  console.log(`[${label}] learner created: ${created} (Grade 4, canonical)`);
  return { learnerId: created, tenantId };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(`target: ${args.base}${args.verifyOnly ? " (verify-only — nothing will be created)" : ""}\n`);

  const parent = await ensureFamily(args, "E2E Parent", args.parentEmail, args.parentPassword);

  let foreign: { learnerId: string | null; tenantId: string | null } = { learnerId: null, tenantId: null };
  if (args.foreignEmail && args.foreignPassword) {
    foreign = await ensureFamily(args, "E2E Foreign", args.foreignEmail, args.foreignPassword);
    // Distinct tenants are what make the cross-tenant journey meaningful.
    if (parent.tenantId && parent.tenantId === foreign.tenantId) {
      throw new Error("foreign learner landed in the SAME tenant as the parent — use a different email.");
    }
  } else if (!args.verifyOnly) {
    console.log("\n(no --foreign-email/--foreign-password given — skipping the foreign-tenant learner)");
  }

  if (args.verifyOnly) {
    console.log("\nverify-only: credentials authenticate against staging. If journey-evidence still");
    console.log("fails, the secret VALUES stored in GitHub differ from what you just typed.");
    return;
  }

  console.log("\n──── paste into the repo's Actions secrets ────");
  console.log(`E2E_STAGING_PARENT_EMAIL      = ${args.parentEmail}`);
  console.log("E2E_STAGING_PARENT_PASSWORD   = (the password you provided — not echoed)");
  if (parent.learnerId) console.log(`E2E_STAGING_LEARNER_ID        = ${parent.learnerId}`);
  if (foreign.learnerId) console.log(`E2E_STAGING_FOREIGN_LEARNER_ID = ${foreign.learnerId}`);
  if (args.idsOut) {
    const lines = [
      parent.learnerId ? `E2E_STAGING_LEARNER_ID=${parent.learnerId}` : null,
      foreign.learnerId ? `E2E_STAGING_FOREIGN_LEARNER_ID=${foreign.learnerId}` : null,
    ].filter(Boolean);
    const { writeFileSync } = await import("node:fs");
    writeFileSync(args.idsOut, lines.join("\n") + "\n");
  }
  console.log("\nRemaining staging prerequisites the journeys check next (see the runbook):");
  console.log("  - a frozen, review-APPROVED assessment bank imported into the staging platform DB");
  console.log("    (pnpm assessment:bank:import against STAGING_DATABASE_URL — v1 is the approved bank)");
  console.log("  - assessment-svc reachable from the web pod (ASSESSMENT_SVC_URL) with JWT key parity");
  console.log("  - do NOT finalize this learner's baseline by hand — the resume journey needs an");
  console.log("    open run to prove server-side persistence");
}

main().catch((err: unknown) => {
  console.error(String(err instanceof Error ? err.message : err));
  process.exit(1);
});
