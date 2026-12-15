#!/usr/bin/env node
/**
 * ONE resolution of a fixture family: the accounts a set of lanes signs in
 * as when it does not share the family every lane used to share.
 *
 * Why this exists. Every device lane of a run used to sign in as the same
 * staging accounts, so the lanes had to take turns (mobile-e2e.yml, jobs
 * `ios-turn` and `device-turn`): the iOS shards waited for every Android
 * shard, and the device lanes waited for every shard. A fixture FAMILY is
 * one parent account and everything the fixture controller converges under
 * it, in its own tenant. Lanes on different families share no mutable state
 * and run side by side.
 *
 * The families (FAMILIES below):
 *   ios          the iOS shards (split mode)
 *   android-dev  the Android device lanes (split mode)
 *   ios-dev      the iOS device lanes (split mode)
 *   pr           every lane of a pull-request run
 * On every event but a pull request the Android shards stay on the unnamed
 * family, the one a deployment already has, and so does every lane group
 * the split mode does not move.
 *
 * The pull-request rule. A pull-request run never signs in as an account
 * an exact-release or scheduled run uses: the plan puts every lane group of
 * a pull-request run on `pr`, in either mode. Inside such a run the lanes
 * take turns on `pr` exactly as they take turns on the unnamed family in
 * the shared mode (wait-for-platform-turn.mjs reads `wholeRun`). Two
 * pull-request runs share `pr` with each other and arbitrate through its
 * leases; they never meet a release run's leases, which stay in the
 * unnamed key space.
 *
 * No account has to be created by hand. The controller registers the parent
 * and the teacher, seeds the caregiver and the therapist, and creates the
 * learners; it needs only credentials to do it with. This module supplies
 * them:
 *
 *   parent     for `ios`, MAESTRO_IOS_PARENT_EMAIL + MAESTRO_IOS_PARENT_PASSWORD
 *              when both are set; otherwise, and for every other family,
 *              DERIVED from the shared parent pair (local+<tag>@domain,
 *              password + suffix), so the mode works with the secrets a
 *              deployment already has;
 *   caregiver, teacher, therapist
 *              for `ios`, MAESTRO_IOS_<ROLE>_EMAIL + _PASSWORD when both are
 *              set; otherwise derived from the family's parent with the same
 *              tags and suffixes the controller uses when it derives them
 *              itself (staging-fixture-controller-core.mts; a test holds the
 *              two together).
 *
 * Rules, the same ones collab-credentials.mjs follows:
 *   - a source contributes a COMPLETE pair or nothing; a half-set pair stops
 *     resolution (falling through would sign in as a different account than
 *     the operator configured),
 *   - an empty or whitespace-only value is absent (an unset secret
 *     interpolates as ""),
 *   - every account of a family is its own identity, and none of them is an
 *     account of the shared family or of another family: lanes that share
 *     one account are not on separate families, and they would meet in it,
 *   - values are never printed: the CLI reports SOURCE NAMES, and
 *     `--mode export` masks every value before writing it to GITHUB_ENV.
 *
 * Usage:
 *   node scripts/ci/fixture-family.mjs --family ios --mode check
 *   node scripts/ci/fixture-family.mjs --family ios --mode export
 *   node scripts/ci/fixture-family.mjs --family pr --mode export
 *
 * `--mode export` writes FAMILY_<ROLE>_EMAIL / _PASSWORD for the job's
 * account chains and FIXTURE_FAMILY=<name>, which makes every later
 * controller call of the job keep its leases in the family's own key space
 * (scripts/ops/fixture-lease.mts). The seed job, which converges several
 * families, does not export for them: it calls resolveFamily from
 * seed-fixture-families.mjs and hands each controller its own environment.
 * The one exception is `pr`, the family of the seed job's own converge on a
 * pull request: that job exports it like a lane job, before its first
 * controller call.
 */
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

