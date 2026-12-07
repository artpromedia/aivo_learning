/**
 * DV18 / DV4: keep `learners.support_profile.contentExclusions` equal to the
 * learner's open exclusions (DB-14 is the source of truth). Runs inside the
 * caller's tenant-context transaction, after the exclusion row changed. A
 * learner with no stored profile yet is skipped; the intake writer seeds the
 * section from DB-14 when it first builds the profile.
 */
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { enqueueAdaptiveEvent, learnerWholeLearnerExclusions, learners } from "@aivo/db";
import type { LearnerContentExclusion, LearnerSupportProfile } from "@aivo/aivo-intelligence-contracts";
import { EVENTS, subjectFor, type LearnerSupportProfileUpdated, type SupportProfileUpdateSource } from "@aivo/events";

const AUDIENCE = `jetstream:${subjectFor(EVENTS.LEARNER_SUPPORT_PROFILE_UPDATED)}`;
const key = (list: LearnerContentExclusion[]) => JSON.stringify([...list].sort((a, b) => a.topic.localeCompare(b.topic)).map((e) => [e.topic, e.source]));

export async function syncProfileContentExclusions(
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    actorId: string;
    actorRole: string;
    updateSource: SupportProfileUpdateSource;
    provenanceSource: string;
    sourceService: string;
    now: Date;
  },
): Promise<number | null> {
  const open: LearnerContentExclusion[] = await tx
    .select({ topic: learnerWholeLearnerExclusions.topic, source: learnerWholeLearnerExclusions.source })
    .from(learnerWholeLearnerExclusions)
    .where(and(eq(learnerWholeLearnerExclusions.tenantId, input.tenantId), eq(learnerWholeLearnerExclusions.learnerId, input.learnerId), isNull(learnerWholeLearnerExclusions.clearedAt)))
    .orderBy(asc(learnerWholeLearnerExclusions.topic));
  const [row] = await tx
    .select({ profile: learners.supportProfile, version: learners.supportProfileVersion })
    .from(learners)
    .where(and(eq(learners.id, input.learnerId), eq(learners.tenantId, input.tenantId)))
    .limit(1);
  const profile = (row?.profile ?? null) as LearnerSupportProfile | null;
  if (!profile || key(profile.contentExclusions ?? []) === key(open)) return null;
  const version = (row.version ?? 0) + 1;
  const next: LearnerSupportProfile = {
    ...profile,
    contentExclusions: open,
    provenance: { ...profile.provenance, contentExclusions: { source: input.provenanceSource, recordedAt: input.now.toISOString(), recordedByRole: input.actorRole } },
  };
  const updated = await tx
    .update(learners)
    .set({ supportProfile: next as any, supportProfileVersion: version, supportProfileUpdatedAt: input.now, supportProfileUpdatedBy: input.actorId })
    .where(sql`${learners.id} = ${input.learnerId} AND ${learners.supportProfileVersion} IS NOT DISTINCT FROM ${row.version}`)
    .returning({ id: learners.id });
  if (updated.length === 0) throw new Error("support profile changed concurrently");
  const payload: LearnerSupportProfileUpdated = {
    learnerId: input.learnerId,
    tenantId: input.tenantId,
    profileRevisionId: `learners.support_profile:${input.learnerId}:${version}`,
    supportProfileVersion: version,
    changedSections: ["contentExclusions"],
    source: input.updateSource,
    actorId: input.actorId,
    actorRole: input.actorRole,
    occurredAt: input.now.toISOString(),
  };
  await enqueueAdaptiveEvent(tx, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    eventType: EVENTS.LEARNER_SUPPORT_PROFILE_UPDATED,
    aggregateType: "learner_support_profile",
    aggregateId: input.learnerId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: input.sourceService,
    audience: AUDIENCE,
    idempotencyKey: `learner.support_profile.updated:${input.learnerId}:${version}`,
  });
  return version;
}
