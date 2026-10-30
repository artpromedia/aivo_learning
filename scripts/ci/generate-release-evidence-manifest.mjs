#!/usr/bin/env node
// =============================================================================
// generate-release-evidence-manifest.mjs                     (B09 / BR01–BR13)
// -----------------------------------------------------------------------------
// Assembles the release evidence manifest for the CURRENT integrated checkout:
// what is actually proven, what is merely configured, and what is BLOCKED.
// Fail-closed by construction: a section whose evidence cannot be read is
// recorded as blocked/unavailable and the overall verdict is "blocked" unless
// EVERY required section is evidence-backed. Ordinary CI success, fixtures or
// an enqueue acknowledgement can never flip a section to evidence.
//
// Sections:
//   integration    git SHA + dirty flag of the tree the manifest describes.
//   migrations     latest journal tag and whether its down migration exists.
//   corpus         the live-eval corpus/prompt identity from the SAME python
//                  CLI the scorecard verifier spawns (corpus.py --json).
//   certification  the sealed post-image scorecard, ONLY if a real one is
//                  supplied via --scorecard <path> (executionMode must be
//                  post-image-http); otherwise state=blocked with the reason.
//   coverage       the tutor×subject×grade matrix produced by the planner's
//                  own resolver (--coverage <path>, from
//                  services/tutor-svc/src/tools/coverage-matrix-cli.ts);
//                  gap counts are copied verbatim — unresolvable cells stay
//                  visible, never dropped.
//
// Usage:
//   node scripts/ci/generate-release-evidence-manifest.mjs \
//     [--scorecard path/to/agent-eval-scorecard.json] \
//     [--coverage path/to/coverage-matrix.json] \
//     [--out path/to/manifest.json]
// =============================================================================

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

export function integrationSection() {
  const sha = git(["rev-parse", "HEAD"]);
  const dirty = git(["status", "--porcelain"]) !== "";
  if (!sha) return { state: "blocked", reason: "git SHA unavailable" };
  return { state: "evidence", sha, dirtyWorkingTree: dirty };
}

export function migrationsSection() {
  try {
    const journal = JSON.parse(
      readFileSync(join(repoRoot, "packages/db/drizzle/meta/_journal.json"), "utf8"),
    );
    const entries = journal.entries ?? [];
    const latest = entries[entries.length - 1];
    if (!latest?.tag) return { state: "blocked", reason: "journal has no entries" };
    const downPath = join(repoRoot, "packages/db/drizzle/down", `${latest.tag}.down.sql`);
    return {
      state: "evidence",
      latestTag: latest.tag,
      journalCount: entries.length,
      latestDownMigrationPresent: existsSync(downPath),
    };
  } catch (err) {
    return { state: "blocked", reason: `journal unreadable: ${err.message}` };
  }
}

export function corpusSection() {
  const cli = join(repoRoot, "services/ai-svc/tests/agent_quality_eval/corpus.py");
  const run = spawnSync("python3", [cli, "--json"], { cwd: repoRoot, encoding: "utf8" });
  if (run.status !== 0) {
    return { state: "blocked", reason: `corpus CLI failed: ${(run.stderr || "").slice(0, 200)}` };
  }
  try {
    const parsed = JSON.parse(run.stdout);
    return {
      state: "evidence",
      corpusSha256: parsed.corpusSha256,
      scenarioSha256: parsed.scenarioSha256,
      orchestratorSha256: parsed.orchestratorSha256,
      promptVersions: parsed.promptVersions,
      evalTutors: parsed.evalTutors,
      passThreshold: parsed.passThreshold,
    };
  } catch {
    return { state: "blocked", reason: "corpus CLI emitted unparseable JSON" };
  }
}

