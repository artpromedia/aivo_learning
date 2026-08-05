#!/usr/bin/env node
/**
 * assert-eas-submit-config.mjs — fail-closed preflight for `eas submit`.
 *
 * Reads eas.json plus the CURRENT process environment and computes the
 * EFFECTIVE submit configuration for a given profile/platform selection.
 * It fails BEFORE any build minutes are spent when:
 *
 *   - the submit profile (or a required platform section) is missing,
 *   - an iOS section is empty (non-interactive submission needs at least
 *     ascAppId — with EAS-managed ASC API credentials that is the one
 *     identifier the CLI cannot invent),
 *   - any "$VAR" reference is still unresolved after substitution (the
 *     workflow forgot to export it, or the GitHub var/secret is unset),
 *   - any *Path field points to a file that does not exist on this runner
 *     (e.g. the Play service-account key was not materialized).
 *
 * --apply additionally writes the RESOLVED values back into eas.json (the
 * runner's checkout copy — never committed). This is load-bearing, not
 * cosmetic: eas-cli env-substitutes ONLY `serviceAccountKeyPath` (Android)
 * and `ascApiKeyPath`/`ascApiKeyIssuerId`/`ascApiKeyId` (iOS) in submit
 * profiles (@expo/eas-json `*FieldsToEvaluate`). `ascAppId`/`appleTeamId`
 * are consumed VERBATIM, so without --apply an iOS submission would target
 * the literal string "$ASC_APP_ID" at App Store Connect.
 *
 * Usage:
 *   node assert-eas-submit-config.mjs --profile <production|internal>
 *        [--platform ios|android|all] [--eas-json <path>] [--apply]
 *
 * Exit: non-zero on any problem; prints the resolved (non-secret) config.
 * The values involved are identifiers and file paths — never key material.
 */
import fs from "node:fs";

function parseArgs(argv) {
  const out = { profile: null, platform: "all", easJson: "eas.json", apply: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--profile") out.profile = argv[++i];
    else if (argv[i] === "--platform") out.platform = argv[++i];
    else if (argv[i] === "--eas-json") out.easJson = argv[++i];
    else if (argv[i] === "--apply") out.apply = true;
  }
  return out;
}

const problems = [];

/** Substitute "$VAR" / "${VAR}" from env. Returns { value, unresolved[] }. */
function substituteEnv(value, env) {
  const unresolved = [];
  const substituted = String(value).replace(
    /\$(?:\{([A-Z0-9_]+)\}|([A-Z0-9_]+))/g,
    (whole, braced, bare) => {
      const name = braced ?? bare;
      const v = env[name];
      if (v === undefined || v === "") {
        unresolved.push(name);
        return whole;
      }
      return v;
    },
  );
  return { value: substituted, unresolved };
}

function resolveSection(platform, section, env) {
  const resolved = {};
  for (const [key, rawValue] of Object.entries(section)) {
    if (typeof rawValue !== "string") {
      resolved[key] = rawValue;
      continue;
    }
    const { value, unresolved } = substituteEnv(rawValue, env);
    for (const name of unresolved) {
      problems.push(
        `${platform}.${key}: "$${name}" is unresolved — export ${name} in the workflow (GitHub var/secret) before submitting`,
      );
    }
    if (/\$[A-Z0-9_{]/.test(value)) {
      // Redundant belt: no literal $VAR may survive into the CLI invocation.
      if (unresolved.length === 0) {
        problems.push(`${platform}.${key}: value still contains an unsubstituted "$VAR": ${value}`);
      }
    } else if (/Path$/.test(key)) {
      if (!fs.existsSync(value) || !fs.statSync(value).isFile()) {
        problems.push(`${platform}.${key}: file does not exist on this runner: ${value}`);
      }
    }
    resolved[key] = value;
  }
  return resolved;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.profile) {
    console.error("usage: assert-eas-submit-config.mjs --profile <name> [--platform ios|android|all] [--eas-json <path>]");
    process.exit(2);
  }
  if (!["ios", "android", "all"].includes(args.platform)) {
    console.error(`invalid --platform "${args.platform}" (ios|android|all)`);
    process.exit(2);
  }

  let eas;
  try {
    eas = JSON.parse(fs.readFileSync(args.easJson, "utf8"));
  } catch (err) {
    console.error(`cannot read ${args.easJson}: ${err.message}`);
    process.exit(1);
  }

  const submitProfile = eas.submit?.[args.profile];
  if (!submitProfile || typeof submitProfile !== "object") {
    console.error(`eas.json has no submit profile "${args.profile}" — nothing can be submitted non-interactively`);
    process.exit(1);
  }

  const platforms = args.platform === "all" ? ["ios", "android"] : [args.platform];
  const effective = {};
  for (const platform of platforms) {
    const section = submitProfile[platform];
    if (!section || typeof section !== "object") {
      problems.push(`submit.${args.profile}.${platform} is missing — cannot submit ${platform} on this profile`);
      continue;
    }
    if (platform === "ios" && Object.keys(section).length === 0) {
      problems.push(
        `submit.${args.profile}.ios is empty — non-interactive iOS submission requires at least ascAppId (EAS-managed ASC API credentials supply the key, not the target app id)`,
      );
      continue;
    }
    effective[platform] = resolveSection(platform, section, process.env);
  }

  process.stdout.write(`Effective eas submit config (profile=${args.profile}, platform=${args.platform}):\n`);
  process.stdout.write(`${JSON.stringify(effective, null, 2)}\n`);

  if (problems.length > 0) {
    for (const p of problems) console.error(`SUBMIT CONFIG INVALID: ${p}`);
    process.exit(1);
  }
  process.stdout.write("OK: submit config fully resolved (no unresolved $VARs, all *Path files present).\n");

  if (args.apply) {
    // eas-cli evaluates only the *FieldsToEvaluate whitelist; every other
    // "$VAR" (ascAppId, appleTeamId, ...) would reach the store verbatim.
    // Persist the resolved values so the CLI reads literals.
    for (const platform of Object.keys(effective)) {
      eas.submit[args.profile][platform] = effective[platform];
    }
    fs.writeFileSync(args.easJson, `${JSON.stringify(eas, null, 2)}\n`);
    process.stdout.write(
      `APPLIED: resolved submit.${args.profile} values written to ${args.easJson} (runner copy only).\n`,
    );
  }
}

main();
