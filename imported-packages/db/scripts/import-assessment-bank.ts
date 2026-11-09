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
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
  /** Explicit skill-graph identity (v3+ banks author it directly). */
  graphSkillId?: string;
  subDomain?: string;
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

/* ------------------- skill-graph crosswalk (BD-3 item 1) ------------------ */

/**
 * The manually ADJUDICATED skill-id crosswalk
 * (packages/skill-graphs/data/skill-id-crosswalk.json). Only entries whose
 * graphId is a real catalogue id count ("mapped"); "needs_review" and
 * "unmapped" stay null — a match is never forced and never guessed.
 */
export function loadGraphSkillCrosswalk(crosswalkPath?: string): Map<string, string> {
  const here = dirname(fileURLToPath(import.meta.url));
  const file = crosswalkPath ?? resolve(here, "../../skill-graphs/data/skill-id-crosswalk.json");
  const map = new Map<string, string>();
  if (!existsSync(file)) return map;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as {
    entries?: Array<{ sourceId?: string; graphId?: string }>;
  };
  for (const entry of parsed.entries ?? []) {
    const sourceId = entry.sourceId;
    const graphId = entry.graphId;
    if (!sourceId || !graphId) continue;
    if (graphId === "unmapped" || graphId === "needs_review") continue;
    map.set(sourceId, graphId);
  }
  return map;
}

/** The resolved graph identity of one item: explicit field first, crosswalk second, never guessed. */
export function resolveGraphSkillId(
  item: Pick<BankItem, "skillId" | "graphSkillId">,
  crosswalk: Map<string, string>,
): string | null {
  if (typeof item.graphSkillId === "string" && item.graphSkillId.trim()) return item.graphSkillId;
  return crosswalk.get(item.skillId) ?? null;
}

/**
 * Deterministic sub-domain from a catalogue id's own structure
 * (ccss.math.3.md.c.7 → "md"; ccss.ela.K.rf.2 → "rf"); anything else is null
 * rather than invented.
 */
export function deriveSubDomain(graphSkillId: string | null): string | null {
  if (!graphSkillId) return null;
  const m = graphSkillId.match(/^ccss\.(?:math|ela)\.[^.]+\.([a-z]+)\b/i);
  return m ? m[1].toLowerCase() : null;
}

export interface GraphCoverageCell {
  subject: string;
  gradeBand: string;
  items: number;
  withGraphSkill: number;
}

/** Per-(subject, grade) share of items with a resolved graph skill (BD-3 validator report). */
export function graphCoverageReport(
  items: readonly BankItem[],
  crosswalk: Map<string, string>,
): GraphCoverageCell[] {
  const cells = new Map<string, GraphCoverageCell>();
  for (const item of items) {
    const gradeBand = item.gradeBand ?? "ungraded";
    const key = `${item.subject}|${gradeBand}`;
    const cell = cells.get(key) ?? { subject: item.subject, gradeBand, items: 0, withGraphSkill: 0 };
    cell.items += 1;
    if (resolveGraphSkillId(item, crosswalk) !== null) cell.withGraphSkill += 1;
    cells.set(key, cell);
  }
  return [...cells.values()].sort(
    (a, b) => a.subject.localeCompare(b.subject) || a.gradeBand.localeCompare(b.gradeBand),
  );
}

