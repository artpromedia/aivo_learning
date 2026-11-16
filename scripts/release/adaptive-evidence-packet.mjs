#!/usr/bin/env node
/**
 * K12-7 adaptive learning release evidence packet.
 *
 * Assembles ONE traceable record of what a candidate can teach adaptively and
 * on what evidence, from artifacts the repository already generates. It reads;
 * it never re-derives a decision and it is not a GO authority — the P11
 * production certificate is (docs/release/production-certificate-runbook.md).
 *
 * Sections (the five the integration brief asks for):
 *   1 identity      candidate SHA, base, build and deployment digests (or the
 *                   plain statement that none exist), active flags and gates,
 *                   seed-pack, graph, bank and template revisions
 *   2 coverage      before / after objective coverage, remaining objectives,
 *                   the release scope matrix evaluated FOR THIS CANDIDATE
 *   3 traces        journey receipts with their evidence class, device and
 *                   accessibility results (or that none were executed),
 *                   environment-specific reports, fail-closed walkthroughs
 *   4 operations    rollout and rollback steps, reversibility of data changes,
 *                   monitors, every outstanding blocker with owner and scope
 *   5 claims        the decision for each registered public claim
 *
 * Every file the packet cites is listed with its sha256, and the packet is
 * sealed with a sha256 over its canonical JSON. A hash-only seal makes the
 * packet tamper-evident and traceable to the candidate; it does not prove who
 * produced it (the certificate runbook says the same of its own seal).
 *
 *   node scripts/release/adaptive-evidence-packet.mjs --out <dir> [--gates <gate-results.json>]
 *   node scripts/release/adaptive-evidence-packet.mjs verify <packet.json>
 *
 * The candidate is the checked-out HEAD. A dirty working tree is recorded and
 * makes the packet non-final.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMatrix, renderMarkdown } from "./adaptive-learning-scope.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const PACKET_SCHEMA = "aivo.adaptive-release-evidence-packet/v1";
const rel = (p) => join(ROOT, p);
const exists = (p) => existsSync(rel(p));
const readJson = (p) => JSON.parse(readFileSync(rel(p), "utf8"));
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return null; } };

/** Deterministic JSON: keys sorted at every depth (the packet seal hashes this). */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}
export const sealOf = (packet) => { const { seal: _seal, ...body } = packet; return sha256(canonicalJson(body)); };

const RUNTIME_PATHS = ["services", "packages", "apps"];
/** true / false when git can compare the two commits; null when it cannot (unknown commit, shallow history). */
function runtimeChangedBetween(from, to) {
  if (!from || !to) return null;
  if (from === to) return false;
  try {
    execFileSync("git", ["diff", "--quiet", from, to, "--", ...RUNTIME_PATHS], { cwd: ROOT, stdio: "ignore" });
    return false;
  } catch (err) {
    return err?.status === 1 ? true : null;
  }
}

