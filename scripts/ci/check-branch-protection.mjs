#!/usr/bin/env node
// =============================================================================
// check-branch-protection.mjs — verify the main-branch governance contract
// (AIVO-DR-0021-C · Prompt 5, branch-governance validation).
// -----------------------------------------------------------------------------
// Canonical REQUIRED_CHECKS list for `main`. docs/ops/branch-protection.md is
// the human mirror of this list — change BOTH in the same commit. The contexts
// are the EXACT check-run names GitHub Actions produces for this repo's
// workflows: an un-named job reports under its job id, and a job that `uses:`
// a reusable workflow reports each called job as "<caller-job> / <called-job>".
//
// Input: the LIVE readback of the repository ruleset(s), e.g.
//     gh api repos/{owner}/{repo}/rules/branches/main        (effective rules)
//   or
//     gh api repos/{owner}/{repo}/rulesets/<id>              (one ruleset)
// passed via --file <path> or piped on stdin. This script only READS a
// readback an operator produced — it never talks to GitHub and never claims
// protection was changed.
//
// Exit 1 lists every missing required check / rule (one ::error line each).
//
// Modes:
//   --file <path>       read the JSON from a file (default: stdin)
//   --print-expected    dump the canonical expectation as JSON (consumed by
//                       scripts/ci/e2e-closure.mjs) and exit 0
//   --print-operator-commands
//                       emit the exact gh api commands that (a) read the live
//                       ruleset for verification and (b) apply the required
//                       checks — for the operator, since CI never mutates
//                       repository settings
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * The required status-check contexts for main, with their provenance.
 * Context strings are check-run names — verified against the workflow files:
 *   ci.yml (name: CI)                        jobs: verify (fail-closed fan-in of
 *                                            verify-static/-test/-build and the
 *                                            P07 real-Postgres db-certification
 *                                            (family, IEP, apps/web, learning,
 *                                            integration, assessment and tutor) legs +
 *                                            fan-in),
 *                                            release-gate,
 *                                            cross-platform-status,
 *                                            migration-cycle (uses migrations.yml)
 *   migrations.yml (name: Database Migrations) job: migration-cycle (workflow_call)
 *   mobile.yml (name: Mobile)                job: validate
 *   e2e.yml (name: E2E (API + UI journeys))  job: api-e2e
 *   security.yml (name: Security & Supply-Chain) job: security-gate (fan-in incl. its gitleaks job)
 *   gitleaks.yml (name: gitleaks)            job: scan
 *
 * DEFERRED (not yet required): android-e2e (mobile-e2e.yml) — the device lane
 * has never certified green (first Maestro executions 2026-08-24); requiring a
 * never-green, path-filtered check would freeze main the day the ruleset is
 * applied. Mobile coverage is enforced transitively by cross-platform-status.
 * Promote it into this list the day the lane holds a green streak.
 */
export const REQUIRED_CHECKS = [
  { context: "verify", workflow: ".github/workflows/ci.yml", why: "Main CI fan-in — typecheck/lint/gates (verify-static), vitest (verify-test), build (verify-build), real-Postgres family + IEP + apps/web + learning-svc + integration-svc + assessment-svc + tutor-svc certification with zero required skips (db-certification-family/-iep/-web/-learning/-integration/-assessment/-tutor + db-certification fan-in), real-Postgres model-plane suites (model-program-integration)" },
  { context: "release-gate", workflow: ".github/workflows/ci.yml", why: "zero-tolerance auditor release gate" },
  { context: "cross-platform-status", workflow: ".github/workflows/ci.yml", why: "CI gate job — asserts the Mobile workflow is green for the same SHA" },
  { context: "admin-svc-district-certification", workflow: ".github/workflows/ci.yml", why: "district release certification — admin-svc full suite against real Postgres (route registration, readiness floor, tenant/LKG isolation, metrics hygiene)" },
  { context: "migration-cycle / migration-cycle", workflow: ".github/workflows/migrations.yml", why: "full migration lifecycle gate (called from ci.yml via workflow_call)" },
  { context: "validate", workflow: ".github/workflows/mobile.yml", why: "Mobile static validation (typecheck, contract + persona tests, parity auditors)" },
  { context: "api-e2e", workflow: ".github/workflows/e2e.yml", why: "Web E2E — API + real-browser UI journeys" },
  { context: "security-gate", workflow: ".github/workflows/security.yml", why: "Security & Supply-Chain fail-closed fan-in" },
  { context: "gitleaks", workflow: ".github/workflows/security.yml", why: "secret scan inside Security & Supply-Chain" },
  { context: "scan", workflow: ".github/workflows/gitleaks.yml", why: "standalone gitleaks workflow" },
];

