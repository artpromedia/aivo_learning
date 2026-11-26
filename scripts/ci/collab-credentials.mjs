#!/usr/bin/env node
/**
 * ONE resolution of the collaboration recipient — the account
 * `collaboration-invitation-acceptance.yaml` signs in as, and the address the
 * controller's `invite.collaboration_existing_account` lease addresses its
 * invitation to.
 *
 * Why this exists (mobile-e2e run #642, seed-preflight job 108690477728):
 * the Android Maestro step resolved the pair through a three-source `||`
 * chain written inline in the workflow, the fixture preflight bound none of
 * those names (so it reported `MAESTRO_COLLAB_EMAIL(android)` missing while
 * the runtime could in fact have resolved it), and the controller derived a
 * THIRD value from the parent address. Three independent chains over the same
 * identity is how a run provisions account A and authenticates account B.
 * Every consumer now calls this module, so there is exactly one answer per
 * platform per run.
 *
 * Rules the chain obeys:
 *   - a source contributes a COMPLETE pair or nothing: an email from one
 *     source is never combined with a password from another,
 *   - a source that sets exactly one half is a configuration error and stops
 *     resolution — falling through would silently authenticate a different
 *     account than the operator configured,
 *   - empty / whitespace-only values are ABSENT (an unset GitHub secret
 *     interpolates as ""; nullish coalescing would treat that as configured),
 *   - with no explicit pair, devices use the dedicated verified caregiver
 *     fixture. Non-device callers retain their shared collaboration identity,
 *   - the recipient must be its own identity: aliasing parent / caregiver /
 *     teacher / therapist / activation would make the collaboration grant
 *     indistinguishable from the account that owns the family.
 *
 * Values are never printed: the CLI reports SOURCE NAMES, and `--mode export`
 * masks before writing RESOLVED_MAESTRO_COLLAB_* to GITHUB_ENV.
 */
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

/** Local part tag of the derived collaboration address. */
export const COLLAB_EMAIL_TAG = "e2e-collab";
export const DEVICE_COLLAB_EMAIL_TAG = "e2e-collab-caregiver";
/** Suffix that turns the parent password into the collaboration one. */
export const COLLAB_PASSWORD_SUFFIX = "Cb7!";

/** Present = non-empty after trimming; "" is what an unset secret interpolates to. */
function present(value) {
  return typeof value === "string" && value.trim() !== "";
}

/** family-svc stores recipientEmail trimmed + lowercased; compare and emit that form. */
export function canonicalEmail(value) {
  return (value ?? "").trim().toLowerCase();
}

function taggedEmail(parentEmail, tag) {
  const base = (parentEmail ?? "").trim();
  if (!base) return "";
  const at = base.indexOf("@");
  const tagged = at < 0 ? `${base}+${tag}` : `${base.slice(0, at)}+${tag}@${base.slice(at + 1)}`;
  return canonicalEmail(tagged);
}

export const deriveCollabEmail = (parentEmail) => taggedEmail(parentEmail, COLLAB_EMAIL_TAG);
/** Distinct from the shared fixture's PARENT created through public registration. */
export const deriveDeviceCollabEmail = (parentEmail) => taggedEmail(parentEmail, DEVICE_COLLAB_EMAIL_TAG);

export function deriveCollabPassword(parentPassword) {
  return present(parentPassword) ? `${parentPassword}${COLLAB_PASSWORD_SUFFIX}` : "";
}

const PLATFORMS = new Set(["android", "ios"]);

/** Explicit pair sources, most specific first. */
function collabSources(platform) {
  const sources = [];
  if (platform) sources.push(`MAESTRO_${platform.toUpperCase()}_COLLAB`);
  sources.push("MAESTRO_COLLAB", "E2E_STAGING_COLLAB");
  return sources;
}

/** Parent sources behind the derived identity — the same order the lanes use. */
function parentSources(platform) {
  const sources = [];
  if (platform) sources.push(`MAESTRO_${platform.toUpperCase()}_PARENT`);
  sources.push("MAESTRO_PARENT", "E2E_STAGING_PARENT");
  return sources;
}

/**
 * First source that sets either half wins; it must set BOTH.
 * @returns {{prefix: string, email: string, password: string} | {prefix: string, error: string} | null}
 */
function pickPair(env, prefixes) {
  for (const prefix of prefixes) {
    const email = env[`${prefix}_EMAIL`];
    const password = env[`${prefix}_PASSWORD`];
    if (!present(email) && !present(password)) continue;
    if (!present(email) || !present(password)) {
      const missing = present(email) ? `${prefix}_PASSWORD` : `${prefix}_EMAIL`;
      return { prefix, error: `${prefix}_* is half-configured: ${missing} is empty` };
    }
    return { prefix, email: canonicalEmail(email), password };
  }
  return null;
}