/**
 * The named families. `tag` and `suffix` make the derived parent;
 * `secrets` is the secret prefix of an explicitly configured family.
 * `wholeRun` marks a family that every lane group of a run is on: its lanes
 * take turns exactly as on the unnamed family, so a turn gate waits for them.
 * A name is also the lease key space and part of the manifest artifact name
 * (scripts/ops/fixture-lease.mts FIXTURE_FAMILY_RE).
 */
export const FAMILIES = {
  ios: { tag: "e2e-ios", suffix: "Io6!", secrets: "MAESTRO_IOS", lanes: "the iOS shards" },
  "android-dev": { tag: "e2e-android-dev", suffix: "Ad4!", secrets: null, lanes: "the Android device lanes" },
  "ios-dev": { tag: "e2e-ios-dev", suffix: "Id7!", secrets: null, lanes: "the iOS device lanes" },
  pr: { tag: "e2e-pr", suffix: "Pr2!", secrets: null, lanes: "every lane of a pull-request run", wholeRun: true },
};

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

/** Addresses the shared family's lanes sign in as (by secret name). */
function sharedAddressNames() {
  const names = [];
  for (const role of ["PARENT", "CAREGIVER", "TEACHER", "THERAPIST", "COLLAB", "ACTIVATION", "FOREIGN"]) {
    for (const prefix of [`MAESTRO_${role}`, `MAESTRO_ANDROID_${role}`, `E2E_STAGING_${role}`]) names.push(`${prefix}_EMAIL`);
  }
  return names;
}

/** The accounts of one family, before any comparison with other families. */
function accountsOf(name, env) {
  const family = FAMILIES[name];
  if (!family) return { ok: false, error: `unknown fixture family "${name}" (expected one of ${Object.keys(FAMILIES).join(", ")})` };
  const label = `the ${name} family`;
  const shared = pickPair(env, ["MAESTRO_PARENT", "E2E_STAGING_PARENT"]);
  if (shared?.error) return { ok: false, error: shared.error };

  const accounts = {};
  const explicitParent = family.secrets ? pickPair(env, [`${family.secrets}_PARENT`]) : null;
  if (explicitParent?.error) return { ok: false, error: explicitParent.error };
  if (explicitParent) {
    accounts.PARENT = { email: explicitParent.email, password: explicitParent.password, source: `${family.secrets}_PARENT_EMAIL/${family.secrets}_PARENT_PASSWORD` };
  } else if (shared) {
    accounts.PARENT = {
      email: deriveEmail(shared.email, family.tag),
      password: `${shared.password}${family.suffix}`,
      source: `derived:${shared.prefix}_EMAIL/${shared.prefix}_PASSWORD`,
    };
  } else {
    return {
      ok: false,
      error:
        `no parent pair for ${label} and no shared parent pair to derive one from: ` +
        (family.secrets ? `set ${family.secrets}_PARENT_EMAIL + ${family.secrets}_PARENT_PASSWORD, or ` : "") +
        "provision MAESTRO_PARENT_EMAIL + MAESTRO_PARENT_PASSWORD",
    };
  }

  for (const { role, tag, suffix } of ROLES) {
    const explicit = family.secrets ? pickPair(env, [`${family.secrets}_${role}`]) : null;
    if (explicit?.error) return { ok: false, error: explicit.error };
    accounts[role] = explicit
      ? { email: explicit.email, password: explicit.password, source: `${family.secrets}_${role}_EMAIL/${family.secrets}_${role}_PASSWORD` }
      : { email: deriveEmail(accounts.PARENT.email, tag), password: `${accounts.PARENT.password}${suffix}`, source: "derived:family parent" };
  }

  for (const [role, account] of Object.entries(accounts)) {
    if (!singleLine(account.email) || !singleLine(account.password)) {
      return { ok: false, error: `${label}'s ${role.toLowerCase()} credential contains a line break` };
    }
  }
  // Every account its own identity, inside the family…
  const roles = Object.keys(accounts);
  for (let i = 0; i < roles.length; i += 1) {
    for (let j = i + 1; j < roles.length; j += 1) {
      if (sameAddress(accounts[roles[i]].email, accounts[roles[j]].email)) {
        return { ok: false, error: `${label}'s ${roles[i].toLowerCase()} and ${roles[j].toLowerCase()} are the same address` };
      }
    }
  }
  // …and none of them an account the shared family signs in as.
  for (const [role, account] of Object.entries(accounts)) {
    const clash = sharedAddressNames().find((secret) => sameAddress(env[secret], account.email));
    if (clash) {
      return {
        ok: false,
        error: `${label}'s ${role.toLowerCase()} is the same address as ${clash}: lanes that share an account are not on separate families`,
      };
    }
  }
  return { ok: true, accounts };
}