export function certificationSection(scorecardPath) {
  if (!scorecardPath) {
    return {
      state: "blocked",
      reason:
        "no sealed post-image scorecard supplied (--scorecard). A completed real certification run " +
        "(live owned tutor/reasoner turn through the candidate image) is a prerequisite; ordinary CI " +
        "success is not a substitute.",
    };
  }
  let scorecard;
  try {
    scorecard = JSON.parse(readFileSync(resolve(scorecardPath), "utf8"));
  } catch (err) {
    return { state: "blocked", reason: `scorecard unreadable: ${err.message}` };
  }
  if (scorecard.executionMode !== "post-image-http") {
    return {
      state: "blocked",
      reason: `scorecard executionMode="${scorecard.executionMode ?? ""}" — certification requires post-image-http`,
    };
  }
  return {
    state: "evidence",
    executionMode: scorecard.executionMode,
    servedModel: scorecard.servedModel ?? scorecard.providerModel ?? null,
    imageDigest: scorecard.imageDigest ?? scorecard.agentImageDigest ?? null,
    corpusSha256: scorecard.corpusSha256 ?? null,
    // The manifest never re-verdicts a scorecard: the sealer/verifier chain
    // (verify-agent-scorecard.mjs) owns that. It records what was sealed.
    verdict: scorecard.verdict ?? scorecard.passed ?? null,
  };
}

export function coverageSection(coveragePath) {
  if (!coveragePath) {
    return {
      state: "blocked",
      reason:
        "no coverage matrix supplied (--coverage). Generate it with the planner's own resolver: " +
        "tsx services/tutor-svc/src/tools/coverage-matrix-cli.ts (DATABASE_URL set for the CMS catalog).",
    };
  }
  let matrix;
  try {
    matrix = JSON.parse(readFileSync(resolve(coveragePath), "utf8"));
  } catch (err) {
    return { state: "blocked", reason: `coverage matrix unreadable: ${err.message}` };
  }
  if (!matrix.summary || typeof matrix.summary.total !== "number") {
    return { state: "blocked", reason: "coverage matrix has no summary" };
  }
  // A seeds-only run is NOT the production coverage answer.
  if (!matrix.includesCmsCatalog) {
    return {
      state: "blocked",
      reason: "coverage matrix was generated without the published CMS catalog (seeds only)",
      summary: matrix.summary,
    };
  }
  return {
    state: "evidence",
    generatedAt: matrix.generatedAt,
    summary: matrix.summary,
    // Promised-cell admission: every cell must be covered or EXPLICITLY
    // unavailable. Unresolvable/starter-only counts are the open gap.
    openGapCells: matrix.summary.unresolvable + matrix.summary.starter_only,
  };
}

export function buildManifest(opts = {}) {
  const sections = {
    integration: integrationSection(),
    migrations: migrationsSection(),
    corpus: corpusSection(),
    certification: certificationSection(opts.scorecard ?? null),
    coverage: coverageSection(opts.coverage ?? null),
  };
  const blocked = Object.entries(sections)
    .filter(([, s]) => s.state !== "evidence")
    .map(([name, s]) => ({ section: name, reason: s.reason ?? "no evidence" }));
  const coverageGaps =
    sections.coverage.state === "evidence" && sections.coverage.openGapCells > 0
      ? [{ section: "coverage", reason: `${sections.coverage.openGapCells} promised cells lack objective coverage` }]
      : [];
  const allBlockers = [...blocked, ...coverageGaps];
  return {
    schema: "aivo.release-evidence-manifest/v1",
    generatedAt: new Date().toISOString(),
    sections,
    blockers: allBlockers,
    // Scoped release admission: the verdict is "blocked" while ANY section
    // lacks evidence or any promised cell is uncovered. There is no override
    // flag in this generator, on purpose.
    verdict: allBlockers.length === 0 ? "evidence_complete" : "blocked",
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const manifest = buildManifest({ scorecard: arg("scorecard"), coverage: arg("coverage") });
  const json = JSON.stringify(manifest, null, 2);
  const out = arg("out");
  if (out) {
    writeFileSync(resolve(out), `${json}\n`);
    console.error(`release evidence manifest written to ${out}`);
  } else {
    console.log(json);
  }
  console.error(
    `verdict=${manifest.verdict} blockers=${manifest.blockers.length}` +
      (manifest.blockers.length ? ` (${manifest.blockers.map((b) => b.section).join(", ")})` : ""),
  );
  process.exit(0);
}