/** Semver-major of a bank version string ("v2.0.0" → 2, "3" → 3). */
export function bankMajorVersion(version: string): number {
  const m = String(version).match(/(\d+)/);
  return m ? Number(m[1]) : 0;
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

async function insertItems(
  db: Database,
  bankVersionId: string,
  bank: AssessmentBank,
  crosswalk: Map<string, string>,
) {
  const calibration = bank.calibration ?? {};
  for (const item of bank.items) {
    const graphSkillId = resolveGraphSkillId(item, crosswalk);
    await db.insert(assessmentBankItems).values({
      bankVersionId,
      itemKey: item.itemKey,
      subject: item.subject,
      skillId: item.skillId,
      graphSkillId,
      subDomain: item.subDomain ?? deriveSubDomain(graphSkillId),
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

/**
 * Frozen-identical path: CONTENT is immutable, but graph IDENTITY metadata
 * (graph_skill_id / sub_domain) is adjudication state, not content — like
 * review_state it is deliberately outside the content hash, so a crosswalk
 * improvement backfills onto an already-frozen version. The value can be set
 * or corrected, never silently invented: it always comes from the explicit
 * item field or the adjudicated crosswalk.
 */
async function syncGraphIdentity(
  db: Database,
  bankVersionId: string,
  bank: AssessmentBank,
  crosswalk: Map<string, string>,
): Promise<number> {
  const rows = await db
    .select({
      id: assessmentBankItems.id,
      itemKey: assessmentBankItems.itemKey,
      graphSkillId: assessmentBankItems.graphSkillId,
      subDomain: assessmentBankItems.subDomain,
    })
    .from(assessmentBankItems)
    .where(eq(assessmentBankItems.bankVersionId, bankVersionId));
  const byKey = new Map(rows.map((r) => [r.itemKey, r]));
  let updated = 0;
  for (const item of bank.items) {
    const row = byKey.get(item.itemKey);
    if (!row) continue;
    const graphSkillId = resolveGraphSkillId(item, crosswalk);
    const subDomain = item.subDomain ?? deriveSubDomain(graphSkillId);
    if (row.graphSkillId === graphSkillId && row.subDomain === subDomain) continue;
    await db
      .update(assessmentBankItems)
      .set({ graphSkillId, subDomain })
      .where(eq(assessmentBankItems.id, row.id));
    updated += 1;
  }
  return updated;
}

function printGraphCoverage(bank: AssessmentBank, crosswalk: Map<string, string>) {
  const cells = graphCoverageReport(bank.items, crosswalk);
  const total = bank.items.length;
  const mapped = bank.items.filter((i) => resolveGraphSkillId(i, crosswalk) !== null).length;
  console.log(
    `graph-skill coverage: ${mapped}/${total} item(s) carry a graph skill ` +
      `(${total === 0 ? 0 : Math.round((100 * mapped) / total)}%).`,
  );
  for (const cell of cells) {
    console.log(
      `  ${cell.subject} @ ${cell.gradeBand}: ${cell.withGraphSkill}/${cell.items}`,
    );
  }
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
  const crosswalk = loadGraphSkillCrosswalk();
  // BD-3 item 1: a v3+ bank REQUIRES a graph skill on every item (explicit
  // field or adjudicated crosswalk). Refused before any write.
  if (bankMajorVersion(bank.version) >= 3) {
    const missing = bank.items.filter((i) => resolveGraphSkillId(i, crosswalk) === null);
    if (missing.length > 0) {
      throw new Error(
        `${bank.bankId}@${bank.version}: a v3+ bank requires graph_skill_id on every item; ` +
          `${missing.length} item(s) have none (first: ${missing[0].itemKey}). ` +
          `Adjudicate them in skill-id-crosswalk.adjudicated.json or author graphSkillId directly.`,
      );
    }
  }
  printGraphCoverage(bank, crosswalk);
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
    // Graph identity is adjudication metadata (outside the content hash) —
    // sync it on every identical re-import so a crosswalk improvement
    // backfills the frozen version's rows.
    const graphUpdated = await syncGraphIdentity(db, existing.id, bank, crosswalk);
    if (graphUpdated > 0) {
      console.log(
        `${bank.bankId}@${bank.version} frozen and identical; graph identity synced on ${graphUpdated} item(s).`,
      );
    }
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
    await insertItems(db, existing.id, bank, crosswalk);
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
  await insertItems(db, version.id, bank, crosswalk);
  await freeze(db, version.id, hash);
  console.log(
    `Imported and froze ${bank.bankId}@${bank.version}: ${bank.items.length} authored items, ` +
      `review_state=${reviewState}, hash ${hash}.`,
  );
}

// Only run as a script — importing the module (tests reuse the crosswalk and
// coverage helpers) never connects to a database.
if (process.argv[1]?.includes("import-assessment-bank")) {
  await main();
}
