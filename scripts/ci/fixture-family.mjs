#!/usr/bin/env node
/**
 * ONE resolution of the iOS fixture family: the accounts the iOS lanes sign
 * in as when the two platforms run on separate families.
 *
 * Why this exists. Android and iOS used to sign in as the same staging
 * accounts, so the iOS shards had to wait for every Android shard
 * (mobile-e2e.yml, `ios-turn`): 71 minutes of a green full run. A fixture
 * FAMILY is one parent account and everything the fixture controller
 * converges under it, in its own tenant. With a family of its own the iOS
 * phase shares no mutable state with Android and starts as soon as its build
 * is ready.
 *
 * No account has to be created by hand. The controller registers the parent
 * and the teacher, seeds the caregiver and the therapist, and creates the
 * learners; it needs only credentials to do it with. This module supplies
 * them:
 *
 *   parent     MAESTRO_IOS_PARENT_EMAIL + MAESTRO_IOS_PARENT_PASSWORD when
 *              both are set, else DERIVED from the shared parent pair
 *              (local+e2e-ios@domain, password + "Io6!"), so the mode works
 *              with the secrets a deployment already has;
 *   caregiver, teacher, therapist
 *              MAESTRO_IOS_<ROLE>_EMAIL + _PASSWORD when both are set, else
 *              derived from the family's parent with the same tags and
 *              suffixes the controller uses when it derives them itself
 *              (staging-fixture-controller-core.mts; a test holds the two
 *              together).
 *
 * Rules, the same ones collab-credentials.mjs follows:
 *   - a source contributes a COMPLETE pair or nothing; a half-set pair stops
 *     resolution (falling through would sign in as a different account than
 *     the operator configured),
 *   - an empty or whitespace-only value is absent (an unset secret
 *     interpolates as ""),
 *   - every account of the family is its own identity, and none of them is
 *     an account of the shared family: a family that shares one account is
 *     not a separate family, and the phases would meet in it,
 *   - values are never printed: the CLI reports SOURCE NAMES, and
 *     `--mode export` masks every value before writing it to GITHUB_ENV.
 *
 * Usage:
 *   node scripts/ci/fixture-family.mjs --mode check
 *   node scripts/ci/fixture-family.mjs --mode export [--job-wide]
 *
 * `--mode export` writes IOS_FAMILY=ios and IOS_FAMILY_<ROLE>_EMAIL /
 * _PASSWORD. `--job-wide` also writes FIXTURE_FAMILY=ios, which makes every
 * later controller call of the job keep its leases in the family's own key
 * space (scripts/ops/fixture-lease.mts). The seed job, which converges both
 * families, sets FIXTURE_FAMILY on the iOS steps only and does not pass it.
 */
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

/** The family's name: the lease key space and the manifest artifact carry it. */
export const IOS_FAMILY = "ios";

/** Local-part tag and password suffix of the derived iOS parent. */
export const PARENT_EMAIL_TAG = "e2e-ios";
export const PARENT_PASSWORD_SUFFIX = "Io6!";

/**
 * Role accounts the controller derives from the parent when none is given.
 * Tag and suffix MUST equal the controller's own (tested against its source).
 */
export const ROLES = [
  { role: "CAREGIVER", tag: "e2e-caregiver", suffix: "Cg5!" },
  { role: "TEACHER", tag: "e2e-teacher", suffix: "Tc3!" },
  { role: "THERAPIST", tag: "e2e-therapist", suffix: "Th5!" },
];

function present(value) {
  return typeof value === "string" && value.trim() !== "";
}

const sameAddress = (a, b) => present(a) && present(b) && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The controller's deriveEmail: tag the local part, keep the domain and the case. */
export function deriveEmail(base, tag) {
  const at = base.indexOf("@");
  if (at < 0) return `${base}+${tag}`;
  return `${base.slice(0, at)}+${tag}@${base.slice(at + 1)}`;
}

/** First prefix that sets either half; it must set both. */
function pickPair(env, prefixes) {
  for (const prefix of prefixes) {
    const email = env[`${prefix}_EMAIL`];
    const password = env[`${prefix}_PASSWORD`];
    if (!present(email) && !present(password)) continue;
    if (!present(email) || !present(password)) {
      const missing = present(email) ? `${prefix}_PASSWORD` : `${prefix}_EMAIL`;
      return { prefix, error: `${prefix}_* is half-configured: ${missing} is empty` };
    }
    return { prefix, email: email.trim(), password };
  }
  return null;
}

/** A value that can be written as one NAME=value line of GITHUB_ENV. */
function singleLine(value) {
  return !/[\r\n]/.test(value);
}

/**
 * Resolve the iOS family.
 * @returns {{ok: true, accounts: Record<string, {email: string, password: string, source: string}>}
 *          | {ok: false, error: string}}
 */
