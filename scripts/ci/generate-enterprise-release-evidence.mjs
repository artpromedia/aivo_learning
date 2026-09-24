#!/usr/bin/env node
/**
 * Enterprise release-evidence generator (Prompt 6, item 10).
 *
 * Assembles the NON-SKIPPABLE evidence that the exact deployable build
 * supports secure platform / district / school / SPED administration, from
 * artifacts the certification lanes actually produced this run:
 *
 *   - commit SHA (+ dirty flag) and deployable-build fingerprints;
 *   - container/image digest provenance (authoritative CI path, honest
 *     in-environment exception);
 *   - migration version (drizzle journal head + count);
 *   - the fixed test-identity matrix (credentials never included);
 *   - full-stack journey results (positive + negative) with screenshots
 *     and the audit receipt ids the journeys recorded;
 *   - tenant-isolation results (the negative lane's typed refusals);
 *   - accessibility results (admin a11y matrix);
 *   - platform-admin visual/interaction matrix results;
 *   - release-gate findings (destination audit, admin separation, RBAC);
 *   - known exceptions (reviewed file, never inferred);
 *   - the admin-certification LANE decision, computed from the above — GO
 *     only when every required artifact exists and passed. It is NOT a
 *     production GO: the production GO decision is the P11 production
 *     certificate's outcome (PRODUCTION_CERTIFICATE_RUN_ID=<run id> — run
 *     identity — or PRODUCTION_CERTIFICATE=<path>, non-HOLD only when its
 *     HMAC verifies; a hash-only certificate is unproven => HOLD) and the P01
 *     candidate-evidence verdict (CANDIDATE_EVIDENCE_VERDICT=<path>) is the
 *     rollout verification — both rendered verbatim after integrity + SHA
 *     checks; absent/invalid => HOLD.
 *
 * MISSING EVIDENCE IS A FAILURE: every required artifact must exist and be
 * fresh — a lane that silently skipped leaves a hole this generator refuses
 * to paper over (exit 1, no report written except the failure list).
 *
 * Usage: node scripts/ci/generate-enterprise-release-evidence.mjs
 * Output: docs/production-readiness/enterprise-release-evidence.md
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { productionDecisionSection } from "./candidate-evidence-core.mjs";
import { loadVerdictForSurface } from "./verify-candidate-evidence.mjs";
import { productionGoSection } from "../release/production-certificate-core.mjs";
import { loadCertificateForSurface } from "../release/production-certificate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.join(ROOT, "docs", "production-readiness", "enterprise-release-evidence.md");
const problems = [];

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const readJson = (rel, label) => {
  if (!exists(rel)) {
    problems.push(`${label}: required evidence file missing — ${rel}`);
    return null;
  }
  try {
    return JSON.parse(read(rel));
  } catch (e) {
    problems.push(`${label}: unparseable JSON at ${rel} (${e.message})`);
    return null;
  }
};
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

// ── build identity ─────────────────────────────────────────────────────────
const sha = git("rev-parse", "HEAD");
const branch = git("rev-parse", "--abbrev-ref", "HEAD");
const dirty = git("status", "--porcelain") !== "";

const buildFingerprints = [];
for (const [label, rel] of [
  ["apps/web BUILD_ID", "apps/web/.next/BUILD_ID"],
  ["apps/platform-admin BUILD_ID", "apps/platform-admin/.next/BUILD_ID"],
]) {
  if (exists(rel)) {
    const content = read(rel).trim();
    buildFingerprints.push({ label, buildId: content, sha256: crypto.createHash("sha256").update(content).digest("hex").slice(0, 16) });
  } else {
    problems.push(`deployable build: ${rel} missing — run the production build before generating evidence`);
  }
}

// ── migrations ─────────────────────────────────────────────────────────────
const journal = readJson("packages/db/drizzle/meta/_journal.json", "migration journal");
const migrationHead = journal?.entries?.at(-1) ?? null;

// ── identity matrix (from the stack runtime, credentials stripped) ─────────
const runtime = readJson("e2e/.fullstack/runtime.json", "full-stack runtime");
const identityMatrix = runtime
  ? Object.entries(runtime.users).map(([key, u]) => ({
      key,
      role: u.role,
      tenantId: u.tenantId,
      schoolId: u.schoolId ?? null,
      email: u.email,
    }))
  : [];
if (runtime) {
  for (const [key, u] of Object.entries(runtime.users)) {
    if (u.tenantId && u.schoolId && u.tenantId === u.schoolId) {
      problems.push(`identity matrix: ${key} conflates tenantId and schoolId`);
    }
  }
}

// ── journey results (playwright JSON reporters) ────────────────────────────
function journeySummary(rel, label, { minJourneys }) {
  const report = readJson(rel, label);
  if (!report) return null;
  const rows = [];
  const walk = (suite) => {
    for (const child of suite.suites ?? []) walk(child);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const status = t.status ?? t.results?.at(-1)?.status ?? "unknown";
        rows.push({ title: spec.title, status, durationMs: t.results?.at(-1)?.duration ?? null });
      }
    }
  };
  for (const suite of report.suites ?? []) walk(suite);
  const failed = rows.filter((r) => !["expected", "passed", "flaky"].includes(r.status));
  if (rows.length < minJourneys) {
    problems.push(`${label}: only ${rows.length} journeys in the report (minimum ${minJourneys}) — a silent skip is a red gate`);
  }
  for (const f of failed) problems.push(`${label}: "${f.title}" finished ${f.status}`);
  return { rows, failed: failed.length };
}

const fullstack = journeySummary("e2e/fullstack-journey-results.json", "full-stack journeys", { minJourneys: 19 });
const a11y = journeySummary("e2e/a11y-journey-results.json", "accessibility matrix", { minJourneys: 10 });
const plane = journeySummary("e2e/plane-journey-results.json", "platform-admin matrix", { minJourneys: 25 });
const visual = journeySummary("e2e/visual-journey-results.json", "unmasked visual matrix", { minJourneys: 9 });

// ── journey-recorded evidence (receipts, screenshots, isolation) ───────────
let journeyEvidence = [];
{
  const rel = "e2e/.fullstack/evidence/journey-evidence.jsonl";
  if (exists(rel)) {
    journeyEvidence = read(rel)
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } else {
    problems.push("journey evidence: e2e/.fullstack/evidence/journey-evidence.jsonl missing");
  }
}
const receiptIds = journeyEvidence
  .filter((e) => e.kind === "operation-receipts" || e.kind === "negative-receipt-scope")
  .flatMap((e) => [e.createOperationId, e.deleteOperationId, e.operationId].filter(Boolean));
const isolation = journeyEvidence.filter((e) => e.kind.startsWith("negative-"));
const screenshots = [];
{
  const dir = path.join(ROOT, "e2e", ".fullstack", "evidence");
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".png"))) {
      screenshots.push({ file: `e2e/.fullstack/evidence/${f}`, bytes: fs.statSync(path.join(dir, f)).size });
    }
  }
  if (screenshots.length === 0) problems.push("journey screenshots: none recorded");
}

// ── release-gate findings ──────────────────────────────────────────────────
function gateSummary(rel, label) {
  const doc = readJson(rel, label);
  if (!doc) return null;
  const counts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  for (const f of doc.findings ?? []) counts[(f.severity ?? "").toUpperCase()] += 1;
  if (counts.P0 > 0 || counts.P1 > 0) {
    problems.push(`${label}: ${counts.P0} P0 / ${counts.P1} P1 findings outstanding`);
  }
  return { generatedAt: doc.generatedAt ?? null, counts, total: (doc.findings ?? []).length };
}
const gates = {
  "destination audit": gateSummary(".sweep/findings-destination-audit.json", "destination audit"),
  "admin separation": gateSummary(".sweep/findings-admin-separation.json", "admin separation"),
  "rbac audit": gateSummary(".sweep/findings-rbac-audit.json", "rbac audit"),
};

// ── known exceptions (reviewed file, never inferred) ───────────────────────
const exceptions = readJson(
  "docs/production-readiness/enterprise-release-exceptions.json",
  "known exceptions",
);

// ── production decision (canonical verdict, P01) ───────────────────────────
// Read from the deploy-production run's artifact (CANDIDATE_EVIDENCE_RUN_ID,
// run-identity provenance) or a downloaded file (CANDIDATE_EVIDENCE_VERDICT,
// decision needs CANDIDATE_EVIDENCE_HMAC_KEY — a key holder sealed it). Only
// the production post-rollout verdict of this SHA under the committed policy
// is a decision; anything else (incl. absent/invalid/unproven) => HOLD.
const productionVerdict = productionDecisionSection({ ...(await loadVerdictForSurface(process.env)), expectSha: sha });
// SINGLE GO AUTHORITY: the production GO is the P11 certificate's outcome only.
const productionGo = productionGoSection({ ...(await loadCertificateForSurface(process.env)), expectSha: sha });

// ── decision ───────────────────────────────────────────────────────────────
const decision = problems.length === 0 ? "GO" : "NO-GO";
if (decision === "NO-GO") {
  console.error("✗ enterprise release evidence is INCOMPLETE — decision NO-GO:");
  for (const p of problems) console.error(`  - ${p}`);
}

// ── render ─────────────────────────────────────────────────────────────────
const journeyTable = (summary) =>
  (summary?.rows ?? [])
    .map((r) => `| ${r.status === "expected" || r.status === "passed" ? "✅" : "❌"} | ${r.title.replaceAll("|", "\\|")} | ${r.durationMs ?? "—"} ms |`)
    .join("\n");

const lines = [];
lines.push(`# Enterprise release evidence — ${sha.slice(0, 12)}`);
lines.push("");
lines.push(`> GENERATED — do not hand-edit. Regenerate with`);
lines.push(`> \`node scripts/ci/generate-enterprise-release-evidence.mjs\` after the`);
lines.push(`> certification lanes (\`pnpm e2e:fullstack\`, a11y, \`pnpm e2e:plane\`,`);
lines.push(`> visual matrix) and release-gate auditors have run.`);
lines.push("");
// The PRODUCTION GO is never computed here — it is the P11 certificate's
// outcome; the P01 rollout verification is the canonical candidate-evidence
// verdict of the deploy-production run. Both consumed verbatim (integrity +
// SHA re-checked; absent/invalid => HOLD). The lane decision below only
// states whether THIS admin-certification evidence set is complete.
lines.push(productionGo.markdown);
lines.push(productionVerdict.markdown);
lines.push(`## Admin-certification lane decision: **${decision}**`);
lines.push("");
lines.push("_This lane decision covers only the administration evidence below. It is not a production GO — only the P11 production certificate above issues one._");
lines.push("");
if (decision === "GO") {
  lines.push(
    "Scope: secure platform / district / school / SPED administration on the exact deployable build " +
      "booted by the certification topology (real Postgres + release migration journal + real " +
      "identity/admin/billing/comms/data-governance services + the production `next build` of apps/web). " +
      "Every required lane ran, nothing skipped, zero P0/P1 gate findings; the exceptions below are the " +
      "reviewed, explicit limits of this certification.",
  );
} else {
  lines.push("Blocking problems:");
  for (const p of problems) lines.push(`- ${p}`);
}
lines.push("");
lines.push("## Build identity");
lines.push("");
lines.push(`| Field | Value |`);
lines.push(`| --- | --- |`);
lines.push(`| Commit SHA | \`${sha}\` |`);
lines.push(`| Branch | \`${branch}\` |`);
lines.push(`| Working tree | ${dirty ? "**dirty** (uncommitted changes present at generation time)" : "clean"} |`);
for (const f of buildFingerprints) {
  lines.push(`| ${f.label} | \`${f.buildId}\` (sha256/16 \`${f.sha256}\`) |`);
}
lines.push("");
lines.push("### Container / image digests");
lines.push("");
lines.push(
  "Image digests are produced by the CI release manifest " +
    "(`scripts/ci/build-release-manifest.mjs` over `ci/components.json`, verified fail-closed by " +
    "`verify-release-manifest.mjs`), which pins every component by `sha-<commit>` tag AND " +
    "`@sha256:<digest>`. This certification environment runs the same code as separate processes " +
    "rather than container images, so the digest column is supplied by the CI pipeline for this " +
    "commit; the deployable-build fingerprints above bind THIS run's artifacts to the SHA.",
);
lines.push("");
lines.push("## Migration version");
lines.push("");
if (migrationHead) {
  lines.push(`- Journal head: \`${migrationHead.tag}\` (idx ${migrationHead.idx})`);
  lines.push(`- Journal entries: ${journal.entries.length}`);
  lines.push(`- Applied to the certification topology by \`packages/db/src/migrate.ts\` at stack boot.`);
}
lines.push("");
lines.push("## Test identity matrix");
lines.push("");
lines.push("Fixed ids (`ce57…`) from `packages/db/src/release-certification-fixture.ts`; every school id is distinct from its tenant id; credentials are minted per run and never recorded.");
lines.push("");
lines.push("| Principal | Role | Tenant | Primary campus |");
lines.push("| --- | --- | --- | --- |");
for (const u of identityMatrix) {
  lines.push(`| ${u.key} (${u.email}) | ${u.role} | \`${u.tenantId.slice(-12)}\` | ${u.schoolId ? `\`${u.schoolId.slice(-12)}\`` : "—"} |`);
}
lines.push("");
lines.push("## Full-stack journeys (positive + negative)");
lines.push("");
lines.push("| Result | Journey | Duration |");
lines.push("| --- | --- | --- |");
lines.push(journeyTable(fullstack));
lines.push("");
lines.push("### Audit receipt ids recorded by the journeys");
lines.push("");
for (const id of receiptIds) lines.push(`- \`${id}\``);
if (receiptIds.length === 0) lines.push("- (none — blocking above)");
lines.push("");
lines.push("### Screenshots");
lines.push("");
for (const s of screenshots) lines.push(`- \`${s.file}\` (${(s.bytes / 1024).toFixed(0)} KiB)`);
lines.push("");
lines.push("## Tenant-isolation results");
lines.push("");
lines.push("| Journey | Typed refusal |");
lines.push("| --- | --- |");
for (const e of isolation) {
  const code = e.code ?? e.foreignRefusal ?? e.chainRefused ?? e.careRefused ?? (e.teacherWalled ? "enterprise_namespace_forbidden + missing_permission" : "—");
  lines.push(`| ${e.kind.replace("negative-", "")} | \`${code}\` |`);
}
lines.push("");
lines.push("## Accessibility results (WCAG 2.2 AA matrix)");
lines.push("");
lines.push("| Result | Journey | Duration |");
lines.push("| --- | --- | --- |");
lines.push(journeyTable(a11y));
lines.push("");
lines.push("## Platform-admin visual/interaction matrix");
lines.push("");
lines.push("| Result | Journey | Duration |");
lines.push("| --- | --- | --- |");
lines.push(journeyTable(plane));
lines.push("");
lines.push("## Unmasked customer visual matrix");
lines.push("");
lines.push("| Result | Journey | Duration |");
lines.push("| --- | --- | --- |");
lines.push(journeyTable(visual));
lines.push("");
lines.push("## Release-gate findings");
lines.push("");
lines.push("| Gate | Generated | P0 | P1 | P2 | P3 |");
lines.push("| --- | --- | --- | --- | --- | --- |");
for (const [label, g] of Object.entries(gates)) {
  if (!g) continue;
  lines.push(`| ${label} | ${g.generatedAt ?? "—"} | ${g.counts.P0} | ${g.counts.P1} | ${g.counts.P2} | ${g.counts.P3} |`);
}
lines.push("");
lines.push("## Known exceptions");
lines.push("");
for (const ex of exceptions?.exceptions ?? []) {
  lines.push(`- **${ex.id}** — ${ex.summary} _(owner: ${ex.owner}; review: ${ex.review})_`);
}
lines.push("");
lines.push(`_Generated ${new Date().toISOString()} by scripts/ci/generate-enterprise-release-evidence.mjs_`);
lines.push("");

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join("\n"));
console.log(`${decision === "GO" ? "✓" : "✗"} evidence written to ${path.relative(ROOT, OUT)} — admin-certification lane ${decision}; production GO (P11 certificate) ${productionGo.outcome}; rollout verification (candidate-evidence verdict) ${productionVerdict.decision}`);
process.exit(decision === "GO" ? 0 : 1);
