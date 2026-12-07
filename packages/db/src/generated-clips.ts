import { clipGateReceiptSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { and, eq, sql } from "drizzle-orm";
import type { Database } from "./index.js";
import { generatedClipAssets, videoGenerationBudgetLedger } from "./schema/generated-clips.js";

export type GeneratedClipAsset = typeof generatedClipAssets.$inferSelect;
export type ScopedGeneratedClipKey = Pick<
  GeneratedClipAsset,
  "contentScope" | "objectiveCode" | "deliveryLevel" | "locale" | "scriptHash" | "modelSlug"
>;

function approvedClipWhere(key: ScopedGeneratedClipKey) {
  return and(
    eq(generatedClipAssets.status, "approved"),
    eq(generatedClipAssets.contentScope, key.contentScope),
    eq(generatedClipAssets.objectiveCode, key.objectiveCode),
    eq(generatedClipAssets.deliveryLevel, key.deliveryLevel),
    eq(generatedClipAssets.locale, key.locale),
    eq(generatedClipAssets.scriptHash, key.scriptHash),
    eq(generatedClipAssets.modelSlug, key.modelSlug),
  );
}

/** Only complete, passing receipts in the exact source content scope are reusable. */
export async function getGeneratedClipAsset(db: Database, key: ScopedGeneratedClipKey): Promise<GeneratedClipAsset | null> {
  const [asset] = await db.select().from(generatedClipAssets).where(approvedClipWhere(key));
  if (!asset) return null;
  const receipt = clipGateReceiptSchema.safeParse(asset.gateReceipt);
  return receipt.success && receipt.data.passed ? { ...asset, gateReceipt: receipt.data } : null;
}

/** A second producer cannot overwrite a cached clip or revive a retired key. */
export async function storeGeneratedClipAsset(
  db: Database,
  key: ScopedGeneratedClipKey,
  artifact: Pick<GeneratedClipAsset, "storageKey" | "checksum" | "durationMs"> & { gateReceipt: unknown },
): Promise<boolean> {
  const receipt = clipGateReceiptSchema.safeParse(artifact.gateReceipt);
  if (!receipt.success || !receipt.data.passed) return false;
  const [inserted] = await db.insert(generatedClipAssets).values({
    contentScope: key.contentScope,
    objectiveCode: key.objectiveCode,
    deliveryLevel: key.deliveryLevel,
    locale: key.locale,
    scriptHash: key.scriptHash,
    modelSlug: key.modelSlug,
    storageKey: artifact.storageKey,
    checksum: artifact.checksum,
    durationMs: artifact.durationMs,
    gateReceipt: receipt.data,
  }).onConflictDoNothing().returning({ scriptHash: generatedClipAssets.scriptHash });
  return Boolean(inserted);
}

/** Keep the retirement as a tombstone so an already queued job cannot republish this key. */
export async function retireGeneratedClipAsset(db: Database, key: ScopedGeneratedClipKey, reason: string): Promise<boolean> {
  const [retired] = await db.update(generatedClipAssets)
    .set({ status: "retired", retiredAt: sql`now()`, retirementReason: reason })
    .where(approvedClipWhere(key))
    .returning({ scriptHash: generatedClipAssets.scriptHash });
  return Boolean(retired);
}

export type VideoGenerationBudgetReservation = {
  tenantId: string;
  day: string;
  spentUsd: number;
  dailyCapUsd: number;
  remainingUsd: number;
} & ({ allowed: true } | { allowed: false; reason: "clip_budget_exceeded" });

/**
 * Charge estimated GPU cost before dispatch. A single conditional upsert
 * enforces the cap across workers. Retried dispatches or rejected generations
 * can incur GPU cost, so their reservations stay in the daily ledger.
 */
export async function reserveVideoGenerationBudget(
  db: Database,
  args: { tenantId: string; estimatedCostUsd: number; dailyCapUsd: number; now?: Date },
): Promise<VideoGenerationBudgetReservation> {
  const { tenantId, estimatedCostUsd, dailyCapUsd } = args;
  if (!Number.isFinite(estimatedCostUsd) || estimatedCostUsd < 0 || !Number.isFinite(dailyCapUsd) || dailyCapUsd < 0) {
    throw new RangeError("Video generation budget amounts must be finite and non-negative");
  }
  const day = (args.now ?? new Date()).toISOString().slice(0, 10);
  const ledger = videoGenerationBudgetLedger;
  const nextCost = sql`${ledger.reservedUsd} + excluded.reserved_usd`;
  const [reservation] = estimatedCostUsd <= dailyCapUsd
    ? await db.insert(ledger)
        .values({ tenantId, day, reservedUsd: String(estimatedCostUsd) })
        .onConflictDoUpdate({
          target: [ledger.tenantId, ledger.day],
          set: { reservedUsd: nextCost, updatedAt: sql`now()` },
          setWhere: sql`${nextCost} <= ${String(dailyCapUsd)}::numeric`,
        })
        .returning({ reservedUsd: ledger.reservedUsd })
    : [];
  const [current] = reservation ? [reservation] : await db
    .select({ reservedUsd: ledger.reservedUsd })
    .from(ledger)
    .where(and(eq(ledger.tenantId, tenantId), eq(ledger.day, day)));
  const spentUsd = Number(current?.reservedUsd ?? 0);
  const result = { tenantId, day, spentUsd, dailyCapUsd, remainingUsd: Math.max(0, dailyCapUsd - spentUsd) };
  return reservation ? { ...result, allowed: true } : { ...result, allowed: false, reason: "clip_budget_exceeded" };
}
