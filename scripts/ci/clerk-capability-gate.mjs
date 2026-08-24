#!/usr/bin/env node
/**
 * Pre-deploy Clerk method-capability gate (design contract spec/03 + spec/07).
 *
 * Verifies — with ZERO secrets, before any manifest is applied — that the
 * auth methods this environment's committed flags would SURFACE are actually
 * served by its Clerk instance. The instance's environment document
 * (GET https://<frontend-api-host>/v1/environment) is public configuration;
 * the frontend hosts are the committed custom domains, so this gate respects
 * the repo rule that deploy pipelines never hold Clerk credentials (the
 * authenticated key checks live in seed-clerk-vault.yml, which has them).
 *
 * The failure this prevents is spec/07's stranding posture: a deployment
 * with CLERK_SMS_ENABLED=true pointed at an instance with phone
 * identification off — every phone sign-in dies on an error about codes that
 * were never sent. Same rule for the social providers.
 *
 * Usage: node scripts/ci/clerk-capability-gate.mjs --environment staging
 *
 * FAIL-CLOSED IN PRODUCTION (red-team 2026-08: a deploy "succeeded" while
 * certification only ever printed PENDING, and the uncertified instance had
 * no email_code factor): an unresolvable production host is an ERROR — the
 * PRODUCTION_CLERK_FRONTEND_API repo variable MUST name the live Frontend
 * API host until clerk.aivolearning.com is provisioned. Staging keeps the
 * loud-PENDING posture (its custom domain is a known provisioning gap).
 *
 * INSTANCE COHERENCE (production): the certified host must BE the instance
 * the app actually uses. deploy-production.yml passes the seeded publishable
 * key's Frontend API host (from the seed workflow's capability-manifest
 * artifact — the authenticated verifier derives it from the key itself) as
 * AIVO_SEEDED_FRONTEND_API; a missing manifest or a host mismatch blocks the
 * deploy. The pipeline still holds no Clerk credential.
 *
 * Break-glass (a Clerk outage must not permanently wedge deploys):
 *   AIVO_CLERK_GATE=skip node ... (prints a loud warning, exits 0).
 *   In production the skip additionally REQUIRES a time-bound incident
 *   approval: AIVO_CLERK_GATE_SKIP_TICKET (the incident/approval reference)
 *   and an unexpired AIVO_CLERK_GATE_SKIP_EXPIRY (real UTC calendar date) —
 *   same evidence contract as deploy-production.yml's clerk waiver inputs.
 *   The workflows feed these from environment-prefixed repo variables
 *   (PRODUCTION_AIVO_CLERK_GATE_* / STAGING_AIVO_CLERK_GATE), so staging's
 *   warning-only break-glass can never flip production into skip mode.
 * Prints names/status only. Exit 0 = certified; 1 = a named mismatch;
 * 2 = could not complete.
 */
import { readFileSync } from "node:fs";
import { lookup } from "node:dns/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");

export const FRONTEND_HOSTS = {
  staging: "clerk.staging.aivolearning.com",
  production: "clerk.aivolearning.com",
};

/** The per-environment repo VARIABLE that overrides the committed default —
 *  set it when an environment's instance lives on a different Frontend API
 *  host (e.g. a *.clerk.accounts.dev instance before the custom domain is
 *  provisioned in DNS). */
export const HOST_OVERRIDE_VARS = {
  staging: "STAGING_CLERK_FRONTEND_API",
  production: "PRODUCTION_CLERK_FRONTEND_API",
};

/** What an NXDOMAIN gate host means per environment. Staging's custom domain
 *  is a known provisioning gap → loud PENDING (exit 0, certification owned by
 *  seed-clerk-vault.yml). Production FAILS: a promotion must never ride on
 *  certification that did not actually execute (red-team 2026-08 — the
 *  email_code-less production instance shipped behind exactly this PENDING). */
export const UNPROVISIONED_HOST_POLICY = {
  staging: "pending",
  production: "fail",
};

/** True for a REAL UTC calendar date in YYYY-MM-DD form. The regex alone
 *  accepts 9999-99-99 / 2026-08-32, which the lexicographic today>expiry
 *  compare would then never read as lapsed — the round-trip through Date
 *  rejects every non-calendar value (mirrors the workflow waiver's `date -ud`
 *  validation). */
