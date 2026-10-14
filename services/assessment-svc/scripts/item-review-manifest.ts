import { readFileSync } from "node:fs";
import path from "node:path";
import { ALL_SUBJECT_IDS } from "../../../packages/billing-entitlements/src/subjects.js";
import { itemReviewManifest } from "../src/services/item-review-manifest.js";

const file = process.argv[2];
if (!file)
  throw new Error("Usage: tsx scripts/item-review-manifest.ts <bank.json>");
const bank = JSON.parse(
  readFileSync(
    path.resolve(process.env.INIT_CWD ?? process.cwd(), file),
    "utf8",
  ),
);
process.stdout.write(
  `${JSON.stringify(itemReviewManifest(bank, ALL_SUBJECT_IDS), null, 2)}\n`,
);