export const REQUIRED_CONTEXTS = REQUIRED_CHECKS.map((c) => c.context);

/**
 * MOBILE RELEASE PROTECTION — where each check the store-remediation brief
 * names is actually enforced for a release SHA. Two of them are TRANSITIVE:
 * they run inside jobs that are already required above, so a PR cannot merge
 * with either red even though neither has its own context string. Stated here
 * so "is the release-scope audit required?" has a machine-readable answer
 * instead of an inference.
 *
 *   release-scope audit    → runs in mobile.yml `validate` (per-PR, no
 *                            prebuild) AND in ci.yml `release-gate` via
 *                            run-all-audits (audit:release-scope); the release
 *                            workflow additionally runs it --prebuild
 *                            --require-native before any build.
 *   store-contract audit   → mobile:store-identity runs in `release-gate`;
 *                            the drift-lock tests run in mobile.yml `validate`.
 *   accessibility          → mobile.yml `validate` (component + a11y suites).
 *   native Android build   → mobile-build.yml `native-build`; runs only on
 *                            non-PR events (a per-PR requirement would hang as
 *                            "expected" forever), so it protects the RELEASE
 *                            SHA through the certification manifest, not the
 *                            merge queue.
 *   native iOS build       → macOS lanes only (mobile-e2e.yml ios-e2e);
 *                            same posture as Android.
 */
export const TRANSITIVE_MOBILE_ENFORCEMENT = [
  { audit: "audit:release-scope", via: ["validate", "release-gate"] },
  { audit: "mobile:store-identity", via: ["validate", "release-gate"] },
];

/**
 * Checks to PROMOTE into REQUIRED_CHECKS the day their lane holds a green
 * streak (see the DEFERRED note above — requiring a never-green, path-filtered
 * check would freeze main). The operator command for each promotion is emitted
 * by --print-operator-commands, so promotion is one paste, not archaeology.
 */
export const PROMOTE_WHEN_GREEN = [
  // The shard jobs' check contexts vary with the matrix ("android-e2e
  // (shard 2)"), so the STABLE per-platform contexts are the certification
  // fan-ins: they aggregate every shard's journal into the manifest and are
  // red whenever any shard is (Prompt 4 WS7).
  { context: "android-e2e-cert", workflow: ".github/workflows/mobile-e2e.yml", why: "Android device E2E certification (aggregates all shards)" },
  { context: "ios-e2e-cert", workflow: ".github/workflows/mobile-e2e.yml", why: "iOS device E2E certification (aggregates all shards)" },
  { context: "mobile-e2e-verdict", workflow: ".github/workflows/mobile-e2e.yml", why: "cross-platform E2E certification fan-in (verifies the manifests for the exact SHA)" },
];

/**
 * RELEASE BRANCHES (release/*): the adaptive persona gate (LJ WS1, finding
 * A-11). Applied from .github/rulesets/release-persona-gate.json by an operator
 * (docs/runbooks/release-persona-staging-gate.md); CI never applies it. The
 * staging receipt passes only when a dispatched staging persona run passed for
 * the same head SHA, so the staging run itself is what release/* requires.
 * verifyBranchProtection() above audits main only.
 */
export const RELEASE_REQUIRED_CHECKS = [
  { context: "adaptive-persona-release-gate", workflow: ".github/workflows/adaptive-persona-release-gate.yml", why: "WS1-WS9 contract suites plus the persona spec typecheck and collection" },
  { context: "adaptive-persona-staging-receipt", workflow: ".github/workflows/adaptive-persona-release-gate.yml", why: "a dispatched staging persona run (adaptive-persona-staging-e2e) passed for this head SHA" },
];

export const EXPECTED = {
  branch: "main",
  requiredChecks: REQUIRED_CHECKS,
  pullRequest: { requiredApprovingReviewCount: 1 },
  blockForcePushes: true,
  blockDeletion: true,
  restrictedBypass: true,
  /** Advisory (org policy permitting): required_signatures on main. */
  signedCommits: "where-policy-permits",
};

