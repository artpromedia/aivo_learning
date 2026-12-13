import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import {
  HANDWRITING_DATA_CLASSES,
  handwritingLegalHoldActive,
  handwritingRetentionMonths,
  loadTenantHandwritingRetention,
  scratchPadActivityLinks,
  scratchPadArtifacts,
  scratchPadExports,
  scratchPadFeedback,
  scratchPadPages,
  scratchPadRecognitionResults,
  scratchPadSessions,
  scratchPadStrokes,
  tutorKPhotoObjectDeletions,
} from "@aivo/db";
import { isValidArtifactKey, keyBelongsTo } from "../lib/scratch-pad-storage.js";
import { isPointsRef } from "./scratch-pad-points.js";

const RETENTION_BATCH_SIZE = 200;
export const SCRATCH_PAD_RETENTION_JOB = "learning-scratch-pad-retention";
export const SCRATCH_PAD_RETENTION_PERIOD_MS = 60 * 60 * 1000;

interface ScratchPadPointReference {
  $ref?: unknown;
  key?: unknown;
}

function referencedObjectKey(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const reference = value as ScratchPadPointReference;
  if (reference.$ref !== "scratch-pad-object/1") {
    if (
      typeof reference.$ref === "string" &&
      reference.$ref.startsWith("scratch-pad-object/")
    ) {
      throw new Error("scratch_object_scope_unverified");
    }
    return null;
  }
  if (!isPointsRef(value)) throw new Error("scratch_object_scope_unverified");
  return value.key;
}

function validateOwnedKeys(keys: Array<string | null | undefined>, tenantId: string, learnerId: string): string[] {
  const owned: string[] = [];
  for (const key of keys) {
    if (key === null || key === undefined || key === "") continue;
    if (typeof key !== "string" || !isValidArtifactKey(key) || !keyBelongsTo(key, tenantId, learnerId)) {
      throw new Error("scratch_object_scope_unverified");
    }
    owned.push(key);
  }
  return [...new Set(owned)];
}

export async function tombstoneScratchPadSession(
  tx: any,
  args: { sessionId: string; tenantId: string; reason: "retention"; now: Date },
): Promise<{ tombstoned: boolean; queued: number }> {
  const lockedRows = (await tx.execute(sql`
    SELECT id, tenant_id AS "tenantId", learner_id AS "learnerId"
    FROM scratch_pad_sessions
    WHERE id = ${args.sessionId} AND tenant_id = ${args.tenantId} AND deleted_at IS NULL
    FOR UPDATE
  `)) as Array<{ id: string; tenantId: string; learnerId: string }>;
  const session = lockedRows[0];
  if (!session) return { tombstoned: false, queued: 0 };

  const [artifacts, exports, pages, ledger] = await Promise.all([
    tx
      .select({
        tenantId: scratchPadArtifacts.tenantId,
        storageKey: scratchPadArtifacts.storageKey,
        previewStorageKey: scratchPadArtifacts.previewStorageKey,
      })
      .from(scratchPadArtifacts)
      .where(eq(scratchPadArtifacts.sessionId, args.sessionId)),
    tx
      .select({ tenantId: scratchPadExports.tenantId, storageKey: scratchPadExports.storageKey })
      .from(scratchPadExports)
      .where(eq(scratchPadExports.sessionId, args.sessionId)),
    tx
      .select({
        tenantId: scratchPadPages.tenantId,
        strokesJson: scratchPadPages.strokesJson,
        objectsJson: scratchPadPages.objectsJson,
      })
      .from(scratchPadPages)
      .where(eq(scratchPadPages.sessionId, args.sessionId)),
    tx
      .select({ tenantId: scratchPadStrokes.tenantId, payloadJson: scratchPadStrokes.payloadJson })
      .from(scratchPadStrokes)
      .where(eq(scratchPadStrokes.sessionId, args.sessionId)),
  ]);
  if ([...artifacts, ...exports, ...pages, ...ledger].some((row: any) => row.tenantId !== args.tenantId)) {
    throw new Error("scratch_object_scope_unverified");
  }

  const keys = validateOwnedKeys(
    [
      ...artifacts.flatMap((row: any) => [row.storageKey, row.previewStorageKey]),
      ...exports.map((row: any) => row.storageKey),
      ...pages.flatMap((row: any) => [
        referencedObjectKey(row.strokesJson),
        referencedObjectKey(row.objectsJson),
      ]),
      ...ledger.map((row: any) => referencedObjectKey(row.payloadJson)),
    ],
    args.tenantId,
    session.learnerId,
  );
  if (keys.length) {
    await tx
      .insert(tutorKPhotoObjectDeletions)
      .values(keys.map((storageKey) => ({ tenantId: args.tenantId, storageKey, reason: args.reason })))
      .onConflictDoNothing();
  }

  await tx.delete(scratchPadRecognitionResults).where(eq(scratchPadRecognitionResults.sessionId, args.sessionId));
  await tx.delete(scratchPadActivityLinks).where(eq(scratchPadActivityLinks.sessionId, args.sessionId));
  await tx.delete(scratchPadFeedback).where(eq(scratchPadFeedback.sessionId, args.sessionId));
  await tx.delete(scratchPadExports).where(eq(scratchPadExports.sessionId, args.sessionId));
  await tx.delete(scratchPadArtifacts).where(eq(scratchPadArtifacts.sessionId, args.sessionId));
  await tx.delete(scratchPadStrokes).where(eq(scratchPadStrokes.sessionId, args.sessionId));
  await tx.delete(scratchPadPages).where(eq(scratchPadPages.sessionId, args.sessionId));
  await tx
    .update(scratchPadSessions)
    .set({ status: "deleted", deletedAt: args.now, prompt: "", updatedAt: args.now })
    .where(and(eq(scratchPadSessions.id, args.sessionId), eq(scratchPadSessions.tenantId, args.tenantId)));
  return { tombstoned: true, queued: keys.length };
}