function buildPacket({ gatesPath }) {
  const files = new Map();
  const cite = (path) => { if (path && exists(path) && !files.has(path)) files.set(path, { path, sha256: sha256(readFileSync(rel(path))), bytes: readFileSync(rel(path)).length }); return path; };
  const optional = (path) => (exists(path) ? readJson(cite(path)) : null);

  const sha = git(["rev-parse", "HEAD"]);
  const dirty = git(["status", "--porcelain"]) !== "";
  const { problems, matrix } = buildMatrix({ candidateSha: sha });
  if (problems.length) throw new Error(`the scope source is invalid:\n${problems.join("\n")}`);

  const workOrder = readJson(cite("docs/curriculum/k12-7/work-order.json"));
  const ledger = readJson(cite("docs/curriculum/k12-5/objective-depth-ledger.json"));
  const coverage = readJson(cite("docs/curriculum/k12-coverage-report.json"));
  const register = readJson(cite("docs/release/lesson-coverage-register.json"));
  const flags = optional("docs/release/adaptive-runtime-policy.json");
  optional("docs/adaptive-learning/k12-7-runtime-flags.json");
  const handoff = optional("packages/item-bank/data/assessment-bank-v3-review/handoff.json");
  const placement = optional("docs/assessment/k12-7-placement-inventory.json");
  const gates = gatesPath ? JSON.parse(readFileSync(resolve(gatesPath), "utf8")) : null;
  const releaseManifest = optional("release/release-manifest.json");
  cite("docs/release/adaptive-learning-scope.source.json");
  cite("docs/release/launch-coverage-matrix.json");
  cite("ml/evals/coverage/supported-matrix.json");

  // ── 1. identity ──────────────────────────────────────────────────────
  const bank = (path) => {
    if (!exists(path)) return null;
    const doc = readJson(cite(path));
    return { path, bankId: doc.bankId, version: doc.version, items: Array.isArray(doc.items) ? doc.items.length : null, reviewedBy: doc.reviewedBy ?? null, reviewedAt: doc.reviewedAt ?? null, fileSha256: files.get(path).sha256 };
  };
  const v3 = exists("packages/item-bank/data/assessment-bank-v3/bank.json") ? readJson(cite("packages/item-bank/data/assessment-bank-v3/bank.json")) : null;
  const templates = new Map();
  for (const cell of register.cells ?? []) for (const t of cell.authored?.templates ?? []) templates.set(t.templateId, { templateId: t.templateId, version: t.version, contentHash: t.contentHash });
  const graphs = new Map();
  for (const row of matrix.rows) for (const g of row.versions.graphs) graphs.set(g.id, g);
  const identity = {
    candidate: { sha, dirtyWorkingTree: dirty, final: !dirty },
    integrationBase: workOrder.delta?.baseline?.sha ?? null,
    build: releaseManifest
      ? { state: "evidence", manifest: "release/release-manifest.json", sha256: files.get("release/release-manifest.json").sha256 }
      : { state: "not_built", reason: "no release manifest exists for this candidate: image and ops-image digests are produced by the Build & Publish workflow and are bound by the production certificate, not by this packet" },
    deployment: { state: "not_deployed", reason: "this packet was assembled from a checkout; it records no rollout and no environment digest" },
    runtimePolicy: flags
      ? { source: "docs/release/adaptive-runtime-policy.json", note: "committed configuration, not a live environment", flags: flags.flags.map((f) => ({ flag: f.flag, service: f.service, production: f.production, staging: f.staging })), routes: flags.routes }
      : { state: "missing", reason: "the committed runtime policy record is absent" },
    gates: gates
      ? { source: { file: basename(gatesPath), sha256: sha256(readFileSync(resolve(gatesPath))) }, environment: gates.environment, candidate: gates.candidate, matchesPacketCandidate: gates.candidate?.sha === sha && gates.candidate?.dirtyWorkingTree === false, summary: gates.summary, results: gates.results.map((r) => ({ id: r.id, lane: r.lane, status: r.status, exitCode: r.exitCode ?? null, seconds: r.seconds ?? null, counts: r.counts ?? null, reason: r.reason ?? null, logSha256: r.log?.sha256 ?? null })), notSelected: gates.notSelected ?? [] }
      : { state: "missing", reason: "no gate results were supplied (--gates)" },
    inventories: {
      seedPacks: { count: ledger.packInventory.length, packs: ledger.packInventory.map((p) => ({ id: p.id, kind: p.kind, version: p.version, gradeBand: p.gradeBand, contentDigest: p.contentDigest ?? null, reviewOfRecord: p.reviewOfRecord ?? null })) },
      draftSupplements: { count: ledger.denominators?.draftSupplements ?? null, activities: ledger.denominators?.draftActivities ?? null, note: "pending human review; never counted as coverage and denied in production" },
      graphsCitedByRows: [...graphs.values()].sort((a, b) => a.id.localeCompare(b.id)),
      lessonShellTemplates: [...templates.values()].sort((a, b) => a.templateId.localeCompare(b.templateId)),
      banks: {
        placementV1: bank("packages/item-bank/data/assessment-bank-v1.json"),
        placementV2: bank("packages/item-bank/data/assessment-bank-v2.json"),
        v3: v3 ? { bankId: v3.bankId, status: v3.status, provenance: v3.provenance, reviewer: v3.reviewer, attestation: v3.attestation ?? null } : null,
        v3ReviewHandoff: handoff ? { release: handoff.release ?? null, totals: handoff.totals ?? null } : null,
        placementInventory: placement
          ? { label: placement.label ?? null, notAStagingOrProductionInventory: placement.notAStagingOrProductionInventory === true, defaultVersion: placement.importedBanks?.report?.winning ?? null, selectionRule: placement.importedBanks?.report?.selection?.rule ?? null, items: placement.importedBanks?.report?.items?.total ?? null }
          : null,
      },
      rubrics: "Rubrics are part of each pack's sealed content and are versioned by that pack's content digest above; entry-check rubric versions are listed with the runtime policy.",
    },
  };

  // ── 2. coverage ──────────────────────────────────────────────────────
  const coverageSection = {
    denominator: matrix.summary.denominator,
    counts: matrix.summary.counts,
    delta: workOrder.delta,
    remaining: { objectives: workOrder.totals.remaining, bySubjectGrade: workOrder.bySubjectGrade.filter((c) => c.reviewedPlannerComplete < c.objectives).map((c) => ({ subject: c.subject, grade: c.grade, remaining: c.objectives - c.reviewedPlannerComplete, objectives: c.objectives })), rows: "docs/curriculum/k12-7/work-order/<subject>.json (rows with remaining: true)" },
    coverageReportTotals: { entries: coverage.totals.entries, complete: coverage.totals.complete, approvedExclusions: coverage.totals.approvedExclusions, proposedExclusions: coverage.totals.proposedExclusions },
    scopeMatrix: {
      rows: matrix.summary.rows,
      sequenceRows: matrix.rows.filter((r) => r.kind === "sequence").map((r) => ({ id: r.id, status: r.status, objectives: r.counts.objectives, reviewedPlannerComplete: r.counts.reviewedPlannerComplete, next: r.next })),
      qualifiedRows: matrix.rows.filter((r) => r.status === "qualified").map((r) => ({ id: r.id, objectives: r.objectiveSequence, versions: r.versions, journeys: r.counts.executedQualifyingJourneys })),
    },
  };

  // ── 3. traces ────────────────────────────────────────────────────────
  const receiptDir = "docs/adaptive-learning/fixtures/k12-7";
  const receipts = exists(receiptDir)
    ? readdirSync(rel(receiptDir)).filter((f) => f.endsWith(".receipt.json")).sort().map((f) => {
      const path = `${receiptDir}/${f}`;
      const doc = readJson(cite(path));
      const recordedAtSha = doc.gitSha ?? doc.sha ?? null;
      return {
        path, sha256: files.get(path).sha256, case: doc.case ?? f.replace(".receipt.json", ""), evidenceClass: doc.evidenceClass ?? null,
        recordedAtSha, matchesCandidate: recordedAtSha === sha,
        recordedOnCleanTree: typeof doc.workingTree === "string" ? /^clean/i.test(doc.workingTree) : null,
        // A receipt is written by a test run and committed afterwards, so its
        // commit is normally an ancestor of the candidate. What matters is
        // whether runtime code changed in between; that is read from git.
        runtimeCodeChangedSince: runtimeChangedBetween(recordedAtSha, sha),
      };
    })
    : [];
  const traces = {
    receipts,
    receiptNote: "Receipts are functional assertions from synthetic data on the machine that produced them. They are not learner outcomes. A receipt recorded at an earlier commit speaks for this candidate only if no runtime code (services, packages, apps) changed in between and it was recorded on a clean tree; both are read from git and the receipt, not asserted.",
    deviceAndAccessibility: { state: "not_executed", reason: "no device, simulator, screen-reader, switch or AAC run exists for this candidate; the lesson coverage register records every platform journey as NOT_EXECUTED", register: { journeysExecuted: register.totals?.journeysExecuted ?? null, servingSupported: register.totals?.servingSupported ?? null } },
    environmentReports: [
      placement ? { report: "docs/assessment/k12-7-placement-inventory.json", environment: placement.label ?? null, notAStagingOrProductionInventory: placement.notAStagingOrProductionInventory === true } : null,
      handoff ? { report: "packages/item-bank/data/assessment-bank-v3-review/handoff.json", acceptedForImport: handoff.totals?.byDecision?.accepted ?? 0 } : null,
    ].filter(Boolean),
    blockedWalkthroughs: matrix.rows.filter((r) => r.kind === "sequence" && r.blocked).map((r) => ({ row: r.id, owner: r.blocked.owner, missingDependency: r.blocked.missingDependency, learnerFacingResponse: r.blocked.learnerFacingResponse })),
  };

  // ── 4. operations ────────────────────────────────────────────────────
  const base = identity.integrationBase;
  const changed = base ? (git(["diff", "--name-only", `${base}..HEAD`]) ?? "").split("\n").filter(Boolean) : [];
  const migrations = changed.filter((f) => /^packages\/db\/(drizzle|migrations)\//.test(f) || /^apps\/web\/.*\/migrations\//.test(f));
  const operations = {
    runbook: exists("docs/release/k12-7-rollout-and-rollback.md") ? cite("docs/release/k12-7-rollout-and-rollback.md") : null,
    dataChanges: { migrationsSinceBase: migrations, note: migrations.length === 0 ? "no schema migration is added by this candidate; content packs ship in code and are reverted by reverting the commit" : "each migration listed needs its reviewed down file (pnpm --filter @aivo/db run db:check:down)" },
    blockers: matrix.rows
      .filter((r) => r.kind === "sequence" && r.status !== "qualified")
      .map((r) => ({ row: r.id, status: r.status, owner: r.owner, next: r.next, open: [...r.reasons.toAuthored, ...r.reasons.toProvisionallyUsable, ...r.reasons.toQualified].map((x) => ({ code: x.code, owner: x.owner, detail: x.detail })) })),
    outOfScope: matrix.rows.filter((r) => r.kind === "out_of_scope").map((r) => ({ row: r.id, scopeDecision: r.scopeDecision, owner: r.owner, learnerFacingResponse: r.learnerFacingResponse })),
  };

  const packet = {
    schema: PACKET_SCHEMA,
    generatedAt: new Date().toISOString(),
    authority: "Evidence record for the adaptive learning release scope. It is not a production GO: the P11 production certificate is the only artifact that can claim one. It cannot report a qualified row without certificate journey evidence for this exact candidate.",
    identity,
    coverage: coverageSection,
    traces,
    operations,
    claims: matrix.claimDecisions,
    files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)),
  };
  packet.seal = { algorithm: "sha256", digest: sealOf(packet), note: "hash-only: tamper-evident and traceable to the candidate; not proof of who produced it" };
  return { packet, matrix };
}

