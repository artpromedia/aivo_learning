#!/usr/bin/env node
/**
 * D13-R3: Mobile runner for the D13 render matrix.
 *
 * Realizes all contract fixture lessons from
 * packages/lesson-shell/fixtures/generated-activity-contract.json, runs the
 * React Native render-matrix harness across every (surface, presentation,
 * activity, register, viewport) cell (1,472 cells), writes judge-compatible
 * JSON (`{ schemaVersion: 1, tier: "mobile", cells }`), and prints the
 * verdict from scripts/ci/render-matrix.mjs's judgeResults/renderSummary.
 *
 * Usage:
 *   node apps/mobile/scripts/run-render-matrix.mjs [--out <results.json>] [--judge]
 *
 * By default exits 0 when every expected mobile cell is measured (0 missing,
 * 0 unexpected) and reports all failing cells honestly; pass `--judge` to also
 * fail on any cell failure not covered by scripts/ci/render-matrix/open-cells.json.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { realizeRenderMatrixFixtures } from "./render-matrix/realize-fixtures.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(HERE, "..");
const REPO_ROOT = path.resolve(MOBILE_ROOT, "..", "..");

function parseArgs(argv) {
  const outIdx = argv.indexOf("--out");
  return {
    outPath:
      outIdx >= 0 && argv[outIdx + 1]
        ? path.resolve(argv[outIdx + 1])
        : path.join(os.tmpdir(), "aivo-mobile-render-matrix-results.json"),
    enforceJudge: argv.includes("--judge"),
  };
}

async function main() {
  const { outPath, enforceJudge } = parseArgs(process.argv.slice(2));
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "aivo-rm-mobile-"));
  const fixturesPath = path.join(tmpDir, "fixtures.json");

  try {
    const fixtures = await realizeRenderMatrixFixtures(REPO_ROOT);
    if (fixtures.problems.length > 0) {
      console.error("Failed to realize contract fixtures:", fixtures.problems);
      process.exitCode = 1;
      return;
    }
    writeFileSync(fixturesPath, JSON.stringify(fixtures), "utf8");

    const jestBin = path.join(MOBILE_ROOT, "node_modules", ".bin", "jest");
    const run = spawnSync(
      jestBin,
      [
        "--config",
        "jest.config.cjs",
        "--runInBand",
        "--testMatch",
        "<rootDir>/scripts/render-matrix/mobile-render-matrix.runner.test.tsx",
      ],
      {
        cwd: MOBILE_ROOT,
        stdio: "inherit",
        env: {
          ...process.env,
          RENDER_MATRIX_FIXTURES: fixturesPath,
          RENDER_MATRIX_OUT: outPath,
        },
      },
    );
    if (run.status !== 0) {
      process.exitCode = run.status ?? 1;
      return;
    }

    const renderMatrixMod = await import(
      pathToFileURL(path.join(REPO_ROOT, "scripts/ci/render-matrix.mjs")).href
    );
    const results = JSON.parse(readFileSync(outPath, "utf8"));
    const matrix = JSON.parse(
      readFileSync(path.join(REPO_ROOT, "scripts/ci/render-matrix/matrix.json"), "utf8"),
    );
    const contract = JSON.parse(
      readFileSync(path.join(REPO_ROOT, matrix.contractFixture), "utf8"),
    );
    const ledger = JSON.parse(
      readFileSync(path.join(REPO_ROOT, "scripts/ci/render-matrix/open-cells.json"), "utf8"),
    );

    const verdict = renderMatrixMod.judgeResults({
      results,
      matrix,
      contract,
      entries: ledger.entries ?? [],
      tier: "mobile",
    });
    const summary = renderMatrixMod.renderSummary({
      verdict,
      expired: [],
      expiringSoon: [],
    });
    console.log(summary);
    console.log(`Mobile render-matrix results written to ${outPath}`);

    const incomplete = verdict.missing.length > 0 || verdict.unexpected.length > 0;
    if (incomplete || (enforceJudge && verdict.fresh.length > 0)) {
      process.exitCode = 1;
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
