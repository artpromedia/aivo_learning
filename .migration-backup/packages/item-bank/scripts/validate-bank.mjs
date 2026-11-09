#!/usr/bin/env node
/**
 * Item-bank validator CLI — the CI bank gate (`pnpm assessment:bank:validate`).
 *
 * The rules live in validate-bank-lib.mjs (see its header). This entry runs
 * them UNCONDITIONALLY: it exports nothing and has no "am I the main module?"
 * guard, so no invocation path (a symlinked checkout, a relative or
 * differently-cased path) can skip validation and exit 0.
 *
 * Usage:
 *   node packages/item-bank/scripts/validate-bank.mjs <bank.json>
 */
import fs from "node:fs";
import { BLUEPRINT_VERSION, validateBank } from "./validate-bank-lib.mjs";

const file = process.argv[2];
if (!file) {
  console.error("usage: validate-bank.mjs <bank.json>");
  process.exit(1);
}
const bank = JSON.parse(fs.readFileSync(file, "utf8"));
const { errors, warnings, pending } = validateBank(bank);
if (errors.length > 0) {
  console.error(`FAIL: ${errors.length} problem(s) in ${file}\n`);
  for (const e of errors.slice(0, 40)) console.error(`  - ${e}`);
  if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`);
  process.exit(1);
}
const approved = bank.items.length - pending;
console.log(
  `OK: ${bank.items.length} items (${approved} approved, ${pending} pending human review), ` +
    `all K-12 coverage floors met, keys/balance/ladder valid.`,
);
if (warnings.length > 0) {
  console.log(`Coverage blueprint ${BLUEPRINT_VERSION} gaps (explicit states at serving time, not failures):`);
  for (const w of warnings) console.log(`  WARN ${w}`);
}
