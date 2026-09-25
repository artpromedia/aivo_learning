/**
 * Operator CLI: inventory an assessment bank against the four-area Discovery
 * coverage blueprint (implementation contract §6).
 *
 * Reads ONLY assessment_bank_versions / assessment_bank_items — no learner,
 * session or profile record (bankInventoryReport, src/services/bank-inventory.ts).
 * Staff-only: run it with operator database credentials; it writes nothing.
 *
 * Usage (from the repo root):
 *   DATABASE_URL=postgres://… pnpm assessment:bank:inventory [--json] [--bank <id>] [--version <v>]
 *   pnpm assessment:bank:inventory --file packages/item-bank/data/assessment-bank-v2.json [--json]
 *
 *   --json            machine-readable report (default: text)
 *   --bank <id>       bank id (default baseline-core)
 *   --version <v>     inspect this version (default: the production-rule winner)
 *   --file <bank.json> inventory a bank JSON offline (no database)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { bankInventoryFromFile, bankInventoryReport, renderBankInventory } from "../src/services/bank-inventory.js";

interface CliArgs {
  json: boolean;
  bank?: string;
  version?: string;
  file?: string;
}

function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--") continue;
    else if (a === "--json") args.json = true;
    else if (a === "--bank") args.bank = value();
    else if (a === "--version") args.version = value();
    else if (a === "--file") args.file = value();
    else throw new Error(`unknown argument ${a} (usage: [--json] [--bank <id>] [--version <v>] [--file <bank.json>])`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let report;
  if (args.file) {
    // pnpm runs this from services/assessment-svc; resolve a relative --file
    // against the directory the operator invoked pnpm from.
    const file = path.resolve(process.env.INIT_CWD ?? process.cwd(), args.file);
    const bank = JSON.parse(readFileSync(file, "utf8"));
    if (args.bank && args.bank !== bank.bankId) throw new Error(`--bank ${args.bank} does not match ${file} (${bank.bankId})`);
    if (args.version && args.version !== bank.version) {
      throw new Error(`--version ${args.version} does not match ${file} (${bank.version})`);
    }
    report = bankInventoryFromFile(bank, path.relative(process.env.INIT_CWD ?? process.cwd(), file));
  } else {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required (or pass --file <bank.json> for an offline inventory)");
    const { createDb } = await import("@aivo/db");
    const db = createDb(url, { max: 1 });
    try {
      report = await bankInventoryReport(db, { bankId: args.bank, version: args.version });
    } finally {
      await (db as any).$client?.end?.();
    }
  }
  process.stdout.write(args.json ? `${JSON.stringify(report, null, 2)}\n` : `${renderBankInventory(report)}\n`);
}

main().catch((err) => {
  console.error(`bank-inventory: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
