#!/usr/bin/env node
/**
 * Generate the production-readiness report bound to an exact git SHA.
 *
 * Reads verifiable evidence from the repo (credential matrix status counts,
 * migration IDs from the drizzle journal, the certification scorecard evidence
 * digest when present) and emits a Markdown report that lists the reproduction
 * commands, test counts, migration IDs, image/evidence digests, deployment
 * URLs, mobile build/store IDs, and the remaining operational dependencies.
 *
 * Fields that only exist after a live CI/deploy run (image digests, deployment
 * URLs, mobile build/store IDs) are read from artifacts when provided via env
 * and otherwise marked "pending live run" - never fabricated.
 *
 * Usage:
 *   node scripts/ci/generate-operational-readiness-report.mjs --sha <full-sha> \
 *     [--out docs/devops/production-readiness-report.generated.md]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { productionDecisionSection } from "./candidate-evidence-core.mjs";
import { loadVerdictForSurface } from "./verify-candidate-evidence.mjs";
import { productionGoSection } from "../release/production-certificate-core.mjs";
import { loadCertificateForSurface } from "../release/production-certificate.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..");

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

const SHA = arg("sha", process.env.GITHUB_SHA || process.env.CERT_GIT_SHA || "");
const OUT = arg("out", "docs/devops/production-readiness-report.generated.md");
if (!SHA || !/^[0-9a-f]{7,64}$/.test(SHA)) {
  console.error("--sha <full git sha> is required");
  process.exit(2);
}

function readJson(p) {
  try {
    return JSON.parse(readFileSync(join(ROOT, p), "utf8"));
  } catch {
    return null;
  }
}

const matrix = readJson("docs/devops/environment-credential-matrix.json");
const statusCounts = {};
let nonOptionalUnresolved = 0;
if (matrix?.credentials) {
  for (const credential of matrix.credentials) {
    const status = credential.status || "unknown";
    statusCounts[status] = (statusCounts[status] || 0) + 1;
    if (["missing", "unsafe_default", "requires_decision", "required"].includes(status)) {
      nonOptionalUnresolved += 1;
    }
  }
}

const journal = readJson("packages/db/drizzle/meta/_journal.json");
const migrations = (journal?.entries || []).map((entry) => entry.tag);
const latestMigrations = migrations.slice(-10);

const scorecard = readJson("docs/quality/agent-eval-scorecard.json");
const cert = scorecard?.evidence || null;

const imageDigests = process.env.RELEASE_IMAGE_DIGESTS || null;
const stagingUrl = process.env.STAGING_DEPLOY_URL || null;
const iosBuildId = process.env.IOS_BUILD_ID || null;
const androidBuildId = process.env.ANDROID_BUILD_ID || null;
// Submission IDs: IOS_SUBMISSION_ID/ANDROID_SUBMISSION_ID are the canonical
// names; the legacy *_STORE_SUBMISSION_ID names remain accepted.
const iosStoreId = process.env.IOS_SUBMISSION_ID || process.env.IOS_STORE_SUBMISSION_ID || null;
const androidStoreId =
  process.env.ANDROID_SUBMISSION_ID || process.env.ANDROID_STORE_SUBMISSION_ID || null;

// Mobile release evidence (mobile-release-evidence.json — produced by
// scripts/ci/assert-eas-release.mjs, uploaded by mobile-release.yml). Read
// only when MOBILE_RELEASE_EVIDENCE points at the downloaded artifact; a
// missing/unreadable file stays "pending live run", never fabricated.
const mobileEvidencePath = process.env.MOBILE_RELEASE_EVIDENCE || null;
let mobileEvidence = null;
if (mobileEvidencePath) {
  try {
    mobileEvidence = JSON.parse(readFileSync(resolve(mobileEvidencePath), "utf8"));
  } catch (err) {
    console.error(
      `MOBILE_RELEASE_EVIDENCE=${mobileEvidencePath} could not be read/parsed (${err.message}); reporting as pending.`,
    );
    mobileEvidence = null;
  }
}

// SINGLE GO AUTHORITY: the production GO decision is the P11 production
// certificate's outcome — read from its production-certificate.yml run
// (PRODUCTION_CERTIFICATE_RUN_ID + GITHUB_TOKEN: run identity) or the
// downloaded production-certificate-<sha> artifact (PRODUCTION_CERTIFICATE,
// non-HOLD only with a verified PRODUCTION_CERTIFICATE_HMAC_KEY) — verified
// against this SHA and the committed requirements; absent/invalid/unproven
// (hash-only) => HOLD.
const productionGo = productionGoSection({ ...(await loadCertificateForSurface(process.env)), expectSha: SHA });
// P01 rollout verification (a condition of that GO, never the GO): the sealed
// post-rollout candidate-evidence verdict of the deploy-production.yml run —
// read from that run's artifact through the API (CANDIDATE_EVIDENCE_RUN_ID +
// GITHUB_TOKEN: run-identity provenance without a key) or from a downloaded
// file (CANDIDATE_EVIDENCE_VERDICT: a decision then needs
// CANDIDATE_EVIDENCE_HMAC_KEY — proof that a key holder sealed it, not run
// identity). Only the post-rollout verdict for production of THIS SHA, under
// the committed policy, verifies the rollout; anything else (in-flight
// pre-mutation, staging, other policy, absent/unreadable/invalid/unproven)
// => the report shows HOLD.
const candidateVerdictSection = productionDecisionSection({ ...(await loadVerdictForSurface(process.env)), expectSha: SHA });

// Store declarations checklist (docs/release/store-submission-checklist.md):
// count the machine-readable statuses out of its markdown tables. A cell must
// EQUAL one of the status words — prose mentions never count. Pending /
// blocker counts are surfaced as such, never as passes.
const CHECKLIST_PATH = "docs/release/store-submission-checklist.md";
// POST-V1 is a real status, not a pass and not an outstanding action: the row
// describes a console step for a feature the FIRST release deliberately does
// not ship (packages/mobile-store-contract MOBILE_RELEASE_PROFILES). It is
// counted separately so the totals still add up — a status this parser did not
// recognise would drop the row from `total` entirely, quietly shrinking the
// checklist instead of reporting it.
// OPERATOR-VERIFIED closes a PENDING-OPERATOR row: the console/provisioning
// action was EXECUTED and the row cites dated, machine-checkable evidence of
// the live state (e.g. the production app-links smoke). It is the only way a
// console action leaves the open count — never by deleting the row.
const CHECKLIST_STATUSES = ["DERIVED", "PENDING-OPERATOR", "BLOCKER", "POST-V1", "OPERATOR-VERIFIED"];
function readChecklistCounts() {
  let text;
  try {
    text = readFileSync(join(ROOT, CHECKLIST_PATH), "utf8");
  } catch {
    return null;
  }
  const counts = Object.fromEntries(CHECKLIST_STATUSES.map((s) => [s, 0]));
  let total = 0;
  for (const line of text.split("\n")) {
    if (!line.trimStart().startsWith("|")) continue;
    const cells = line.split("|").map((c) => c.trim());
    const status = cells.find((c) => CHECKLIST_STATUSES.includes(c));
    if (status) {
      counts[status] += 1;
      total += 1;
    }
  }
  return { counts, total };
}
const checklist = readChecklistCounts();

// ---------------------------------------------------------------------------
// AIVO Focus per-surface readiness (Phase 25). Every row derives from a
// repo-verifiable anchor or an explicit external-requirements ledger
// (docs/release/focus-external-requirements.json — ships all-false, fail
// closed). External/pending items NEVER render as a pass: the only statuses
// are DERIVED (repo-cited code state, still dark behind its rollout flag),
// PENDING-OPERATOR (console/entitlement/hardware action outstanding — not a
// pass), FAIL-CLOSED (a fail-closed gate is currently failing, by design
// until evidence lands), and BLOCKER (an in-repo anchor is missing).
// ---------------------------------------------------------------------------
const FOCUS_REQUIREMENTS_PATH = "docs/release/focus-external-requirements.json";

function fileContains(rel, needle) {
  try {
    return readFileSync(join(ROOT, rel), "utf8").includes(needle);
  } catch {
    return false;
  }
}

/**
 * Is the Focus add-on inside the FIRST release?
 *
 * Derived from the contract's FIRST_RELEASE_EXCLUDED_ADDON_IDS rather than
 * assumed, so this report follows the release scope automatically when the
 * future profile becomes the shipping one.
 */
