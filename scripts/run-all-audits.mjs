#!/usr/bin/env node
// scripts/run-all-audits.mjs
//
// Release gate CLI: runs every audit gate through the zero-tolerance engine
// in scripts/release-gate/core.mjs, writes .sweep/release-gate-report.json,
// prints a markdown summary, and exits 1 unless EVERY gate:
//   - has a package.json script entry (missing_script),
//   - launches and exits 0 (run_error / nonzero_exit),
//   - writes fresh, schema-valid findings evidence during this run
//     (missing_findings / stale_findings / parse_error / schema_invalid), and
//   - reports zero P0, P1, P2 AND P3 findings (blocking_findings).
//
// There is no allowlist, baseline or waiver mechanism at this layer, and no
// severity is advisory. The engine's behavior is pinned by TWO meta-suites:
//   - scripts/release-gate/__tests__/release-gate.test.mjs (engine semantics)
//   - scripts/__tests__/run-all-audits.test.mjs (aggregator CLI + report shape)
//
// Testability flags (used by the aggregator meta-tests; production runs use
// none of them):
//   --repo <dir>        repo root (default: parent of this script's dir)
//   --gates <file>      JSON file with [{ "key", "findings" }, ...] replacing
//                       the built-in GATES list
//   --runner <template> command template; every "{key}" is replaced with the
//                       gate key. Default: "pnpm {key}".

import { existsSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  runGates,
  writeReport,
  renderMarkdownSummary,
  validateFindingsDocument,
} from "./release-gate/core.mjs";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_REPO_ROOT = dirname(dirname(__filename));