/** Fixture identities the collaboration recipient must not be. */
function otherIdentityEmails(env, platform) {
  const names = ["PARENT", "CAREGIVER", "TEACHER", "THERAPIST", "ACTIVATION", "FOREIGN"];
  const out = [];
  for (const role of names) {
    for (const prefix of [`MAESTRO_${(platform ?? "").toUpperCase()}_${role}`, `MAESTRO_${role}`, `E2E_STAGING_${role}`]) {
      const value = env[`${prefix}_EMAIL`];
      if (present(value)) out.push({ name: `${prefix}_EMAIL`, email: canonicalEmail(value) });
    }
  }
  return out;
}

/**
 * Resolve the collaboration pair for one platform.
 * @returns {{ok: true, email: string, password: string, source: string}
 *          | {ok: false, error: string, source: string | null}}
 */
export function resolveCollabCredentials(env = process.env, platform = null) {
  if (platform !== null && !PLATFORMS.has(platform)) {
    return { ok: false, source: null, error: `unknown platform "${platform}" (expected android or ios)` };
  }

  let source;
  let email;
  let password;

  const explicit = pickPair(env, collabSources(platform));
  if (explicit?.error) return { ok: false, source: explicit.prefix, error: explicit.error };
  if (explicit) {
    source = `${explicit.prefix}_EMAIL/${explicit.prefix}_PASSWORD`;
    email = explicit.email;
    password = explicit.password;
  } else {
    const parent = pickPair(env, parentSources(platform));
    if (parent?.error) {
      return {
        ok: false,
        source: parent.prefix,
        error: `no collaboration pair is configured and the derived identity cannot be built: ${parent.error}`,
      };
    }
    if (!parent) {
      return {
        ok: false,
        source: null,
        error:
          "no collaboration pair and no parent pair: set MAESTRO_COLLAB_EMAIL + MAESTRO_COLLAB_PASSWORD " +
          "(or the platform-specific / E2E_STAGING_* names), or provision the parent fixture the collaboration identity derives from",
      };
    }
    source = `derived:${parent.prefix}_EMAIL/${parent.prefix}_PASSWORD`;
    email = platform ? deriveDeviceCollabEmail(parent.email) : deriveCollabEmail(parent.email);
    password = deriveCollabPassword(parent.password);
  }

  const alias = otherIdentityEmails(env, platform).find((other) => other.email === email);
  if (alias) {
    return {
      ok: false,
      source,
      error: `the resolved collaboration recipient is the same address as ${alias.name} — the collaboration account must be a distinct identity`,
    };
  }

  return { ok: true, source, email, password };
}

/** The env every consumer of the resolved identity receives (names only here). */
export function collabEnv({ email, password }) {
  return {
    E2E_STAGING_COLLAB_EMAIL: email,
    E2E_STAGING_COLLAB_PASSWORD: password,
    MAESTRO_COLLAB_EMAIL: email,
    MAESTRO_COLLAB_PASSWORD: password,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const platform = arg("platform", "") || null;
  const mode = arg("mode", "check");
  const result = resolveCollabCredentials(process.env, platform);
  if (!result.ok) {
    console.log(
      `::error title=Collaboration fixture unresolved::${platform ?? "shared"}: ${result.error} (no values are logged).`,
    );
    process.exit(1);
  }
  if (mode === "export") {
    // Masked BEFORE the write: the runner redacts these strings from every
    // later log line, including Maestro's own env echo.
    console.log(`::add-mask::${result.email}`);
    console.log(`::add-mask::${result.password}`);
    const githubEnv = process.env.GITHUB_ENV;
    if (!githubEnv) {
      console.log("::error title=GITHUB_ENV missing::--mode export must run inside a GitHub Actions step.");
      process.exit(1);
    }
    appendFileSync(
      githubEnv,
      `RESOLVED_MAESTRO_COLLAB_EMAIL=${result.email}\nRESOLVED_MAESTRO_COLLAB_PASSWORD=${result.password}\n` +
        (platform ? `RESOLVED_MAESTRO_COLLAB_KIND=${result.source.startsWith("derived:") ? "derived" : "configured"}\n` : ""),
    );
  }
  console.log(`Collaboration recipient resolved for ${platform ?? "shared"} from ${result.source} (value not logged).`);
}
