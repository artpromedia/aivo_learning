/**
 * Operator CLI: which grades can the approved production bank measure a
 * baseline for? (onboarding decision 5, docs/onboarding/dob-grade-design.md
 * section 6). Prints a table for PreK, K and 1-12 and writes the markdown
 * report to docs/onboarding/baseline-coverage.md.
 *
 * Offline: reads the checked-in bank files and the sharded v3 bank under
 * packages/item-bank/data/ and picks the bank the production serving rule
 * would serve from them. It reads no database and no learner record. For a
 * deployed database, ask assessment-svc's internal bank-coverage route.
 *
 * Usage (from the repo root):
 *   pnpm assessment:baseline:coverage            print + write the report
 *   pnpm assessment:baseline:coverage --check    exit 1 when the report is out of date
 *   pnpm assessment:baseline:coverage --json     print the report as JSON (writes nothing)
 *   ... --out <path>                             write somewhere else
 *   ... --file <bank.json> [--file …]            judge these bank files instead
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BANK_V3_DIR, readBankV3 } from "../../../scripts/curriculum/item-bank-v3.mjs";
import {
  buildBaselineCoverageReport,
  renderBaselineCoverageMarkdown,
  renderBaselineCoverageText,
} from "../src/services/baseline-coverage-report.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DEFAULT_OUT = "docs/onboarding/baseline-coverage.md";
const BANK_DIR = "packages/item-bank/data";

interface CliArgs {
  check: boolean;
  json: boolean;
  out: string;
  files: string[];
}

function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = { check: false, json: false, out: DEFAULT_OUT, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--") continue;
    else if (a === "--check") args.check = true;
    else if (a === "--json") args.json = true;
    else if (a === "--out") args.out = value();
    else if (a === "--file") args.files.push(value());
    else throw new Error(`unknown argument ${a} (usage: [--check] [--json] [--out <path>] [--file <bank.json>]…)`);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  // pnpm runs this from services/assessment-svc; relative paths are the
  // operator's (INIT_CWD), defaults are the repo's.
  const cwd = process.env.INIT_CWD ?? process.cwd();
  const bankPaths =
    args.files.length > 0
      ? args.files.map((f) => path.resolve(cwd, f))
      : readdirSync(path.join(repoRoot, BANK_DIR))
          .filter((f) => /^assessment-bank-.*\.json$/.test(f))
          .sort()
          .map((f) => path.join(repoRoot, BANK_DIR, f));
  if (bankPaths.length === 0) throw new Error(`no bank files found in ${BANK_DIR}`);
  const files = bankPaths.map((p) => ({ path: path.relative(repoRoot, p), raw: readFileSync(p, "utf8") }));
  if (args.files.length === 0) {
    const bank = readBankV3(repoRoot);
    if (bank) files.push({ path: BANK_V3_DIR, raw: `${JSON.stringify(bank, null, 2)}\n` });
  }
  const report = buildBaselineCoverageReport(files);

  if (args.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }
  const markdown = renderBaselineCoverageMarkdown(report);
  const outPath = path.isAbsolute(args.out) ? args.out : path.join(args.out === DEFAULT_OUT ? repoRoot : cwd, args.out);
  if (args.check) {
    const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : null;
    if (current !== markdown) {
      console.error(`baseline-coverage: ${path.relative(repoRoot, outPath)} is out of date; run pnpm assessment:baseline:coverage`);
      process.exit(1);
    }
    process.stdout.write(`baseline-coverage: ${path.relative(repoRoot, outPath)} is current\n`);
    return;
  }
  process.stdout.write(renderBaselineCoverageText(report));
  writeFileSync(outPath, markdown);
  process.stdout.write(`wrote ${path.relative(repoRoot, outPath)}\n`);
}

try {
  main();
} catch (err) {
  console.error(`baseline-coverage: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
