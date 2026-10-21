import { dsarErasureFences } from "@aivo/db";
import { and, eq, inArray, sql } from "drizzle-orm";

export class DocumentWriteFenced extends Error {}
/** Metadata admission and physical writes use the same learner lock as
 * erasure's barrier. Metadata is committed BEFORE the first object write. */
export async function withDocumentWrite<T>(
  db: any,
  learner: { id: string; userId?: string },
  write: (tx: any) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${learner.id}, 5021))`,
    );
    const subjects = [learner.id, learner.userId].filter(
      (id): id is string => !!id,
    );
    const [fence] = await tx
      .select({ id: dsarErasureFences.subjectId })
      .from(dsarErasureFences)
      .where(
        and(
          inArray(dsarErasureFences.subjectId, subjects),
          eq(dsarErasureFences.active, true),
        ),
      )
      .limit(1);
    if (fence) throw new DocumentWriteFenced("subject_erasure_active");
    return write(tx);
  });
}

/** Reuse the coordinator's permanent subject fence for canonical aliases.
 * The barrier drains pre-fence object writes before the owner snapshots docs.
 * Internal owner retries cannot reopen intake or clear an erasure fence. */
export async function fenceDocumentWrites(
  db: any,
  learnerIds: string[],
  aliases: string[],
) {
  await db.transaction(async (tx: any) => {
    for (const id of [...new Set(learnerIds)].sort())
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5021))`,
      );
    for (const subjectId of [...new Set(aliases)].sort())
      await tx
        .insert(dsarErasureFences)
        .values({ subjectId, generation: 1, active: true })
        .onConflictDoUpdate({
          target: dsarErasureFences.subjectId,
          set: {
            active: true,
            generation: sql`${dsarErasureFences.generation} + 1`,
            raisedAt: new Date(),
            releasedAt: null,
          },
        });
  });
}
