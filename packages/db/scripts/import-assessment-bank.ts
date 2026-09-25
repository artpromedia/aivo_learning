#!/usr/bin/env tsx
/**
 * Import a curriculum-reviewed assessment bank into the DB and freeze the
 * version. A frozen version is immutable; an identical re-import is a no-op.
 * Reviewed Speech / SEL content is imported with its `measure`,
 * `response_modes`, `content_language` and `rubric` (migration 0297); an item
 * the tables cannot hold faithfully — or an academic item relabelled as
 * Speech — is refused before any write (lib/assessment-bank-import-guard.mjs).
 *
 * Usage (from packages/db):
 *   DATABASE_URL=... tsx scripts/import-assessment-bank.ts \
 *     ../item-bank/data/assessment-bank-v1.json
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";

import {
  assessmentBankItems,
  assessmentBankVersions,
  createDb,
  type Database,
} from "../src/index.js";
import {
  assertImportableBank,
  discoveryColumns,
  discoveryHashMaterial,
} from "./lib/assessment-bank-import-guard.mjs";

interface BankItem {
  itemKey: string;
  /** Per-item calibration claim; overrides the bank-level method (v2 banks
   * mix field-calibrated v1 anchors with authored_provisional new items). */
  calibrationMethod?: string;
  /** Review provenance: {status: "approved"|"pending_human_review", ...}. */
  review?: { status?: string };
  subject: string;
  skillId: string;
  gradeBand?: string;
  standardCode?: string;
  surface?: string;
  prompt: string;
  choices: unknown;
  answerKey: string;
  hints?: unknown[];
  modalities?: unknown[];
  lightReading?: boolean;
  irt: { a: number; b: number; c?: number };
  calibrationSampleSize?: number;
  /** Four-area Discovery fields (migration 0297); absent = not recorded. */
  measure?: string;
  response_modes?: string[];
  content_language?: string;
  rubric?: Record<string, unknown>;
}

interface AssessmentBank {
  bankId: string;
  version: string;
  reviewedBy: string;
  reviewedAt: string | null;
  contentReview?: { status?: string };
  notes?: string;
  calibration?: {
    method?: string;
    runId?: string;
    calibratedAt?: string;
  };
  items: BankItem[];
}

function contentHashOf(bank: AssessmentBank): string {
  const items = [...bank.items]
    .sort((left, right) => left.itemKey.localeCompare(right.itemKey))
    .map((item) => ({
      itemKey: item.itemKey,
      subject: item.subject,
      skillId: item.skillId,
      prompt: item.prompt,
      choices: item.choices,
      answerKey: item.answerKey,
      irt: item.irt,
      // Only the 0297 fields the item carries: v1 / v2 hash exactly as before.
      ...discoveryHashMaterial(item),
    }));
  const material = JSON.stringify({ bankId: bank.bankId, version: bank.version, items });
  return `sha256:${createHash("sha256").update(material).digest("hex")}`;
}

async function insertItems(db: Database, bankVersionId: string, bank: AssessmentBank) {
  const calibration = bank.calibration ?? {};
  for (const item of bank.items) {
    await db.insert(assessmentBankItems).values({
      bankVersionId,
      itemKey: item.itemKey,
      subject: item.subject,
      skillId: item.skillId,
      gradeBand: item.gradeBand ?? null,
      standardCode: item.standardCode ?? null,
      surface: item.surface ?? "multiple_choice",
      prompt: item.prompt,
      choices: item.choices,
      answerKey: item.answerKey,
      hints: item.hints ?? [],
      modalities: item.modalities ?? [],
      lightReading: Boolean(item.lightReading),
      irtA: item.irt.a,
      irtB: item.irt.b,
      irtC: item.irt.c ?? 0,
      calibrationMethod: item.calibrationMethod ?? calibration.method ?? "authored",
      calibrationSampleSize: item.calibrationSampleSize ?? 0,
      calibrationRunId: calibration.runId ?? null,
      calibratedAt: calibration.calibratedAt ? new Date(calibration.calibratedAt) : null,
      ...discoveryColumns(item),
    });
  }
}