// Every configured gate must produce fresh evidence at its findings path on
// every run. Gates without evidence do not exist as far as release
// certification is concerned.
export const GATES = [
  { key: "check:no-coming-soon",   findings: ".sweep/findings-check-no-coming-soon.json" },
  // Finding C guard — scratch files, editor backups, conflict remnants, and
  // truncated source artifacts must never live under production source roots.
  { key: "source:hygiene",         findings: ".sweep/findings-check-source-hygiene.json" },
  { key: "prod:no-demo",           findings: ".sweep/findings-check-prod-no-demo.json" },
  { key: "prod:gaps",              findings: ".sweep/findings-prod-gaps.json" },
  { key: "prod:surface-contract",  findings: ".sweep/findings-prod-surface-contract.json" },
  // WS1 — persona×route×control×API×store×audit inventory must exist, classify
  // every surface, and stay in sync with the route tree (drift fails P1).
  { key: "journeys:inventory",     findings: ".sweep/findings-journey-inventory.json" },
  { key: "persistence:stubs",      findings: ".sweep/findings-persistence-stubs.json" },
  { key: "curriculum:state-claims", findings: ".sweep/findings-check-curriculum-state-claims.json" },
  { key: "route:audit",            findings: ".sweep/findings-check-route-audit.json" },
  // Prompt-6 release certification: every destination the two admin apps
  // can offer (nav registries, palette actions, entity href builders,
  // create intents, redirects) resolves to a real route or an approved
  // external host — including the platform-admin registries and the
  // admin-dashboard builders that the rendered-link audit cannot see.
  { key: "destinations:audit",     findings: ".sweep/findings-destination-audit.json" },
  { key: "admin:separation",       findings: ".sweep/findings-admin-separation.json" },
  // ADR 0015 / PE-01: every admin web route must carry a declared platform
  // scope (rationale + owners + review date) — parity is never claimed by
  // silently omitting the admin roles.
  { key: "admin:platform-scope",   findings: ".sweep/findings-check-admin-platform-scope.json" },
  { key: "rbac:audit",             findings: ".sweep/findings-rbac-audit.json" },
  { key: "audit-trail:audit",      findings: ".sweep/findings-audit-trail.json" },
  { key: "forms:audit",            findings: ".sweep/findings-check-forms-audit.json" },
  { key: "clicks:audit",           findings: ".sweep/findings-check-clicks-audit.json" },
  { key: "backend:parity",         findings: ".sweep/findings-backend-parity.json" },
  { key: "ux:parity",              findings: ".sweep/findings-ux-parity.json" },
  { key: "onboarding:audit",       findings: ".sweep/findings-check-onboarding-audit.json" },
  { key: "lessonrun:audit",        findings: ".sweep/findings-check-lessonrun-audit.json" },
  { key: "billing:audit",          findings: ".sweep/findings-billing-audit.json" },
  { key: "rostering:audit",        findings: ".sweep/findings-rostering-audit.json" },
  { key: "comms:audit",            findings: ".sweep/findings-comms-audit.json" },
  { key: "feature-flag:audit",     findings: ".sweep/findings-check-feature-flag-audit.json" },
  { key: "mobile:audit",           findings: ".sweep/findings-check-mobile-audit.json" },
  { key: "mobile:role-audit",      findings: ".sweep/findings-check-mobile-role-audit.json" },
  { key: "mobile:parity:strict",   findings: ".sweep/findings-check-mobile-parity-strict.json" },
  // Phase 18 — route-intent CONTRACT audit (ADR 0015/0021): params preserved
  // generically, destination consumption contracts + evidence, query-key
  // declaration ⇄ consumption, global routes, aliases, CTA targets, mutating
  // write parity + success guards, nav intent persistence.
  { key: "route-intent:contract",  findings: ".sweep/findings-check-route-intent-contract.json" },
  { key: "i18n:audit",             findings: ".sweep/findings-i18n-audit.json" },
  // Unified language system — @aivo/i18n-contract is the sole locale registry: fails on any
  // re-declared supported-locale array or hand-rolled native-name map outside the contract.
  { key: "i18n:single-registry",   findings: ".sweep/findings-check-locale-single-registry.json" },
  // Switcher-adjacent chrome (web, help-center, platform-admin shell/auth) may not carry
  // hard-coded user-facing copy; pre-existing console backlog is baselined, shrink-only.
  { key: "i18n:surface-copy",      findings: ".sweep/findings-check-language-surface-copy.json" },
  // UI-STR-01/02: every t() call site must resolve to a STRING leaf with the
  // ICU arguments the message requires. A missing key, an object used as text
  // or an unsupplied argument is how a dotted identifier or a raw `{name}`
  // reaches a label. No baseline — this gate starts at zero and stays there.
  { key: "i18n:call-sites",        findings: ".sweep/findings-check-i18n-call-sites.json" },
  // The adult-journeys and prelearner packages render copy only through a
  // host-injected Translate; this proves every key they use exists as a string
  // in the shared catalog, since the call-site auditor scans app surfaces only.
  { key: "i18n:package-keys",      findings: ".sweep/findings-check-package-copy-keys.json" },
  // NOT YET LISTED — `ui:backend-values` (UI-STR-03/04: a service's
  // error.message, a persisted enum, or a de-underscored code rendered as
  // product copy).
  //
  // This engine is zero-tolerance: P2 blocks as hard as P0. Every gate listed
  // here emits ZERO findings today, and that is the convention — the two other
  // ratcheted gates (i18n:surface-copy, mobile:i18n-consumption) were listed
  // only once their baselines reached empty.
  //
  // `ui:backend-values` currently carries 241 itemized sites
  // (scripts/backend-values-in-ui-baseline.json). Listing it now would make
  // the release gate red until all 241 are fixed — a real decision about
  // release policy, not a wiring detail, so it is left for the team to take
  // deliberately rather than taken here by side effect.
  //
  // Meanwhile the gate is NOT optional: `pnpm i18n:all` runs it, it exits 1 on
  // any NEW leak, and its count prints on every run. Add the line below when
  // the baseline reaches zero:
  //   { key: "ui:backend-values", findings: ".sweep/findings-check-backend-values-in-ui.json" },
  { key: "adaptive:no-bypass",     findings: ".sweep/findings-check-adaptive-no-bypass.json" },
  // Syllabus-sync WS16 — the canonical instructional-target plane must stay
  // wired end to end (resolution before selection, planner preservation,
  // provenance pins, one decision plane, web/mobile parity, legacy guard,
  // honest claims, holiday launches through the shell).
  { key: "curriculum-target:no-bypass", findings: ".sweep/findings-check-curriculum-target-no-bypass.json" },
  // Planning-assistant WS18 — the governance boundary must stay structural:
  // prohibited ops absent in every plane, strict closed actions, bounded
  // loop, boundary re-validation, visible-only persistence, receipt-anchored
  // applies, untrusted-source defense.
  { key: "planning-assistant:no-unbounded-actions", findings: ".sweep/findings-check-planning-assistant-no-unbounded-actions.json" },
  // CTX program — Parent Assessment owns initial education-context capture:
  // one mode-ask surface, one canonical store, resolver-only reads,
  // projection-before-submit, append-only history, assistants read-only.
  { key: "education-context:non-duplication", findings: ".sweep/findings-check-education-context-non-duplication.json" },
  { key: "platform-admin:no-fixtures", findings: ".sweep/findings-check-platform-admin-no-fixtures.json" },
  // Gates from the parallel remediation line (PR #7) — every auditor keeps
  // its own evidence file; the union of both suites is the release floor.
  { key: "caregiver:scope-runtime", findings: ".sweep/findings-check-caregiver-scope.json" },
  { key: "mobile:identity-fail-closed", findings: ".sweep/findings-check-mobile-identity.json" },
  // WS3/WS8 — store-identity drift audit: every bundle-id / package /
  // product-id / EAS-project surface must agree with
  // packages/mobile-store-contract (the typed source of truth).
  { key: "mobile:store-identity",  findings: ".sweep/findings-check-mobile-store-identity.json" },
  { key: "no-fabricated-read-fallbacks", findings: ".sweep/findings-check-fabricated-reads.json" },
  { key: "no-placeholder-exports", findings: ".sweep/findings-check-no-placeholder-exports.json" },
  // GL-F03 — no credential may reach a privacy export. Fails when a table
  // read by a governance export handler gains a credential-shaped column
  // that the owner does not explicitly project away.
  { key: "governance:export-secrets", findings: ".sweep/findings-check-governance-export-secrets.json" },
  { key: "no-not-wired-exports",   findings: ".sweep/findings-check-no-not-wired-exports.json" },
  { key: "agentic:release",        findings: ".sweep/findings-check-agentic-release.json" },
  { key: "reports:production-source-wiring", findings: ".sweep/findings-check-reports-source-wiring.json" },
  { key: "mobile:i18n-consumption", findings: ".sweep/findings-mobile-i18n-consumption.json" },
  { key: "ports:contract",         findings: ".sweep/findings-check-service-port-contract.json" },
  { key: "check:admin-e2e-wiring", findings: ".sweep/findings-check-admin-e2e-wiring.json" },
  { key: "check:mobile-web-parity", findings: ".sweep/findings-check-mobile-web-parity.json" },
  // AIVO Focus truth gate (design digest §14: "tier/claim strings render only
  // from the tier enum"): P0 hardcoded protection-claim strings outside i18n
  // catalogs, P1 capability literals without the drift-locking contract
  // import, P0 stale com.aivo.pad.app bundle id. Self-tests its own
  // detection power against scripts/ci/__fixtures__/focus-truth on every run.
  { key: "audit:focus-truth",      findings: ".sweep/findings-focus-truth.json" },
  // Red-Team Foundation P0 — the machine-readable model-program truth file may
  // not contradict code constants, committed artifacts, canonical docs,
  // deployment manifests, or registry fixtures. A fabricated production-
  // readiness claim fails the release gate.
  { key: "audit:model-program-truth", findings: ".sweep/findings-model-program-truth.json" },
  // Prompt-03 serving plane — manifests and the inference image must keep
  // the posture the runbooks claim: digest-pinned images, no raw vLLM port,
  // loopback-bound runtime, read-only serving cache, default-deny network.
  { key: "audit:model-serving-manifests", findings: ".sweep/findings-model-serving-manifests.json" },
  // CC-06 model plane — no hosted-provider SDK, provider endpoint, or model-runtime URL may
  // exist in application code (apps/, services/, packages/, ml/) outside the explicit allowlist
  // (ai-svc governed gateway, model-serving-svc boundary, ml runtime/eval-host modules, speech
  // providers, build-time i18n tooling). Mutation-proof self-test.
  { key: "audit:no-hosted-sdk-imports", findings: ".sweep/findings-check-no-hosted-sdk-imports.json" },
  // CC-08 — canonical Brain/mastery write authority: only brain-svc/mastery-svc
  // mutate canonical fields; no route accepts client mastery; mastery moves only
  // on server-graded evidence; out-of-remit competing writers are ratcheted as HOLDs.
  { key: "mastery:write-authority", findings: ".sweep/findings-check-mastery-write-authority.json" },
  // CC-09 — every real deployment path (kustomize base+overlays, Helm) renders an active
  // model-plane NetworkPolicy whose selectors match the real pods; default-deny both
  // directions; hosted-provider egress denied. Mutation-proof self-test.
  { key: "audit:network-policy-render", findings: ".sweep/findings-network-policy-render.json" },
  // CC-10 — no large binaries / model weights tracked in Git outside a
  // digest-pinned allowlist of the committed toy artifact (P2-NO-LARGE-WEIGHTS-GATE).
  { key: "audit:no-large-weights", findings: ".sweep/findings-check-no-large-weights.json" },
  // T9 — every .sh under scripts/ and every .sh a workflow or package script
  // runs is committed 100755 with a #! line (scripts/ci/check-shell-script-modes.mjs).
  { key: "audit:shell-script-modes", findings: ".sweep/findings-check-shell-script-modes.json" },
  // FIRST-RELEASE SCOPE: AIVO Focus is excluded from the initial store
  // submission (packages/mobile-store-contract MOBILE_RELEASE_PROFILES). P0 on
  // a committed Focus module config (which would autolink the FamilyControls /
  // ManagedSettings / DeviceActivity native module into every archive), on a
  // store build profile that enables Focus, on native Focus tokens found in a
  // prebuilt ios/ project, and on Focus copy in store metadata. Self-tests its
  // detection power against scripts/ci/__fixtures__/release-scope every run.
  //
  // Runs WITHOUT --require-native here: this aggregate gate has no prebuilt
  // native project, and a check that cannot inspect the artifact says so
  // rather than passing quietly. The mobile release workflow runs the same
  // script with --prebuild --require-native, where the artifact does exist and
  // its absence is a failure.
  { key: "audit:release-scope",    findings: ".sweep/findings-release-scope.json" },
  // THIRD-PARTY AI DISCLOSURE + PERMISSION (store-remediation WS6). For every
  // processor receiving learner-derived data — promptContent counts, a prompt
  // built from a learner's work is learner-derived even without a name — has a
  // human recorded whether adult permission is required, is it enforced, and
  // is there a contractual basis on file? The gate REPORTS the determination;
  // it never makes it, because "does pseudonymized prompt context need a
  // guardian permission" is a product + legal question and a default either
  // way has real consequences. Self-tests its detection power every run.
  { key: "audit:ai-permission",    findings: ".sweep/findings-ai-processor-permission.json" },
  // Public surfaces may state only registry-approved claims: no draft markers,
  // no prohibited wordings, no SOC 2 drift, no expired claims, in any locale.
  { key: "audit:public-claims",    findings: ".sweep/findings-check-public-claims.json" },
  // Documentation hygiene (PR3): canonical docs/README.md index, YAML front-matter,
  // 120-day freshness on current docs, relative links, and archive isolation.
  { key: "audit:doc-hygiene",      findings: ".sweep/findings-check-doc-hygiene.json" },
  // Special-needs fix CC4: support-profile invariants (functioning level
  // deciding content, fixed-correct choices, mastery from self-report,
  // unconsumed accessibility fields, unscreened learner text channels).
  // MEASURE MODE: sites are recorded under `measurements` and are not
  // findings; only a failed self-test or a missing contract input is (P0).
  // CC11 switches the package script to --mode=enforce, where every site is
  // P1. No allowlist in either mode.
  { key: "audit:support-profile-invariants", findings: ".sweep/findings-audit-support-profile-invariants.json" },
  // Learner-safety structural guard (red-team defect classes from the learner
  // experience redesign): level-1 functioningLevel fallbacks, retired
  // hiddenSupportItems / support-floor filtering, banned learner vocabulary
  // and em-dashes in learner.* EN copy, clinical identifiers serialized into
  // client storage. Detection power is pinned by audit:mutation probes.
  { key: "learner:safety",         findings: ".sweep/findings-learner-safety.json" },
  // FLAGS REACH THE PODS (IX03 item 1). The RENDERED ai-svc + tutor-svc
  // Deployments (production + staging) must envFrom aivo-enterprise-flags
  // non-optionally alongside the full shared base list (Helm lists REPLACE),
  // and that map must carry a valid, ON AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS.
  // Without the mount the guardrail flag resolved absent → OFF and the
  // responsible-AI plane was silently disabled on every child-facing reply.
  // Needs helm on PATH; a missing tool is a finding, never a quiet pass.
  { key: "audit:guardrail-flags-render", findings: ".sweep/findings-check-guardrail-flags-render.json" },
  // Mutation tests validate that the auditors still detect planted defects.
  // Their process exit is the evidence; they intentionally emit no findings file.
  { key: "audit:mutation",         exitCodeGate: true },
];

