/**
 * BX02 item 6 — `pnpm assessment:bank:review`: promote REVIEWED candidate
 * items into a draft bank version. The gate an item must pass:
 *
 *   - its candidate file was written by generate-bank-candidates.ts;
 *   - the promoting reviewer passes `--reviewed-by <email>` with a real
 *     production identity (no example/test/local domains — the same rule the
 *     content-pack floor applies to attestations);
 *   - every promoted item is explicitly approved (`--approve <itemKey,...>`
 *     or `--approve-all` after review); anything still pending is REFUSED.
 *
 * Output: `packages/item-bank/data/assessment-bank-<version>-draft.json` —
 * a bank file for the STANDARD import path (`pnpm assessment:bank:import`),
 * whose guard, review-state computation and freeze rules remain the only way
 * content reaches a serving bank. Nothing here touches the frozen v2 bank,
 * and `AIVO_BASELINE_ITEM_MODE=reviewed_bank` is untouched.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const CANDIDATES_DIR = resolve(REPO_ROOT, "packages/item-bank/data/candidates");

const FORBIDDEN_REVIEWER_DOMAINS = /@(example\.(com|org|net)|.*\.(local|test|invalid|example))$/i;

function parseArgs(argv: string[]): {
  reviewedBy: string | null;
  approve: Set<string>;
  approveAll: boolean;
  version: string;
} {
  let reviewedBy: string | null = null;
  const approve = new Set<string>();
  let approveAll = false;
  let version = "v2.1.0";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--reviewed-by") reviewedBy = argv[++i]!;
    if (argv[i] === "--approve") for (const k of argv[++i]!.split(",")) approve.add(k.trim());
    if (argv[i] === "--approve-all") approveAll = true;
    if (argv[i] === "--version") version = argv[++i]!;
  }
  return { reviewedBy, approve, approveAll, version };
}

function main(): void {
  const { reviewedBy, approve, approveAll, version } = parseArgs(process.argv.slice(2));
  if (!reviewedBy || !reviewedBy.includes("@") || FORBIDDEN_REVIEWER_DOMAINS.test(reviewedBy)) {
    console.error(
      "refusing: --reviewed-by must be the promoting reviewer's REAL identity (an email outside example/test/local domains). " +
        "Promotion is an authenticated review act, not a build step.",
    );
    process.exit(1);
  }
  let files: string[] = [];
  try {
    files = readdirSync(CANDIDATES_DIR).filter((f) => f.endsWith(".json"));
  } catch {
    console.error(`no candidates directory at ${CANDIDATES_DIR}; run generate-bank-candidates first`);
    process.exit(1);
  }
  if (files.length === 0) {
    console.error("no candidate files to review");
    process.exit(1);
  }

  const promoted: Array<Record<string, unknown>> = [];
  const refused: Array<{ itemKey: string; reason: string }> = [];
  const now = new Date().toISOString();
  for (const f of files) {
    const doc = JSON.parse(readFileSync(resolve(CANDIDATES_DIR, f), "utf8")) as {
      items?: Array<Record<string, unknown> & { itemKey: string; review?: { status?: string } }>;
    };
    for (const item of doc.items ?? []) {
      const wanted = approveAll || approve.has(item.itemKey);
      if (!wanted) {
        refused.push({ itemKey: item.itemKey, reason: "not_approved_by_reviewer" });
        continue;
      }
      // The reviewer's approval is recorded ON the item; a pending item can
      // never slip through to the import guard as approved.
      promoted.push({
        ...item,
        review: {
          status: "approved",
          authoredBy: (item.review as Record<string, unknown> | undefined)?.authoredBy ?? "unknown",
          reviewedBy,
          reviewedAt: now,
          rationale: "BX02 candidate review promotion",
        },
      });
    }
  }
  if (promoted.length === 0) {
    console.error(
      `nothing promoted (${refused.length} item(s) not approved). Approve explicitly with --approve <itemKey,...> after reviewing each item.`,
    );
    process.exit(2);
  }

  const out = resolve(REPO_ROOT, `packages/item-bank/data/assessment-bank-${version}-draft.json`);
  writeFileSync(
    out,
    JSON.stringify(
      {
        bankId: "baseline-core",
        version: `${version}-draft`,
        reviewedBy,
        reviewedAt: now,
        contentReview: {
          status: "pending_review",
          policy:
            "DRAFT from the BX02 candidate pipeline: items carry per-item reviewer approval; the bank-level review, " +
            "calibration targets and freeze happen through the standard import path before any serving.",
        },
        calibration: { method: "authored_provisional", note: "assign authored b-values at review; candidates ship uncalibrated" },
        items: promoted,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify({ promoted: promoted.length, refused: refused.length, out, next: "pnpm assessment:bank:validate && pnpm assessment:bank:import (new version; the frozen v2 bank is untouched)" }, null, 2),
  );
}

main();