function renderPacketMarkdown(packet) {
  const id = packet.identity;
  const c = packet.coverage;
  const t = (headers, rows) => [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
  const L = [
    "# Adaptive learning release evidence packet",
    "",
    `Candidate \`${id.candidate.sha}\`${id.candidate.dirtyWorkingTree ? " (**dirty working tree — not final**)" : ""} · integration base \`${id.integrationBase}\` · generated ${packet.generatedAt}`,
    "",
    packet.authority,
    "",
    `Seal: sha256 \`${packet.seal.digest}\` (${packet.seal.note}).`,
    "",
    "## 1. Identity",
    "",
    `- Build: ${id.build.state}${id.build.reason ? ` — ${id.build.reason}` : ""}`,
    `- Deployment: ${id.deployment.state} — ${id.deployment.reason}`,
    `- Gates: ${id.gates.summary ? `${id.gates.summary.passed} passed, ${id.gates.summary.failed} failed, ${id.gates.summary.notRun} not run, ${id.gates.summary.notSelected} not selected; ran on ${id.gates.environment.kind}${id.gates.matchesPacketCandidate ? " for this exact candidate" : " — NOT for this exact clean candidate"}` : id.gates.reason}`,
    `- Seed packs: ${id.inventories.seedPacks.count}; draft supplements pending review: ${id.inventories.draftSupplements.count} (${id.inventories.draftSupplements.activities} activities)`,
    `- Banks: placement v1 ${id.inventories.banks.placementV1?.items ?? "?"} items, v2 ${id.inventories.banks.placementV2?.items ?? "?"} items; v3 ${id.inventories.banks.v3?.status ?? "?"} (${id.inventories.banks.v3?.reviewer ?? "?"}), accepted for import: ${id.inventories.banks.v3ReviewHandoff?.totals?.byDecision?.accepted ?? "n/a"}`,
    "",
    "## 2. Coverage",
    "",
    t(["Count", "Value"], [
      ["Pre-K–12 objectives", String(c.denominator.prek12Objectives)],
      ["Structural curriculum coverage", `${c.counts.structuralCurriculumCoverage.complete} / ${c.counts.structuralCurriculumCoverage.of}`],
      ["Reviewed planner coverage", `${c.counts.reviewedPlannerCoverage.complete} / ${c.counts.reviewedPlannerCoverage.of}`],
      ["Executed qualifying journeys", String(c.counts.executedQualifyingJourneys)],
      ["Remaining objectives", String(c.remaining.objectives)],
    ]),
    "",
    c.delta ? `Against the base: reviewed planner coverage ${c.delta.baseline.totals.reviewedPlannerComplete} → ${c.delta.after.reviewedPlannerComplete}; structural ${c.delta.baseline.totals.structuralComplete} → ${c.delta.after.structuralComplete}; ${c.delta.newlyComplete.length} newly complete, ${c.delta.regressed.length} regressed.` : "",
    "",
    t(["Sequence row", "Status", "Reviewed loops", "Next requirement"], c.scopeMatrix.sequenceRows.map((r) => [`\`${r.id}\``, r.status, `${r.reviewedPlannerComplete}/${r.objectives}`, String(r.next ?? "—").replace(/\|/g, "\\|")])),
    "",
    `Qualified rows: ${c.scopeMatrix.qualifiedRows.length}.`,
    "",
    "## 3. Traces",
    "",
    packet.traces.receipts.length ? t(["Receipt", "Evidence class", "Recorded at", "Clean tree", "Runtime code changed since"], packet.traces.receipts.map((r) => [`\`${r.path}\``, String(r.evidenceClass), r.recordedAtSha ? `\`${String(r.recordedAtSha).slice(0, 9)}\`${r.matchesCandidate ? " (this candidate)" : ""}` : "unknown", r.recordedOnCleanTree === null ? "unknown" : r.recordedOnCleanTree ? "yes" : "no", r.runtimeCodeChangedSince === null ? "unknown" : r.runtimeCodeChangedSince ? "yes" : "no"])) : "No journey receipts are present.",
    "",
    packet.traces.receiptNote,
    "",
    `Device and accessibility: ${packet.traces.deviceAndAccessibility.state} — ${packet.traces.deviceAndAccessibility.reason}.`,
    "",
    "## 4. Operations",
    "",
    `Runbook: ${packet.operations.runbook ? `\`${packet.operations.runbook}\`` : "missing"}. Data changes: ${packet.operations.dataChanges.note}`,
    "",
    t(["Row", "Status", "Owner", "Open requirements"], packet.operations.blockers.map((b) => [`\`${b.row}\``, b.status, String(b.owner).replace(/\|/g, "\\|"), String(b.open.length)])),
    "",
    "## 5. Claims",
    "",
    t(["Claim", "State", "Decision"], packet.claims.map((x) => [`\`${x.claim}\``, x.state, x.decision.replace(/\|/g, "\\|")])),
    "",
  ];
  return L.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === "verify") {
    const packet = JSON.parse(readFileSync(resolve(args[1]), "utf8"));
    const problems = [];
    if (packet.schema !== PACKET_SCHEMA) problems.push(`schema is ${packet.schema}`);
    if (sealOf(packet) !== packet.seal?.digest) problems.push("seal does not match the packet body");
    for (const f of packet.files ?? []) {
      if (!exists(f.path)) problems.push(`${f.path}: missing`);
      else if (sha256(readFileSync(rel(f.path))) !== f.sha256) problems.push(`${f.path}: content differs from the packet (the checkout is not the packet's candidate)`);
    }
    if (problems.length) { for (const p of problems) console.error(`✗ ${p}`); process.exit(1); }
    console.log(`✓ packet for ${packet.identity.candidate.sha} verifies (${packet.files.length} cited files match; seal ${packet.seal.digest.slice(0, 16)}…)`);
    return;
  }
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const out = flag("--out");
  if (!out) { console.error("usage: adaptive-evidence-packet.mjs --out <dir> [--gates <gate-results.json>] | verify <packet.json>"); process.exit(2); }
  const { packet, matrix } = buildPacket({ gatesPath: flag("--gates") });
  const dir = resolve(out);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "adaptive-release-evidence-packet.json"), `${JSON.stringify(packet, null, 1)}\n`);
  writeFileSync(join(dir, "adaptive-release-evidence-packet.md"), renderPacketMarkdown(packet));
  writeFileSync(join(dir, "adaptive-learning-scope-matrix.candidate.json"), `${JSON.stringify(matrix, null, 1)}\n`);
  writeFileSync(join(dir, "adaptive-learning-scope-matrix.candidate.md"), renderMarkdown(matrix));
  console.log(`packet for ${packet.identity.candidate.sha}${packet.identity.candidate.dirtyWorkingTree ? " (dirty: not final)" : ""} → ${out} · seal ${packet.seal.digest.slice(0, 16)}…`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