/** Flat error-list view of the core schema validator (aggregator meta-test
 * contract: [] when valid, non-empty strings otherwise). */
export function validateFindingsSchema(parsed) {
  return validateFindingsDocument(parsed).errors ?? [];
}

function parseArgs(argv) {
  const args = { repo: DEFAULT_REPO_ROOT, gates: null, runner: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--repo") args.repo = argv[++i];
    else if (argv[i] === "--gates") args.gates = argv[++i];
    else if (argv[i] === "--runner") args.runner = argv[++i];
  }
  return args;
}

function loadScripts(repoRoot) {
  try {
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
    return new Set(Object.keys(pkg.scripts ?? {}));
  } catch {
    return new Set();
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const repoRoot = isAbsolute(args.repo) ? args.repo : join(process.cwd(), args.repo);
  const gates = args.gates
    ? JSON.parse(readFileSync(isAbsolute(args.gates) ? args.gates : join(repoRoot, args.gates), "utf8"))
    : GATES;
  const reportPath = join(repoRoot, ".sweep", "release-gate-report.json");

  // Delete stale evidence ONCE at run start: only files matching
  // findings-*.json directly inside .sweep — never the directory itself and
  // never anything else (release-gate-report.json etc. are untouched). A
  // leftover file from a previous run can then never be mistaken for (or
  // tallied as) this run's evidence.
  const sweepDir = join(repoRoot, ".sweep");
  if (existsSync(sweepDir)) {
    for (const name of readdirSync(sweepDir)) {
      if (/^findings-.*\.json$/.test(name)) unlinkSync(join(sweepDir, name));
    }
  }

  const results = runGates(gates, {
    repoRoot,
    commandTemplate: args.runner,
    knownScripts: loadScripts(repoRoot),
    onGateStart: (gate) => process.stderr.write(`[release:gate] running ${gate.key}...\n`),
  });

  writeReport(results, reportPath);
  process.stdout.write(renderMarkdownSummary(results));

  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    process.stdout.write("\n## Failed gates\n");
    for (const r of failed) {
      process.stdout.write(`  ${r.key}: ${(r.reasons ?? []).join(", ")}\n`);
    }
  }
  process.exit(failed.length > 0 ? 1 : 0);
}

// Import-safe: executing the gates requires being invoked as a script (the
// aggregator meta-tests import GATES/validateFindingsSchema without running
// the world).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