/**
 * Review gate (AIVO-P0-06 follow-through): the version's review_state is
 * COMPUTED from the items — a bank cannot claim more review than its items
 * carry. An item WITHOUT a per-item review block inherits the bank-level
 * claim (v1-style banks put reviewedBy/reviewedAt at the top only); an item
 * WITH one speaks for itself.
 */
function computeReviewState(bank: AssessmentBank): "approved" | "pending_review" {
  const bankLevelApproved =
    bank.contentReview?.status !== "pending_human_review" && Boolean(bank.reviewedAt);
  const itemApproved = (i: BankItem) =>
    i.review ? i.review.status === "approved" : bankLevelApproved;
  return bank.items.every(itemApproved) ? "approved" : "pending_review";
}

async function freeze(db: Database, bankVersionId: string, hash: string) {
  await db
    .update(assessmentBankVersions)
    .set({ frozen: true, frozenAt: new Date(), contentHash: hash })
    .where(eq(assessmentBankVersions.id, bankVersionId));
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: import-assessment-bank.ts <bank.json>");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");

  const bank = JSON.parse(readFileSync(file, "utf8")) as AssessmentBank;
  // Fail before connecting: nothing is written for a bank the tables cannot hold faithfully.
  assertImportableBank(bank);
  const hash = contentHashOf(bank);
  const db = createDb(url);
  const [existing] = await db
    .select()
    .from(assessmentBankVersions)
    .where(
      and(
        eq(assessmentBankVersions.bankId, bank.bankId),
        eq(assessmentBankVersions.version, bank.version),
      ),
    )
    .limit(1);

  if (existing?.frozen) {
    if (existing.contentHash !== hash) {
      throw new Error(
        `${bank.bankId}@${bank.version} is frozen with a different content hash; publish a new version`,
      );
    }
    // CONTENT is immutable once frozen — review_state is WORKFLOW state, not
    // content (the hash deliberately excludes review fields). A re-import of
    // the identical items with a changed review claim recomputes and syncs
    // the stored state, in either direction: this is exactly how a completed
    // human review flips an already-frozen pending version to approved
    // (docs/production-readiness/release-decision.md "To clear"), and how a
    // revocation honestly takes a version back out of serving. The claim
    // still can never exceed the items — it is recomputed from them.
    const reviewState = computeReviewState(bank);
    if (existing.reviewState !== reviewState) {
      await db
        .update(assessmentBankVersions)
        .set({
          reviewState,
          reviewedBy: bank.reviewedBy,
          reviewedAt: bank.reviewedAt ? new Date(bank.reviewedAt) : new Date(),
        })
        .where(eq(assessmentBankVersions.id, existing.id));
      console.log(
        `${bank.bankId}@${bank.version} frozen and identical; review_state ` +
          `${existing.reviewState} -> ${reviewState} (recomputed from per-item review).`,
      );
      return;
    }
    console.log(`${bank.bankId}@${bank.version} already frozen and identical - no-op.`);
    return;
  }

  if (existing) {
    await db.delete(assessmentBankItems).where(eq(assessmentBankItems.bankVersionId, existing.id));
    await insertItems(db, existing.id, bank);
    await freeze(db, existing.id, hash);
    console.log(`Re-imported and froze ${bank.bankId}@${bank.version} (${bank.items.length} items).`);
    return;
  }

  // Review gate: see computeReviewState. Freezing still happens (immutability
  // pins the exact contents for the review queue); production SERVING
  // additionally requires approved (services/assessment-svc
  // assessment-bank-db.ts).
  const reviewState = computeReviewState(bank);
  const [version] = await db
    .insert(assessmentBankVersions)
    .values({
      bankId: bank.bankId,
      version: bank.version,
      contentHash: hash,
      reviewedBy: bank.reviewedBy,
      // For a pending bank this timestamps the review-state computation; the
      // reviewedBy text states PENDING explicitly.
      reviewedAt: bank.reviewedAt ? new Date(bank.reviewedAt) : new Date(),
      reviewState,
      notes: bank.notes ?? null,
      frozen: false,
    })
    .returning();
  await insertItems(db, version.id, bank);
  await freeze(db, version.id, hash);
  console.log(
    `Imported and froze ${bank.bankId}@${bank.version}: ${bank.items.length} authored items, ` +
      `review_state=${reviewState}, hash ${hash}.`,
  );
}

await main();
