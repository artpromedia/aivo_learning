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

    // D13-R3-1: separately list controls declaring a height under the floor
    // and report unmeasured dimensions (widths/heights omitted from RN style props)
    // as "not measured", never as target-size failures.
    const heightUnderFloorByControl = new Map();
    let cellsWithUnmeasuredWidth = 0;
    let cellsWithUnmeasuredHeight = 0;
    for (const cell of results.cells ?? []) {
      const seenInCell = new Set();
      for (const entry of cell.declaredHeightUnderFloor ?? []) {
        const key = `${entry.label}|${entry.testID ?? ""}|${entry.height}`;
        if (!heightUnderFloorByControl.has(key)) {
          heightUnderFloorByControl.set(key, {
            label: entry.label,
            testID: entry.testID ?? null,
            declaredHeightPx: entry.height,
            cells: 0,
          });
        }
        if (!seenInCell.has(key)) {
          heightUnderFloorByControl.get(key).cells += 1;
          seenInCell.add(key);
        }
      }
      const unmeasured = cell.unmeasuredControls ?? [];
      if (unmeasured.some((u) => u.width === "not measured")) cellsWithUnmeasuredWidth += 1;
      if (unmeasured.some((u) => u.height === "not measured")) cellsWithUnmeasuredHeight += 1;
    }
    const declaredHeightUnderFloorSummary = [...heightUnderFloorByControl.values()].sort(
      (a, b) => b.cells - a.cells || a.declaredHeightPx - b.declaredHeightPx || a.label.localeCompare(b.label),
    );
    const unmeasuredSummary = {
      note: "RN test renderer reads style props, not Yoga layout. Widths and heights not declared as numbers in style props are reported as 'not measured' and never counted as target-size failures.",
      cellsWithUnmeasuredWidth,
      cellsWithUnmeasuredHeight,
    };

    writeFileSync(
      outPath,
      JSON.stringify(
        {
          ...results,
          declaredHeightUnderFloorSummary,
          unmeasuredSummary,
        },
        null,
        2,
      ),
      "utf8",
    );

    console.log(summary);
    console.log("### Controls declaring height under the floor (style props)\n");
    if (declaredHeightUnderFloorSummary.length === 0) {
      console.log("None.\n");
    } else {
      console.log("| Control | testID | Declared height (px) | Cells |");
      console.log("| --- | --- | --- | --- |");
      for (const row of declaredHeightUnderFloorSummary.slice(0, 40)) {
        console.log(`| ${row.label} | ${row.testID ?? "—"} | ${row.declaredHeightPx} | ${row.cells} |`);
      }
      if (declaredHeightUnderFloorSummary.length > 40) {
        console.log(`\n(${declaredHeightUnderFloorSummary.length - 40} more distinct controls in ${outPath})`);
      }
      console.log("");
    }
    console.log(
      `### Unmeasured style dimensions (reported as "not measured", not failures)\n- Cells with unmeasured control width: ${cellsWithUnmeasuredWidth} / ${results.cells.length}\n- Cells with unmeasured control height: ${cellsWithUnmeasuredHeight} / ${results.cells.length}\n`,
    );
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
