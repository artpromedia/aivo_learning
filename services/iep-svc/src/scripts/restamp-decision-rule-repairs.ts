/** One-off: `DATABASE_URL=... npx tsx src/scripts/restamp-decision-rule-repairs.ts` after migration 0478. */
import { createDb } from "@aivo/db";
import { restampDecisionRuleRepairs } from "../lib/restamp-rule-repairs.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const db = createDb(url);
const result = await restampDecisionRuleRepairs(db);
console.log(JSON.stringify({ restamped: result.restamped.length, skippedNotDraft: result.skippedNotDraft.length }));
await (db as any).$client?.end?.({ timeout: 5 });