export interface ScratchPadRetentionSweepStats {
  expired: number;
  held: number;
  skipped: number;
}

export async function runScratchPadRetentionSweep(
  db: any,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<ScratchPadRetentionSweepStats> {
  const months = handwritingRetentionMonths(env);
  const { shorterDays, heldTenants } = await loadTenantHandwritingRetention(db, HANDWRITING_DATA_CLASSES.turnedInWork);
  const anchor = sql<Date>`coalesce(${scratchPadSessions.submittedAt}, ${scratchPadSessions.updatedAt})`;
  const nowTimestamp = now.toISOString();
  const expirationClauses = [
    lte(anchor, sql`${nowTimestamp}::timestamptz - make_interval(months => ${months})`),
    ...[...shorterDays].map(
      ([tenantId, days]) =>
        sql`(${scratchPadSessions.tenantId} = ${tenantId} AND ${anchor} <= ${nowTimestamp}::timestamptz - make_interval(days => ${days}))`,
    ),
  ];

  let expired = 0;
  let held = 0;
  let skipped = 0;
  let cursor: { anchor: Date | string; id: string } | null = null;
  const seen = new Set<string>();

  while (true) {
    const cursorTimestamp = cursor
      ? cursor.anchor instanceof Date
        ? cursor.anchor.toISOString()
        : new Date(cursor.anchor).toISOString()
      : null;
    const rows = (await db
      .select({
        id: scratchPadSessions.id,
        tenantId: scratchPadSessions.tenantId,
        learnerId: scratchPadSessions.learnerId,
        anchor,
      })
      .from(scratchPadSessions)
      .where(
        and(
          isNull(scratchPadSessions.deletedAt),
          or(...expirationClauses),
          cursor
            ? sql`(${anchor}, ${scratchPadSessions.id}) > (${cursorTimestamp}::timestamptz, ${cursor.id}::text)`
            : undefined,
        ),
      )
      .orderBy(asc(anchor), asc(scratchPadSessions.id))
      .limit(RETENTION_BATCH_SIZE)) as Array<{
      id: string;
      tenantId: string;
      learnerId: string;
      anchor: Date | string;
    }>;
    if (!rows.length) break;
    cursor = { anchor: rows[rows.length - 1]!.anchor, id: rows[rows.length - 1]!.id };

    for (const row of rows) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (heldTenants.has(row.tenantId)) {
        held++;
        continue;
      }
      try {
        const result = await db.transaction(async (tx: any) => {
          if (await handwritingLegalHoldActive(tx, { tenantId: row.tenantId, learnerId: row.learnerId })) {
            return { held: true, tombstoned: false };
          }
          const tenantDays = shorterDays.get(row.tenantId);
          const tenantCutoff = tenantDays
            ? sql` OR coalesce(submitted_at, updated_at) <= ${nowTimestamp}::timestamptz - make_interval(days => ${tenantDays})`
            : sql``;
          const locked = (await tx.execute(sql`
            SELECT learner_id AS "learnerId",
              (coalesce(submitted_at, updated_at) <= ${nowTimestamp}::timestamptz - make_interval(months => ${months})${tenantCutoff}) AS expired
            FROM scratch_pad_sessions
            WHERE id = ${row.id} AND tenant_id = ${row.tenantId} AND deleted_at IS NULL
            FOR UPDATE
          `)) as Array<{ learnerId: string; expired: boolean }>;
          if (!locked[0] || locked[0].learnerId !== row.learnerId || !locked[0].expired) {
            return { held: false, tombstoned: false };
          }
          const tombstone = await tombstoneScratchPadSession(tx, {
            sessionId: row.id,
            tenantId: row.tenantId,
            reason: "retention",
            now,
          });
          return { held: false, tombstoned: tombstone.tombstoned };
        });
        if (result.held) held++;
        else if (result.tombstoned) expired++;
      } catch (error) {
        if (error instanceof Error && error.message === "scratch_object_scope_unverified") throw error;
        skipped++;
      }
    }
  }

  return { expired, held, skipped };
}