/** Normalize any accepted readback shape into a flat array of rule objects. */
export function flattenRules(input) {
  if (Array.isArray(input)) {
    const rules = [];
    for (const item of input) {
      if (item && typeof item === "object" && typeof item.type === "string") {
        rules.push(item); // effective-rules shape (GET /rules/branches/main)
      } else if (item && typeof item === "object" && Array.isArray(item.rules)) {
        rules.push(...item.rules); // array of full ruleset objects
      }
    }
    return rules;
  }
  if (input && typeof input === "object" && Array.isArray(input.rules)) {
    return input.rules; // single ruleset object (GET /rulesets/<id>)
  }
  return [];
}

/**
 * Bypass-actor audit. The effective-rules readback (/rules/branches/main)
 * does not carry bypass actors — they live on the ruleset object(s)
 * (/rulesets/<id>) — so this check runs only when the input contains full
 * ruleset objects. Restricted bypass means: no actor may hold an "always"
 * bypass except the repository-admin role (actor_id 5) or an organization
 * admin; anything wider silently voids every rule above.
 */
export function auditBypassActors(input) {
  const rulesets = [];
  if (input && typeof input === "object" && Array.isArray(input.rules) && "name" in input) {
    rulesets.push(input);
  } else if (Array.isArray(input)) {
    for (const item of input) {
      if (item && typeof item === "object" && Array.isArray(item.rules) && "name" in item) rulesets.push(item);
    }
  }
  const violations = [];
  for (const rs of rulesets) {
    for (const actor of rs.bypass_actors ?? []) {
      const isAdminRole = actor.actor_type === "RepositoryRole" && actor.actor_id === 5;
      const isOrgAdmin = actor.actor_type === "OrganizationAdmin";
      if (actor.bypass_mode === "always" && !isAdminRole && !isOrgAdmin) {
        violations.push({
          code: "unrestricted-bypass",
          message:
            `ruleset "${rs.name}" grants an always-bypass to ${actor.actor_type}:${actor.actor_id ?? "?"} — ` +
            "bypass must be restricted to repository/organization admins",
        });
      }
    }
  }
  return { audited: rulesets.length > 0, violations };
}

/**
 * Verify a ruleset readback against EXPECTED.
 * Returns { ok, missing: [{code, message}], warnings: [{code, message}] }.
 */
export function verifyBranchProtection(input) {
  const rules = flattenRules(input);
  const missing = [];
  const warnings = [];

  if (rules.length === 0) {
    missing.push({
      code: "no-rules",
      message:
        "readback contains no rules — note that `gh api repos/{owner}/{repo}/rulesets` LISTS rulesets " +
        "without their rules; fetch /rulesets/<id> or /rules/branches/main instead",
    });
    return { ok: false, missing, warnings };
  }

  const statusRules = rules.filter((r) => r.type === "required_status_checks");
  const enforcedContexts = new Set(
    statusRules.flatMap((r) => (r.parameters?.required_status_checks ?? []).map((c) => c.context)),
  );
  for (const check of REQUIRED_CHECKS) {
    if (!enforcedContexts.has(check.context)) {
      missing.push({
        code: "missing-required-check",
        message: `required status check not enforced on main: "${check.context}" (${check.workflow} — ${check.why})`,
      });
    }
  }

  const prRule = rules.find((r) => r.type === "pull_request");
  if (!prRule) {
    missing.push({ code: "missing-pr-rule", message: "no pull_request rule — merges to main do not require a reviewed PR" });
  } else {
    const count = prRule.parameters?.required_approving_review_count ?? 0;
    if (count < EXPECTED.pullRequest.requiredApprovingReviewCount) {
      missing.push({
        code: "insufficient-reviews",
        message: `pull_request rule requires ${count} approving review(s); the contract requires at least ${EXPECTED.pullRequest.requiredApprovingReviewCount}`,
      });
    }
  }

  if (!rules.some((r) => r.type === "non_fast_forward")) {
    missing.push({ code: "force-push-allowed", message: "no non_fast_forward rule — force pushes to main are not blocked" });
  }

  if (!rules.some((r) => r.type === "deletion")) {
    missing.push({ code: "deletion-allowed", message: "no deletion rule — the main branch can be deleted" });
  }

  // Signed commits: required "where organization policy permits" — absence
  // is a WARNING (some orgs cannot mandate signing), presence is verified.
  if (!rules.some((r) => r.type === "required_signatures")) {
    warnings.push({
      code: "signatures-not-required",
      message:
        "no required_signatures rule on main — apply .github/rulesets/main-required-signatures.json " +
        "where organization policy permits commit signing",
    });
  }

  // Restricted bypass (audited only when full ruleset objects are provided).
  const bypass = auditBypassActors(input);
  missing.push(...bypass.violations);
  if (!bypass.audited) {
    warnings.push({
      code: "bypass-not-audited",
      message:
        "readback carries no ruleset objects, so bypass actors were not audited — " +
        "fetch `gh api repos/{owner}/{repo}/rulesets/<id>` and re-verify to prove restricted bypass",
    });
  }

  return { ok: missing.length === 0, missing, warnings };
}