export function isRealUtcDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Break-glass policy for AIVO_CLERK_GATE=skip. Staging: allowed with the loud
 * warning alone. Production: requires a time-bound incident approval —
 * AIVO_CLERK_GATE_SKIP_TICKET plus an unexpired AIVO_CLERK_GATE_SKIP_EXPIRY
 * (real UTC calendar date). Returns named failures (empty = the skip may
 * proceed). The workflows feed these env vars from environment-prefixed repo
 * variables (PRODUCTION_AIVO_CLERK_GATE_* / STAGING_AIVO_CLERK_GATE).
 */
export function skipBreakGlassFailures(environment, env, todayUtc) {
  if (environment !== "production") return [];
  const failures = [];
  const ticket = (env.AIVO_CLERK_GATE_SKIP_TICKET ?? "").trim();
  const expiry = (env.AIVO_CLERK_GATE_SKIP_EXPIRY ?? "").trim();
  if (!ticket) {
    failures.push(
      "AIVO_CLERK_GATE=skip in production requires AIVO_CLERK_GATE_SKIP_TICKET — the " +
        "incident/approval reference recording WHO approved deploying without capability " +
        "certification (repo variable PRODUCTION_AIVO_CLERK_GATE_SKIP_TICKET).",
    );
  }
  if (!isRealUtcDate(expiry)) {
    failures.push(
      "AIVO_CLERK_GATE=skip in production requires AIVO_CLERK_GATE_SKIP_EXPIRY as a real UTC " +
        "calendar date (YYYY-MM-DD) bounding the approval (repo variable " +
        "PRODUCTION_AIVO_CLERK_GATE_SKIP_EXPIRY).",
    );
  } else if (todayUtc > expiry) {
    failures.push(
      `AIVO_CLERK_GATE_SKIP_EXPIRY=${expiry} is in the past (today is ${todayUtc} UTC) — ` +
        "the break-glass approval has lapsed. Obtain a fresh ticket and expiry, or unset " +
        "AIVO_CLERK_GATE and let the gate certify.",
    );
  }
  return failures;
}

/**
 * Production instance-coherence (red-team P1): the host this gate certifies
 * must BE the instance the seeded publishable key names. seededHost comes
 * from the authenticated seed workflow's capability manifest (frontendApi is
 * derived from the publishable key by scripts/ops/clerk_verify_instance.py,
 * which also proves publishable+secret keys are ONE instance before any
 * write) — deploy-production.yml downloads that artifact and passes the host
 * as AIVO_SEEDED_FRONTEND_API, so the deploy pipeline still holds no Clerk
 * credential. Returns named failures (production only; staging is advisory).
 *
 * A MISSING manifest is a loud WARNING, not (yet) a failure: the cluster's
 * Vault is ClusterIP-only today, so seed-clerk-vault.yml cannot succeed from
 * a GitHub runner and no artifact can exist — failing closed on it would
 * wedge every promotion behind infrastructure that does not exist (its one
 * historical run failed on exactly that). hostCoherenceWarnings() names the
 * gap on every run; flip it into hostCoherenceFailures() when Vault gets a
 * runner-reachable endpoint. A PRESENT-but-mismatched manifest is definitive
 * wrongness and always fails.
 */
export function hostCoherenceFailures(environment, gateHost, seededHost) {
  if (environment !== "production") return [];
  const seeded = (seededHost ?? "").trim().toLowerCase();
  if (!seeded) return [];
  if (seeded !== (gateHost ?? "").trim().toLowerCase()) {
    return [
      `instance mismatch: this gate would certify ${gateHost}, but the seeded publishable key's ` +
        `Frontend API is ${seeded} (from the seed workflow's capability manifest). The app would ` +
        "talk to a DIFFERENT Clerk instance than the one certified — fix the " +
        "PRODUCTION_CLERK_FRONTEND_API repo variable, or re-run seed-clerk-vault.yml with the " +
        "intended instance's keys.",
    ];
  }
  return [];
}

/** Named warnings for the coherence check (production only) — see the note
 *  on hostCoherenceFailures for why a missing manifest warns instead of
 *  failing while Vault has no runner-reachable endpoint. */