function focusInFirstRelease() {
  try {
    const text = readFileSync(
      join(ROOT, "packages/mobile-store-contract/src/index.ts"),
      "utf8",
    );
    const m = /FIRST_RELEASE_EXCLUDED_ADDON_IDS[^=]*=\s*\[([^\]]*)\]/.exec(text);
    if (!m) return null; // unknown — never guess "included"
    return !/FOCUS_ADDON_ID|"focus"/.test(m[1]);
  } catch {
    return null;
  }
}

function focusChecklistPendingRows() {
  try {
    const text = readFileSync(join(ROOT, CHECKLIST_PATH), "utf8");
    return text
      .split("\n")
      .filter((l) => /aivo\.focus\.monthly|Focus add-on/i.test(l) && l.includes("PENDING-OPERATOR"))
      .length;
  } catch {
    return null;
  }
}

function readFocusRequirements() {
  try {
    const parsed = JSON.parse(readFileSync(join(ROOT, FOCUS_REQUIREMENTS_PATH), "utf8"));
    if (!parsed || typeof parsed !== "object" || typeof parsed.requirements !== "object") {
      return null;
    }
    return parsed.requirements;
  } catch {
    return null; // missing/unparseable → affected rows render BLOCKED (fail closed)
  }
}

/** A ledger requirement passes ONLY as flag===true with a non-empty evidenceRef. */
function requirementStatus(requirements, key, flagField) {
  if (!requirements || !requirements[key]) {
    return {
      status: "BLOCKER",
      note: `${FOCUS_REQUIREMENTS_PATH} missing/unreadable — fail closed, cannot claim readiness`,
    };
  }
  const r = requirements[key];
  if (r[flagField] === true && typeof r.evidenceRef === "string" && r.evidenceRef.length > 0) {
    return { status: "DERIVED", note: `recorded ${r.timestamp ?? "?"} — evidence: ${r.evidenceRef}` };
  }
  return {
    status: "PENDING-OPERATOR",
    note: `explicitly ${JSON.stringify(r[flagField])} in ${FOCUS_REQUIREMENTS_PATH} (${r.doc ?? "no doc"}) — NOT a pass`,
  };
}