export function resolveIosFamily(env = process.env) {
  const shared = pickPair(env, ["MAESTRO_PARENT", "E2E_STAGING_PARENT"]);
  if (shared?.error) return { ok: false, error: shared.error };

  const accounts = {};
  const explicitParent = pickPair(env, ["MAESTRO_IOS_PARENT"]);
  if (explicitParent?.error) return { ok: false, error: explicitParent.error };
  if (explicitParent) {
    accounts.PARENT = { email: explicitParent.email, password: explicitParent.password, source: "MAESTRO_IOS_PARENT_EMAIL/MAESTRO_IOS_PARENT_PASSWORD" };
  } else if (shared) {
    accounts.PARENT = {
      email: deriveEmail(shared.email, PARENT_EMAIL_TAG),
      password: `${shared.password}${PARENT_PASSWORD_SUFFIX}`,
      source: `derived:${shared.prefix}_EMAIL/${shared.prefix}_PASSWORD`,
    };
  } else {
    return {
      ok: false,
      error:
        "no iOS parent pair and no shared parent pair to derive one from: set MAESTRO_IOS_PARENT_EMAIL + MAESTRO_IOS_PARENT_PASSWORD, " +
        "or provision MAESTRO_PARENT_EMAIL + MAESTRO_PARENT_PASSWORD",
    };
  }

  for (const { role, tag, suffix } of ROLES) {
    const explicit = pickPair(env, [`MAESTRO_IOS_${role}`]);
    if (explicit?.error) return { ok: false, error: explicit.error };
    accounts[role] = explicit
      ? { email: explicit.email, password: explicit.password, source: `MAESTRO_IOS_${role}_EMAIL/MAESTRO_IOS_${role}_PASSWORD` }
      : { email: deriveEmail(accounts.PARENT.email, tag), password: `${accounts.PARENT.password}${suffix}`, source: "derived:family parent" };
  }

  for (const [role, account] of Object.entries(accounts)) {
    if (!singleLine(account.email) || !singleLine(account.password)) {
      return { ok: false, error: `the iOS family's ${role.toLowerCase()} credential contains a line break` };
    }
  }

  // Every account its own identity, inside the family…
  const roles = Object.keys(accounts);
  for (let i = 0; i < roles.length; i += 1) {
    for (let j = i + 1; j < roles.length; j += 1) {
      if (sameAddress(accounts[roles[i]].email, accounts[roles[j]].email)) {
        return { ok: false, error: `the iOS family's ${roles[i].toLowerCase()} and ${roles[j].toLowerCase()} are the same address` };
      }
    }
  }
  // …and none of them an account the shared family signs in as.
  const sharedNames = [];
  for (const role of ["PARENT", "CAREGIVER", "TEACHER", "THERAPIST", "COLLAB", "ACTIVATION", "FOREIGN"]) {
    for (const prefix of [`MAESTRO_${role}`, `MAESTRO_ANDROID_${role}`, `E2E_STAGING_${role}`]) sharedNames.push(`${prefix}_EMAIL`);
  }
  for (const [role, account] of Object.entries(accounts)) {
    const clash = sharedNames.find((name) => sameAddress(env[name], account.email));
    if (clash) {
      return {
        ok: false,
        error: `the iOS family's ${role.toLowerCase()} is the same address as ${clash}: a family that shares an account with the other platform is not a separate family`,
      };
    }
  }
  return { ok: true, accounts };
}

/** NAME → value lines the iOS lanes read (names only here). */
export function familyEnv(accounts, { jobWide = false } = {}) {
  const out = { IOS_FAMILY: IOS_FAMILY };
  if (jobWide) out.FIXTURE_FAMILY = IOS_FAMILY;
  for (const [role, account] of Object.entries(accounts)) {
    out[`IOS_FAMILY_${role}_EMAIL`] = account.email;
    out[`IOS_FAMILY_${role}_PASSWORD`] = account.password;
  }
  return out;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const mode = arg("mode", "check");
  const jobWide = process.argv.includes("--job-wide");
  const result = resolveIosFamily(process.env);
  if (!result.ok) {
    console.log(`::error title=iOS fixture family unresolved::${result.error} (no values are logged).`);
    process.exit(1);
  }
  if (mode === "export") {
    const githubEnv = process.env.GITHUB_ENV;
    if (!githubEnv) {
      console.log("::error title=GITHUB_ENV missing::--mode export must run inside a GitHub Actions step.");
      process.exit(1);
    }
    // Masked BEFORE the write: a derived address is not the secret it was
    // derived from, so the runner would not redact it by itself.
    for (const account of Object.values(result.accounts)) {
      console.log(`::add-mask::${account.email}`);
      console.log(`::add-mask::${account.password}`);
    }
    const lines = Object.entries(familyEnv(result.accounts, { jobWide })).map(([name, value]) => `${name}=${value}`);
    appendFileSync(githubEnv, `${lines.join("\n")}\n`);
  }
  for (const [role, account] of Object.entries(result.accounts)) {
    console.log(`iOS fixture family ${role.toLowerCase()} resolved from ${account.source} (value not logged).`);
  }
}