function main(argv) {
  const args = argv.slice(2);

  if (args.includes("--print-expected")) {
    process.stdout.write(`${JSON.stringify(EXPECTED, null, 2)}\n`);
    return 0;
  }

  if (args.includes("--print-operator-commands")) {
    // CI never mutates repository settings; the operator does, with exactly
    // these commands. VERIFY reads back the effective rules for this script;
    // APPLY updates the required-status-checks rule of the main ruleset.
    // PROMOTE adds the E2E lanes once green (PROMOTE_WHEN_GREEN).
    const all = REQUIRED_CONTEXTS;
    const promoted = [...all, ...PROMOTE_WHEN_GREEN.map((c) => c.context)];
    const checksJson = (list) =>
      JSON.stringify(list.map((context) => ({ context })));
    process.stdout.write(
      [
        "# 1. VERIFY — read the effective rules for main and run this script over them:",
        "gh api repos/{owner}/{repo}/rules/branches/main > governance-readback.json",
        "node scripts/ci/check-branch-protection.mjs --file governance-readback.json",
        "",
        "# 2. APPLY — set the required status checks on the main ruleset (find <ruleset-id> via `gh api repos/{owner}/{repo}/rulesets`):",
        "gh api -X PUT repos/{owner}/{repo}/rulesets/<ruleset-id> \\",
        "  -F 'rules[][type]=required_status_checks' \\",
        `  -F 'rules[][parameters][required_status_checks]=${checksJson(all)}' \\`,
        "  -F 'rules[][parameters][strict_required_status_checks_policy]=true'",
        "",
        "# 3. PROMOTE (only after the device-E2E lanes hold a green streak — see PROMOTE_WHEN_GREEN):",
        `#    required contexts become: ${promoted.join(", ")}`,
        "",
        "# The mobile release-scope and store-contract audits are enforced TRANSITIVELY:",
        ...TRANSITIVE_MOBILE_ENFORCEMENT.map(
          (t) => `#   ${t.audit} runs inside required check(s): ${t.via.join(", ")}`,
        ),
      ].join("\n") + "\n",
    );
    return 0;
  }

  const fileIdx = args.indexOf("--file");
  let raw;
  try {
    raw =
      fileIdx !== -1
        ? fs.readFileSync(args[fileIdx + 1], "utf8")
        : fs.readFileSync(0, "utf8"); // stdin
  } catch (err) {
    console.error(`::error::cannot read ruleset readback: ${err.message}`);
    return 2;
  }
  if (!raw.trim()) {
    console.error("::error::empty ruleset readback — pipe `gh api repos/{owner}/{repo}/rules/branches/main` in, or pass --file");
    return 2;
  }

  let input;
  try {
    input = JSON.parse(raw);
  } catch (err) {
    console.error(`::error::ruleset readback is not valid JSON: ${err.message}`);
    return 2;
  }

  const { ok, missing, warnings } = verifyBranchProtection(input);
  for (const w of warnings) console.error(`::warning::${w.message}`);
  if (!ok) {
    for (const m of missing) console.error(`::error::${m.message}`);
    console.error(
      `\nFAIL: ${missing.length} branch-governance requirement(s) not enforced on main.\n` +
        `      docs/ops/branch-protection.md carries the exact gh api commands (operator action).`,
    );
    return 1;
  }
  console.log(
    `OK: all ${REQUIRED_CHECKS.length} required status checks, the PR-review requirement, ` +
      `the force-push block and the deletion block are enforced on main` +
      `${warnings.length ? ` (${warnings.length} advisory warning(s) above)` : ""}.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv));
}
