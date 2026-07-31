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
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

// Store declarations checklist (docs/release/store-submission-checklist.md):
// count the machine-readable statuses out of its markdown tables. A cell must
// EQUAL one of the status words — prose mentions never count. Pending /
// blocker counts are surfaced as such, never as passes.
const CHECKLIST_PATH = "docs/release/store-submission-checklist.md";
const CHECKLIST_STATUSES = ["DERIVED", "PENDING-OPERATOR", "BLOCKER"];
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
lines.push("- Apply Terraform (Cloudflare Access), seed Vault, and confirm ESO sync into the cluster secrets.");
lines.push("- Provision `EXPO_TOKEN` plus Apple/Google store credentials; the mobile workflow then builds signed production binaries and submits them.");
lines.push("- Run the staging/production deploy workflows: certification, preflight, and smoke tests gate the rollout.");

const outAbs = join(ROOT, OUT);
writeFileSync(outAbs, lines.join("\n") + "\n", "utf8");
console.log(`Wrote ${OUT} bound to ${SHA}`);