export function hostCoherenceWarnings(environment, seededHost) {
  if (environment !== "production") return [];
  if ((seededHost ?? "").trim()) return [];
  return [
    "no seeded-instance identity to certify against: the clerk-method-capabilities-production " +
      "artifact (published by seed-clerk-vault.yml after its authenticated key-coherence and " +
      "capability checks pass) was not found — instance coherence is UNPROVEN for this promotion. " +
      "Today's cause: Vault is ClusterIP-only, so the seed workflow cannot reach it from a GitHub " +
      "runner. Give Vault a runner-reachable endpoint, run 'Seed Clerk secrets to Vault' " +
      "(mode=check suffices), then make the missing manifest fail closed here.",
  ];
}

/** Minimal flag scrape from the committed helm values — no YAML dep. */
export function readCommittedFlags(valuesText) {
  const read = (name, fallback) => {
    const m = new RegExp(`^\\s*${name}:\\s*"?([A-Za-z0-9_-]+)"?\\s*(#.*)?$`, "m").exec(valuesText);
    return m ? m[1].toLowerCase() : fallback;
  };
  return {
    authProvider: read("AUTH_PROVIDER", "legacy"),
    smsEnabled: read("CLERK_SMS_ENABLED", "false") === "true",
    socialEnabled: read("CLERK_SOCIAL_ENABLED", "true") !== "false",
  };
}

/** Same verdict semantics as scripts/ops/clerk_verify_instance.py. */
export function methodVerdicts(envDoc) {
  const attrs = envDoc?.user_settings?.attributes ?? {};
  const social = envDoc?.user_settings?.social ?? {};
  // Clerk's live environment documents name the phone verification
  // "phone_code" (verified against the production instance), while older
  // payloads/docs say "sms_code" — accept ANY of the given names.
  const firstFactor = (attr, verificationNames) => {
    if (!attr || typeof attr !== "object") return "unknown";
    const verifications = attr.verifications;
    const hasVerification =
      verifications == null ||
      (Array.isArray(verifications) && verificationNames.some((v) => verifications.includes(v)));
    return attr.enabled && attr.used_for_first_factor && hasVerification ? "ok" : "failed";
  };
  const provider = (name) => {
    const entry = social[`oauth_${name}`];
    if (!entry || typeof entry !== "object") return "failed";
    const authenticatable = entry.authenticatable ?? true;
    return entry.enabled && authenticatable && !entry.not_selectable ? "ok" : "failed";
  };
  return {
    email_code: firstFactor(attrs.email_address, ["email_code"]),
    phone_code: firstFactor(attrs.phone_number, ["phone_code", "sms_code"]),
    password: attrs.password ? (attrs.password.enabled ? "ok" : "failed") : "unknown",
    google: provider("google"),
    apple: provider("apple"),
    microsoft: provider("microsoft"),
  };
}

/**
 * Attributes the passwordless email/phone-code account-creation wizard
 * actually collects. Any OTHER attribute the instance marks `required` parks
 * every enumeration-safe sign-up pivot at missing_requirements FOREVER —
 * the code is accepted, no session is minted, the exchange never fires
 * (staging run 32649371231: `missing: password`). Directory of that dead end:
 * e2e/utils/clerk-journey.ts captureExchange names it on the wire; this gate
 * names it BEFORE any browser test runs.
 */
const PASSWORDLESS_COLLECTED = new Set(["email_address", "phone_number"]);

/** Required-but-never-collected attribute names (empty = creation flow works). */
export function passwordlessCreationBlockers(envDoc) {
  const attrs = envDoc?.user_settings?.attributes ?? {};
  return Object.entries(attrs)
    .filter(
      ([name, attr]) =>
        attr &&
        typeof attr === "object" &&
        attr.required === true &&
        !PASSWORDLESS_COLLECTED.has(name),
    )
    .map(([name]) => name)
    .sort();
}