/**
 * Focus physical certification — bound to the fail-closed certification
 * gate's exit status (`pnpm focus:certification`, ledger
 * docs/release/focus-certification-evidence.json). Exit 0 = every hardware
 * target certified; a green gate is EVIDENCE the release owner may cite when
 * flipping physicalDeviceCertification in the external-requirements ledger —
 * it never flips anything itself.
 */
function focusCertificationStatus() {
  const res = spawnSync(process.execPath, [join(ROOT, "scripts/focus/check-certification-evidence.mjs"), "--quiet"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const code = res.status;
  if (code === 0) {
    return { status: "DERIVED", note: "pnpm focus:certification exit 0 — all five hardware targets certified with evidence (docs/release/focus-certification-evidence.json)" };
  }
  if (code === 3) {
    return {
      status: "FAIL-CLOSED",
      note: "pnpm focus:certification exit 3 — hardware certification runs not yet recorded in docs/release/focus-certification-evidence.json (expected until real-device runs land); runbooks: docs/focus/certification.md",
    };
  }
  return { status: "BLOCKER", note: `pnpm focus:certification exit ${code ?? "?"} — broken certification ledger; fix the file, do not bypass` };
}

/** AivoOS image readiness — bound to the evidence gate's process exit status. */
function aivoosEvidenceStatus() {
  const res = spawnSync(process.execPath, [join(ROOT, "scripts/aivoos/check-release-evidence.mjs"), "--quiet"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const code = res.status;
  if (code === 0) return { status: "DERIVED", note: "pnpm aivoos:evidence exit 0 — every ledger item evidenced + fresh" };
  if (code === 3) {
    return {
      status: "FAIL-CLOSED",
      note: "pnpm aivoos:evidence exit 3 — evidence gaps in os/aivoos/release-evidence.json (expected until ODM BSP / AVB keys / HSM signing / physical smoke land); see docs/devices/aivoos-release-readiness.md",
    };
  }
  return { status: "BLOCKER", note: `pnpm aivoos:evidence exit ${code ?? "?"} — broken evidence input; fix the ledger, do not bypass` };
}

function buildFocusReadinessRows() {
  const requirements = readFocusRequirements();
  const rows = [];

  // Focus billing: catalog + store contract + billing-svc rails in-repo;
  // store console products are operator actions counted from the checklist.
  const billingAnchors = [
    ["packages/billing-entitlements/src/addons.ts", '"focus"'],
    ["packages/mobile-store-contract/src/index.ts", "aivo.focus.monthly"],
    ["services/billing-svc/src/lib/apple.ts", "aivo.focus.monthly"],
    ["services/billing-svc/src/lib/google.ts", "aivo.focus.monthly"],
    ["services/billing-svc/src/lib/focus-addons.ts", "focus"],
  ];
  const missingBilling = billingAnchors.filter(([f, needle]) => !fileContains(f, needle));
  const focusPendingRows = focusChecklistPendingRows();
  const inFirstRelease = focusInFirstRelease();
  if (inFirstRelease === false) {
    // Focus is out of the first release, so its console rows are POST-V1 and
    // `focusPendingRows` is legitimately 0. Without this branch that zero
    // would fall through to the DERIVED arm below and read as "Focus billing
    // is done" — the exact false pass this report exists to prevent.
    rows.push([
      "Focus billing",
      "POST-V1",
      `catalog + Stripe/Apple/Google rails DERIVED in-repo, but AIVO Focus is EXCLUDED from the first release (\`FIRST_RELEASE_EXCLUDED_ADDON_IDS\`): \`aivo.focus.monthly\` must NOT be created in either console for this submission. Not a pass and not an outstanding action — it becomes live with the \`production-focus-future\` profile`,
    ]);
  } else if (missingBilling.length > 0) {
    rows.push([
      "Focus billing",
      "BLOCKER",
      `in-repo anchor missing: ${missingBilling.map(([f]) => `\`${f}\``).join(", ")}`,
    ]);
  } else if (focusPendingRows === null || focusPendingRows > 0) {
    rows.push([
      "Focus billing",
      "PENDING-OPERATOR",
      `catalog + Stripe/Apple/Google rails DERIVED in-repo; ${focusPendingRows ?? "?"} \`aivo.focus.monthly\` console row(s) still PENDING-OPERATOR in ${CHECKLIST_PATH} — store products are not created until executed`,
    ]);
  } else {
    rows.push([
      "Focus billing",
      "DERIVED",
      `catalog, store contract, and billing-svc rails cited in-repo; no open focus rows in ${CHECKLIST_PATH}`,
    ]);
  }

  // Android standard (screen pinning tier).
  rows.push(
    existsSync(join(ROOT, "apps/mobile/plugins/withLessonLock.js")) &&
      fileContains("packages/feature-flags/src/enterprise-flags.ts", "AIVO_FEATURE_FOCUS_ANDROID_PINNING")
      ? [
          "Android standard (screen pinning)",
          "DERIVED",
          "lock-task/pinning plugin + unified engine in-repo (`apps/mobile/plugins/withLessonLock.js`, `apps/mobile/modules/lesson-lock`); dark behind `AIVO_FEATURE_FOCUS_ANDROID_PINNING` (default false) until rollout step 3 (docs/focus/rollout.md)",
        ]
      : ["Android standard (screen pinning)", "BLOCKER", "pinning engine or rollout flag missing from the tree"],
  );

  // Managed Android (Device Owner lock task).
  rows.push(
    existsSync(join(ROOT, "apps/web/src/server/services/devices")) &&
      fileContains("packages/feature-flags/src/enterprise-flags.ts", "AIVO_FEATURE_FOCUS_MANAGED_ANDROID")
      ? [
          "Managed Android (Device Owner)",
          "DERIVED",
          "Android Enterprise provisioning + enrollment + lock-task rail in-repo (`apps/web/src/server/services/devices`); dark behind `AIVO_FEATURE_FOCUS_MANAGED_ANDROID` (default false); on-hardware lock-task verification is part of the physical-device certification row below",
        ]
      : ["Managed Android (Device Owner)", "BLOCKER", "provisioning rail or rollout flag missing from the tree"],
  );

  // iOS code (modules + extensions + config plugin).
  rows.push(
    existsSync(join(ROOT, "apps/mobile/modules/aivo-focus")) &&
      existsSync(join(ROOT, "apps/mobile/plugins/withAivoFocus.js"))
      ? [
          "iOS code (Family Controls module + extensions)",
          "DERIVED",
          "`apps/mobile/modules/aivo-focus` (module + 3 extension targets) + `apps/mobile/plugins/withAivoFocus.js` in-repo; distribution remains blocked by the entitlement row below — never ship-claimable from code alone",
        ]
      : ["iOS code (Family Controls module + extensions)", "BLOCKER", "aivo-focus native module or config plugin missing"],
  );

  // Apple Family Controls entitlement (external, fail closed).
  const apple = requirementStatus(requirements, "appleFamilyControlsDistributionEntitlement", "granted");
  rows.push(["Apple Family Controls entitlement", apple.status, apple.note]);

  // Aivo Pad app/backend (web BFF focus domain + Pad integration kit).
  rows.push(
    existsSync(join(ROOT, "apps/web/src/server/db/schema/focus.ts")) && existsSync(join(ROOT, "os/aivoos"))
      ? [
          "Aivo Pad app/backend",
          "DERIVED",
          "web BFF Focus domain (`apps/web/src/server/db/schema/focus.ts` + `apps/web/src/server/services/focus`) and the AivoOS integration kit (`os/aivoos`) in-repo; Pad hardware image readiness is the AivoOS row below",
        ]
      : ["Aivo Pad app/backend", "BLOCKER", "focus BFF domain or os/aivoos integration kit missing"],
  );

  // AivoOS image (bound to the fail-closed evidence gate's exit status).
  const aivoos = aivoosEvidenceStatus();
  rows.push(["AivoOS image", aivoos.status, aivoos.note]);

  // Physical-device certification (external, fail closed).
  const cert = requirementStatus(requirements, "physicalDeviceCertification", "passed");
  rows.push(["Physical-device certification", cert.status, cert.note]);

  // Focus certification runs (the executable per-target ledger feeding the
  // row above; its green gate is what the release owner cites as evidence).
  const focusCert = focusCertificationStatus();
  rows.push(["Focus certification runs", focusCert.status, focusCert.note]);

  return rows;
}

const pending = (value) => (value ? `\`${value}\`` : "_pending live run_");

const lines = [];
lines.push("# AIVO - Production-Readiness Report (generated)");
lines.push("");
lines.push(`- **Source readiness snapshot:** \`${SHA}\``);
lines.push("- **Release SHA:** _assigned and verified by CI/deployment artifacts_");
lines.push("- **Generated by:** `scripts/ci/generate-operational-readiness-report.mjs`");
lines.push("");
lines.push("> This report is regenerated from the source snapshot above. Evidence that");
lines.push("> only exists after a live CI/deploy run (image digests, deployment URLs,");
lines.push("> mobile build/store IDs) is shown from artifacts when provided and marked");
lines.push("> _pending live run_ otherwise - never fabricated.");
lines.push("");

lines.push("## Credential & config matrix");
lines.push("");
lines.push(`Source: \`docs/devops/environment-credential-matrix.json\` (${matrix?.credentials?.length ?? 0} entries).`);
lines.push("");
lines.push("| Status | Count |");
lines.push("|---|---|");
for (const [status, count] of Object.entries(statusCounts).sort()) lines.push(`| ${status} | ${count} |`);
lines.push("");
lines.push(`**Non-optional entries still unresolved (missing / unsafe_default / requires_decision / required): ${nonOptionalUnresolved}.**`);
lines.push("Each such entry is a genuine external operational dependency: the value must be");
lines.push("provisioned in Vault -> ESO -> the runtime secret and then live-validated by");
lines.push("`scripts/ci/validate-runtime-credentials.mjs` before its row may move to `present`.");
lines.push("");

lines.push("## Live agent certification");
lines.push("");
if (cert) {
  lines.push(`- git sha: \`${cert.gitSha ?? "?"}\``);
  lines.push(`- ai-svc image digest: \`${cert.aiSvcImageDigest ?? "?"}\``);
  lines.push(`- tutor-svc image digest: \`${cert.tutorSvcImageDigest ?? "?"}\``);
  lines.push(`- provider / models: \`${cert.provider ?? "?"}\` / \`${(cert.models || []).join(", ") || "?"}\``);
  lines.push(`- corpus hash: \`${cert.corpusHash ?? "?"}\``);
  lines.push(`- evidence digest: \`${cert.evidenceDigest ?? "?"}\``);
} else {
  lines.push("_No sealed scorecard present in the tree._ Live certification runs in");
  lines.push("`.github/workflows/agent-certification.yml` and produces the sealed,");
  lines.push("evidence-bound scorecard; the release manifest binds it. A release cannot");
  lines.push("proceed without it.");
}
lines.push("");

lines.push("## Database migrations");
lines.push("");
lines.push(`- Total journaled migrations: **${migrations.length}**`);
lines.push("- Latest migration IDs:");
for (const migration of latestMigrations) lines.push(`  - \`${migration}\``);
lines.push("- Full forward-migration cycle must be verified on a fresh database.");
lines.push("  Command: `DATABASE_URL=... pnpm --filter @aivo/db run db:migrate`.");
lines.push("");

lines.push("## Deploy evidence (live-run artifacts)");
lines.push("");
lines.push("| Artifact | Value |");
lines.push("|---|---|");
lines.push(`| Release image digests | ${pending(imageDigests)} |`);
lines.push(`| Staging deployment URL | ${pending(stagingUrl)} |`);
lines.push(`| iOS production build ID | ${pending(iosBuildId)} |`);
lines.push(`| iOS store submission ID | ${pending(iosStoreId)} |`);
lines.push(`| Android production build ID | ${pending(androidBuildId)} |`);
lines.push(`| Android store submission ID | ${pending(androidStoreId)} |`);
lines.push("");

// The production GO decision is the P11 certificate's outcome, and the P01
// rollout verification is the canonical candidate-evidence verdict
// (scripts/ci/verify-candidate-evidence.mjs) — both consumed as-is: integrity
// and SHA binding are re-checked, anything invalid renders as HOLD, and
// nothing here re-derives a GO from job names, pod counts or words like
// "approved".
lines.push(productionGo.markdown);
lines.push(candidateVerdictSection.markdown);

lines.push("## Mobile release evidence");
lines.push("");
if (mobileEvidence) {
  lines.push(
    `Source: \`${mobileEvidencePath}\` (mobile-release-evidence artifact from mobile-release.yml).`,
  );
  lines.push("");
  lines.push(`- track: \`${mobileEvidence.track ?? "?"}\` / version: \`${mobileEvidence.version ?? "?"}\``);
  lines.push(`- generatedAt: \`${mobileEvidence.generatedAt ?? "?"}\``);
  lines.push(`- result: **${mobileEvidence.result ?? "?"}**`);
  const builds = Array.isArray(mobileEvidence.builds) ? mobileEvidence.builds : [];
  if (builds.length > 0) {
    lines.push("");
    lines.push("| Platform | Build ID | Status | App version | Artifact |");
    lines.push("|---|---|---|---|---|");
    for (const b of builds) {
      lines.push(
        `| ${b.platform ?? "?"} | \`${b.buildId ?? "?"}\` | ${b.status ?? "?"} | ${b.appVersion ?? "?"} (${b.appBuildVersion ?? "?"}) | ${b.artifactUrl ? "yes" : "missing"} |`,
      );
    }
  }
  const problems = Array.isArray(mobileEvidence.problems) ? mobileEvidence.problems : [];
  if (problems.length > 0 || mobileEvidence.result !== "PASS") {
    lines.push("");
    lines.push(`**Evidence problems (${problems.length}) — this is NOT a passing mobile release:**`);
    for (const p of problems) lines.push(`- ${p}`);
  }
} else {
  lines.push("_pending live run_ — set `MOBILE_RELEASE_EVIDENCE=<path to");
  lines.push("mobile-release-evidence.json>` (artifact of `mobile-release.yml`, produced by");
  lines.push("`scripts/ci/assert-eas-release.mjs`) to bind the EAS build/submit evidence here.");
}
lines.push("");

lines.push("## Store declarations (console-only submission items)");
lines.push("");
lines.push(`Source of record: \`${CHECKLIST_PATH}\` (see also docs/mobile-app/21-store-review-package.md).`);
lines.push("");
if (checklist && checklist.total > 0) {
  lines.push("| Status | Count | Meaning |");
  lines.push("|---|---|---|");
  lines.push(`| DERIVED | ${checklist.counts["DERIVED"]} | value derived from the repo (cited in the checklist) |`);
  lines.push(`| PENDING-OPERATOR | ${checklist.counts["PENDING-OPERATOR"]} | console/provisioning action still required — NOT a pass |`);
  lines.push(`| BLOCKER | ${checklist.counts["BLOCKER"]} | repo-verified gap blocking honest submission |`);
  // Rendered even at zero: an unrendered status makes the counts fail to add
  // up against the stated total, which reads as a miscount rather than as
  // "these rows are out of scope for this release".
  lines.push(
    `| POST-V1 | ${checklist.counts["POST-V1"]} | console step for a feature the FIRST release does not ship — not a pass, and not an action for this submission |`,
  );
  lines.push(
    `| OPERATOR-VERIFIED | ${checklist.counts["OPERATOR-VERIFIED"]} | console/provisioning action executed AND verified live, with dated evidence cited in the row |`,
  );
  lines.push("");
  const open = checklist.counts["PENDING-OPERATOR"] + checklist.counts["BLOCKER"];
  lines.push(
    `**${open} of ${checklist.total} checklist items are still open (${checklist.counts["PENDING-OPERATOR"]} operator actions, ${checklist.counts["BLOCKER"]} blockers).** ` +
      "Store submission is not complete until every PENDING-OPERATOR row is executed in the console and every BLOCKER is resolved.",
  );
} else {
  lines.push(`_Checklist not found or empty at \`${CHECKLIST_PATH}\` — store-declaration readiness cannot be assessed._`);
}
lines.push("");

lines.push("## AIVO Focus readiness (per surface)");
lines.push("");
lines.push(
  `Sources: repo anchors cited per row, \`${FOCUS_REQUIREMENTS_PATH}\` (external-requirements ledger, ships all-false / fail-closed), and the live exit status of \`pnpm aivoos:evidence\`. Rollout order + flag flips: \`docs/focus/rollout.md\`; privacy pack: \`docs/focus/privacy.md\`.`,
);
lines.push("");
lines.push("**External or pending requirements never render as a pass**: `DERIVED` means");
lines.push("the in-repo code state is cited (usually still dark behind its rollout flag);");
lines.push("`PENDING-OPERATOR` and `FAIL-CLOSED` rows block Focus GA regardless of code");
lines.push("state, and `BLOCKER` marks a missing in-repo anchor.");
lines.push("");
lines.push("| Focus surface | Status | Evidence / source |");
lines.push("|---|---|---|");
for (const [surface, status, note] of buildFocusReadinessRows()) {
  lines.push(`| ${surface} | ${status} | ${note} |`);
}
lines.push("");

lines.push("## Reproduction commands");
lines.push("");
lines.push("```bash");
lines.push("pnpm install --frozen-lockfile");
lines.push("pnpm release:gate");
lines.push("pnpm audit:mutation");
lines.push("DATABASE_URL=... pnpm --filter @aivo/db run db:migrate");
lines.push("pnpm --filter @aivo/rate-limit test");
lines.push("AIVO_TEST_DATABASE_URL=... <service> vitest run");
lines.push("pnpm agent:eval:verify");
lines.push("node scripts/ci/validate-runtime-credentials.mjs --env <env>");
lines.push("```");
lines.push("");

lines.push("## Remaining operational dependencies (external to this repo)");
lines.push("");
lines.push("These require the live production/staging environment (real secrets, cloud");
lines.push("accounts, Apple/Google store credentials) and cannot be produced from source");
lines.push("alone. The machinery to consume and validate each is in place and fails closed:");
lines.push("");
lines.push(`- Provision the ${nonOptionalUnresolved} unresolved matrix credentials in Vault -> ESO -> runtime secrets, then run \`validate-runtime-credentials.mjs\` to record live validation and flip each row to \`present\`.`);
lines.push("- Provision the live model key and evidence-store credentials for GitHub Actions; the certification workflow then produces the sealed scorecard for the exact image digests.");
lines.push("- Apply Terraform (Cloudflare cache ruleset; the Access application is dashboard-managed), seed Vault, and confirm ESO sync into the cluster secrets.");
lines.push("- Provision `EXPO_TOKEN` plus Apple/Google store credentials; the mobile workflow then builds signed production binaries and submits them.");
lines.push("- Run the staging/production deploy workflows: certification, preflight, and smoke tests gate the rollout.");
lines.push("- Production GO is only the outcome of the P11 production certificate (`production-certificate.yml`, artifact `production-certificate-<sha>`: FULL_GO | PARTIAL_SCOPED | HOLD | BLOCKED_REAL_ENV; read it from that run with `PRODUCTION_CERTIFICATE_RUN_ID` — run identity — or supply the downloaded file as `PRODUCTION_CERTIFICATE`, shown as anything but HOLD only when `PRODUCTION_CERTIFICATE_HMAC_KEY` verifies it: a sha256 seal is hash-only). The post-rollout candidate-evidence verdict of an actual `deploy-production.yml` run (ROLLOUT_VERIFIED or ROLLOUT_VERIFIED_PARTIAL) verifies the rollout — one condition of that certificate, never a GO; read it from that run (`CANDIDATE_EVIDENCE_RUN_ID` — run identity). The optional `CANDIDATE_EVIDENCE_HMAC_KEY` signature proves only that a key holder sealed a verdict, not which run produced it (docs/devops/candidate-evidence-verdict.md, docs/release/production-certificate-runbook.md).");

const outAbs = join(ROOT, OUT);
writeFileSync(outAbs, lines.join("\n") + "\n", "utf8");
console.log(`Wrote ${OUT} bound to ${SHA}`);
