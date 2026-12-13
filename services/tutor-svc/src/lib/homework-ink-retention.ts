import { and, asc, eq, gt, lte, or, sql } from "drizzle-orm";
import {
  HANDWRITING_DATA_CLASSES,
  handwritingLegalHoldActive,
  handwritingRetentionMonths,
  homeworkWorkInks,
  loadTenantHandwritingRetention,
  tutorKPhotoObjectDeletions,
} from "@aivo/db";

const RETENTION_BATCH_SIZE = 200;

export interface HomeworkInkRetentionStats {
  expired: number;
  held: number;
  skipped: number;
}

export async function sweepHomeworkInkRetention(
  db: any,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<HomeworkInkRetentionStats> {
  const months = handwritingRetentionMonths(env);
  const { shorterDays, heldTenants } = await loadTenantHandwritingRetention(db, HANDWRITING_DATA_CLASSES.homeworkInk);
  const nowTimestamp = now.toISOString();
  const defaultCutoff = sql<Date>`${nowTimestamp}::timestamptz - make_interval(months => ${months})`;
  const expirationClauses = [
    lte(homeworkWorkInks.updatedAt, defaultCutoff),
    ...[...shorterDays].map(
      ([tenantId, days]) =>
        sql`(${homeworkWorkInks.tenantId} = ${tenantId} AND ${homeworkWorkInks.updatedAt} <= ${nowTimestamp}::timestamptz - make_interval(days => ${days}))`,
    ),
  ];

  let expired = 0;
  let held = 0;
  let skipped = 0;
  let cursor: { updatedAt: Date; id: string } | null = null;

  while (true) {
    const rows = (await db
      .select({
        id: homeworkWorkInks.id,
        tenantId: homeworkWorkInks.tenantId,
        learnerId: homeworkWorkInks.learnerId,
        updatedAt: homeworkWorkInks.updatedAt,
      })
      .from(homeworkWorkInks)
      .where(
        and(
          or(...expirationClauses),
          cursor
            ? or(
                gt(homeworkWorkInks.updatedAt, cursor.updatedAt),
                and(eq(homeworkWorkInks.updatedAt, cursor.updatedAt), gt(homeworkWorkInks.id, cursor.id)),
              )
            : undefined,
        ),
      )
      .orderBy(asc(homeworkWorkInks.updatedAt), asc(homeworkWorkInks.id))
      .limit(RETENTION_BATCH_SIZE)) as Array<{
      id: string;
      tenantId: string;
      learnerId: string;
      updatedAt: Date;
    }>;
    if (!rows.length) break;
    const last = rows[rows.length - 1]!;
    cursor = { updatedAt: last.updatedAt, id: last.id };

    for (const row of rows) {
      if (heldTenants.has(row.tenantId)) {
        held++;
        continue;
      }
      try {
        const result = await db.transaction(async (tx: any) => {
          if (await handwritingLegalHoldActive(tx, { tenantId: row.tenantId, learnerId: row.learnerId })) {
            return { held: true, expired: false };
          }

          const tenantDays = shorterDays.get(row.tenantId);
          const recheckClauses = [
            lte(homeworkWorkInks.updatedAt, defaultCutoff),
            ...(tenantDays
              ? [lte(homeworkWorkInks.updatedAt, sql`${nowTimestamp}::timestamptz - make_interval(days => ${tenantDays})`)]
              : []),
          ];
          const [locked] = await tx
            .select({
              id: homeworkWorkInks.id,
              tenantId: homeworkWorkInks.tenantId,
              learnerId: homeworkWorkInks.learnerId,
              storageKey: homeworkWorkInks.storageKey,
            })
            .from(homeworkWorkInks)
            .where(and(eq(homeworkWorkInks.id, row.id), eq(homeworkWorkInks.tenantId, row.tenantId), or(...recheckClauses)))
            .for("update")
            .limit(1);
          if (!locked || locked.learnerId !== row.learnerId) return { held: false, expired: false };

          await tx
            .insert(tutorKPhotoObjectDeletions)
            .values({ tenantId: locked.tenantId, storageKey: locked.storageKey, reason: "retention" })
            .onConflictDoNothing();
          await tx.delete(homeworkWorkInks).where(eq(homeworkWorkInks.id, locked.id));
          return { held: false, expired: true };
        });
        if (result.held) held++;
        else if (!result.expired) skipped++;
        else expired++;
      } catch {
        skipped++;
      }
    }
  }

  return { expired, held, skipped };
}