/** Pure gate decision — returns a list of named failures (empty = pass). */
export function gateFailures(flags, verdicts, creationBlockers = []) {
  if (flags.authProvider === "legacy") return [];
  const failures = [];
  for (const required of ["email_code", "password"]) {
    if (verdicts[required] === "failed") {
      failures.push(`required method ${required} is not configured on the instance`);
    }
  }
  if (creationBlockers.length > 0) {
    failures.push(
      `clerk-instance-config: the instance REQUIRES ${creationBlockers.join(", ")} — field(s) the ` +
        `passwordless email-code account-creation flow never collects, so every new-user sign-up ` +
        `parks at missing_requirements and no session is ever minted. Fix in the Clerk Dashboard ` +
        `→ Configure → Email, phone, username: set ${creationBlockers.join(", ")} to "Not required" ` +
        `(the verification code stays the authentication factor).`,
    );
  }
  if (flags.smsEnabled && verdicts.phone_code !== "ok") {
    failures.push(
      "CLERK_SMS_ENABLED=true but the instance has no usable phone_code factor — " +
        "every phone sign-in would strand (spec/07). Enable phone identification or flip the flag.",
    );
  }
  if (flags.socialEnabled) {
    const broken = ["google", "apple", "microsoft"].filter((p) => verdicts[p] !== "ok");
    if (broken.length === 3) {
      failures.push(
        "CLERK_SOCIAL_ENABLED but no provider connection is certified — all three buttons would fail.",
      );
    }
  }
  return failures;
}

/** "unprovisioned" when the host does not exist in DNS at all — a domain
 *  nobody has created is a provisioning gap (loud PENDING), not an outage
 *  (fail closed). Everything else stays fail-closed. */
async function hostResolves(host) {
  try {
    await lookup(host);
    return true;
  } catch (e) {
    // Only a definitive NXDOMAIN reads as "unprovisioned". Transient resolver
    // trouble (EAI_AGAIN etc.) falls through to the fetch, whose failure
    // stays fail-closed (exit 2) rather than soft-skipping the gate.
    return !(e && e.code === "ENOTFOUND");
  }
}

async function fetchEnvironment(host) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(`https://${host}/v1/environment`, {
        headers: { accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) return await res.json();
      console.error(`attempt ${attempt}: GET https://${host}/v1/environment → ${res.status}`);
    } catch (e) {
      console.error(`attempt ${attempt}: ${e instanceof Error ? e.message : String(e)}`);
    }
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }
  return null;
}