/**
 * Resolve one family, and prove it shares no address with any OTHER family.
 * @returns {{ok: true, family: string, accounts: Record<string, {email: string, password: string, source: string}>}
 *          | {ok: false, error: string}}
 */
export function resolveFamily(name, env = process.env) {
  const own = accountsOf(name, env);
  if (!own.ok) return own;
  for (const other of Object.keys(FAMILIES)) {
    if (other === name) continue;
    const theirs = accountsOf(other, env);
    // A family that cannot be resolved here is not in use with this
    // environment; it is checked when its own lanes resolve it.
    if (!theirs.ok) continue;
    for (const [role, account] of Object.entries(own.accounts)) {
      for (const [otherRole, otherAccount] of Object.entries(theirs.accounts)) {
        if (sameAddress(account.email, otherAccount.email)) {
          return {
            ok: false,
            error: `the ${name} family's ${role.toLowerCase()} is the same address as the ${other} family's ${otherRole.toLowerCase()}: lanes that share an account are not on separate families`,
          };
        }
      }
    }
  }
  return { ok: true, family: name, accounts: own.accounts };
}

/** NAME → value lines a lane job of the family reads (names only here). */
export function familyEnv(name, accounts) {
  const out = { FIXTURE_FAMILY: name };
  for (const [role, account] of Object.entries(accounts)) {
    out[`FAMILY_${role}_EMAIL`] = account.email;
    out[`FAMILY_${role}_PASSWORD`] = account.password;
  }
  return out;
}

/** The env a controller or health call receives so that it acts as the family (names the controller reads). */
export function controllerEnv(name, accounts) {
  const { PARENT, CAREGIVER, TEACHER, THERAPIST } = accounts;
  return {
    FIXTURE_FAMILY: name,
    E2E_STAGING_PARENT_EMAIL: PARENT.email,
    E2E_STAGING_PARENT_PASSWORD: PARENT.password,
    MAESTRO_PARENT_EMAIL: PARENT.email,
    MAESTRO_PARENT_PASSWORD: PARENT.password,
    MAESTRO_CAREGIVER_EMAIL: CAREGIVER.email,
    MAESTRO_CAREGIVER_PASSWORD: CAREGIVER.password,
    MAESTRO_TEACHER_EMAIL: TEACHER.email,
    MAESTRO_TEACHER_PASSWORD: TEACHER.password,
    MAESTRO_THERAPIST_EMAIL: THERAPIST.email,
    MAESTRO_THERAPIST_PASSWORD: THERAPIST.password,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const mode = arg("mode", "check");
  const name = arg("family", "");
  const result = resolveFamily(name, process.env);
  if (!result.ok) {
    console.log(`::error title=Fixture family unresolved::${result.error} (no values are logged).`);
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
    const lines = Object.entries(familyEnv(name, result.accounts)).map(([key, value]) => `${key}=${value}`);
    appendFileSync(githubEnv, `${lines.join("\n")}\n`);
  }
  for (const [role, account] of Object.entries(result.accounts)) {
    console.log(`Fixture family ${name}: ${role.toLowerCase()} resolved from ${account.source} (value not logged).`);
  }
}
