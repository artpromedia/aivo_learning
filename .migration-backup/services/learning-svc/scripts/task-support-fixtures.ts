/**
 * pnpm --filter @aivo/learning-svc task-support:fixtures
 *
 * Regenerates the task-support@v1 handoff fixtures and coverage matrix
 * from the real contracts (policy table, content set, projection, scorer).
 * tests/task-support-coverage.test.ts fails when the checked-in copy drifts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCoverageMatrix, buildHandoffFixtures, coverageMarkdown } from "../src/services/task-support/coverage.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const out = join(root, "docs", "learning-experience", "task-support");
mkdirSync(join(out, "fixtures"), { recursive: true });
const matrix = buildCoverageMatrix();
writeFileSync(join(out, "coverage-matrix.json"), `${JSON.stringify(matrix, null, 2)}\n`);
writeFileSync(join(out, "coverage-matrix.md"), coverageMarkdown(matrix));
for (const [name, value] of Object.entries(buildHandoffFixtures())) {
  writeFileSync(join(out, "fixtures", `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
}
console.log(`[task-support:fixtures] wrote coverage matrix + ${Object.keys(buildHandoffFixtures()).length} fixtures to ${out}`);