async function main() {
  const envArg = process.argv.indexOf("--environment");
  const environment = envArg >= 0 ? process.argv[envArg + 1] : "";
  const host = FRONTEND_HOSTS[environment];
  if (!host) {
    console.error(`::error title=Unknown environment::--environment must be staging|production`);
    process.exit(2);
  }
  if ((process.env.AIVO_CLERK_GATE ?? "").toLowerCase() === "skip") {
    const todayUtc = new Date().toISOString().slice(0, 10);
    const skipFailures = skipBreakGlassFailures(environment, process.env, todayUtc);
    if (skipFailures.length > 0) {
      for (const failure of skipFailures) {
        console.error(`::error title=Clerk capability gate skip refused::${failure}`);
      }
      process.exit(1);
    }
    const approval =
      environment === "production"
        ? ` Incident approval: ${process.env.AIVO_CLERK_GATE_SKIP_TICKET.trim()} ` +
          `(expires ${process.env.AIVO_CLERK_GATE_SKIP_EXPIRY.trim()} UTC).`
        : "";
    console.log(
      "::warning title=Clerk capability gate SKIPPED::AIVO_CLERK_GATE=skip is break-glass only — " +
        `a method may render against an instance that cannot serve it.${approval}`,
    );
    return;
  }

  const overrideVar = HOST_OVERRIDE_VARS[environment];
  const overriddenHost = (process.env.CLERK_FRONTEND_API ?? "").trim().toLowerCase();
  const gateHost = overriddenHost || host;

  const valuesPath = resolve(REPO, "infra", "helm", "aivo-service", `values-${environment}.yaml`);
  const flags = readCommittedFlags(readFileSync(valuesPath, "utf8"));
  console.log(
    `Committed flags (${environment}): AUTH_PROVIDER=${flags.authProvider} ` +
      `CLERK_SMS_ENABLED=${flags.smsEnabled} CLERK_SOCIAL_ENABLED=${flags.socialEnabled}`,
  );
  if (flags.authProvider === "legacy") {
    console.log("AUTH_PROVIDER=legacy — the Clerk surface is dark; nothing to certify.");
    return;
  }

  // Production instance-coherence: certify the instance the app will actually
  // use (the seeded publishable key's Frontend API), not merely whichever
  // host a repo variable names. Checked before DNS — a mismatch is definitive
  // without any probe.
  const coherenceFailures = hostCoherenceFailures(
    environment,
    gateHost,
    process.env.AIVO_SEEDED_FRONTEND_API,
  );
  if (coherenceFailures.length > 0) {
    for (const failure of coherenceFailures) {
      console.error(`::error title=Clerk instance-coherence gate::${failure}`);
    }
    process.exit(1);
  }
  const coherenceWarnings = hostCoherenceWarnings(
    environment,
    process.env.AIVO_SEEDED_FRONTEND_API,
  );
  for (const warning of coherenceWarnings) {
    console.log(`::warning title=Clerk instance-coherence UNPROVEN::${warning}`);
  }
  if (environment === "production" && coherenceWarnings.length === 0) {
    console.log(`Instance coherence: ${gateHost} matches the seeded publishable key's Frontend API.`);
  }

  if (!(await hostResolves(gateHost))) {
    if (UNPROVISIONED_HOST_POLICY[environment] === "fail") {
      // Production NEVER soft-skips: "deploy succeeded" must mean "the live
      // instance was certified". An unresolvable host here means either the
      // custom domain is still unprovisioned AND the override variable is
      // unset, or the override names a dead host — both block the promotion.
      console.error(
        `::error title=Clerk capability gate cannot certify production::${gateHost} does not ` +
          `resolve in DNS. In production an uncertifiable instance FAILS the deploy (it is not ` +
          `PENDING): set the ${overrideVar} repo variable to the production instance's real ` +
          "Frontend API host (its *.clerk.accounts.dev domain until clerk.aivolearning.com is " +
          "provisioned) so certification actually executes. Break-glass for a genuine Clerk " +
          "outage: AIVO_CLERK_GATE=skip with AIVO_CLERK_GATE_SKIP_TICKET and an unexpired " +
          "AIVO_CLERK_GATE_SKIP_EXPIRY.",
      );
      process.exit(2);
    }
    // Staging: the DOCUMENTED custom domain is not in DNS yet (verified
    // NXDOMAIN at authoring time) — a provisioning gap, not an outage.
    // Wedging every staging deploy behind a domain nobody has created helps
    // no one; the authenticated seed-workflow verifier (which derives the
    // REAL host from the publishable key) remains the authoritative
    // certification there.
    console.log(
      `::warning title=Clerk capability gate PENDING::${gateHost} does not resolve in DNS — the ` +
        `${environment} Clerk custom domain is not provisioned yet. Set the ${overrideVar} repo ` +
        "variable to the instance's real Frontend API host (e.g. its *.clerk.accounts.dev domain) " +
        "to make this gate enforcing. Method certification remains owned by seed-clerk-vault.yml.",
    );
    return;
  }

  const envDoc = await fetchEnvironment(gateHost);
  if (!envDoc) {
    console.error(
      `::error title=Clerk instance unreachable::https://${gateHost}/v1/environment did not answer after 3 attempts. ` +
        "The gate fails closed; for a known Clerk-side outage use AIVO_CLERK_GATE=skip (break-glass).",
    );
    process.exit(2);
  }

  const verdicts = methodVerdicts(envDoc);
  console.log("Method capabilities:");
  for (const [method, verdict] of Object.entries(verdicts)) {
    console.log(`  ${method}: ${verdict}`);
  }
  const creationBlockers = passwordlessCreationBlockers(envDoc);
  if (creationBlockers.length > 0) {
    console.log(`Passwordless-creation blockers: ${creationBlockers.join(", ")}`);
  }
  const failures = gateFailures(flags, verdicts, creationBlockers);
  for (const failure of failures) {
    console.error(`::error title=Clerk capability gate::${failure}`);
  }
  if (failures.length > 0) process.exit(1);
  console.log("OK — every surfaced method is served by the live Clerk instance.");
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => {
    console.error(`::error title=Clerk capability gate crashed::${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  });
}
