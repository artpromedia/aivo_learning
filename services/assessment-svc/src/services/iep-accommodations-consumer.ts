/**
 * DV2-2 (SE-05): Consume `iep.plan.accommodations_changed` in assessment-svc
 * and append a new approved governed adaptive-profile revision through the
 * existing lock + selectGoverningRevision + learner_adaptive_profiles path so
 * lesson delivery (`packages/db/src/governed-profile.ts`) immediately enforces
 * added required IEP accommodations and drops removed ones.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  canonicalAccommodationEntry,
  learnerAdaptiveProfiles,
  learners,
  selectGoverningRevision,
  type Database,
} from "@aivo/db";
import type { IepPlanAccommodationsChanged } from "@aivo/events";
import { lockLearnerRevisionWriters } from "./adaptive-profile-writer.js";

export interface ApplyIepAccommodationsResult {
  applied: boolean;
  reason?: "duplicate" | "no_learner_or_profile" | "no_change";
  revisionId?: string;
  profileVersion?: number;
}

function normalizeToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function mergeAccommodations(
  existing: unknown,
  added: readonly string[],
  removed: readonly string[],
): Record<string, unknown>[] {
  const addedSet = new Set(added.map(normalizeToken).filter(Boolean));
  const removedSet = new Set(removed.map(normalizeToken).filter(Boolean));
  const next: Record<string, unknown>[] = [];
  const seen = new Set<string>();

  const priorEntries = Array.isArray(existing) ? existing : [];
  for (const raw of priorEntries) {
    const entry = canonicalAccommodationEntry(raw);
    if (!entry) continue;
    const name = normalizeToken(String(entry.accommodation ?? ""));
    if (!name) continue;
    const source = typeof entry.source === "string" ? entry.source : "system";

    // Remove IEP-authority accommodations that are no longer on the active plan.
    if (removedSet.has(name) && source === "iep") {
      continue;
    }

    if (addedSet.has(name)) {
      // Upgrade to IEP-governed required accommodation.
      next.push({
        ...entry,
        source: "iep",
        accommodation: name,
        required: true,
        confidence: 1,
      });
      seen.add(name);
      continue;
    }

    next.push(entry);
    seen.add(name);
  }

  for (const token of [...addedSet].sort()) {
    if (seen.has(token)) continue;
    next.push({
      source: "iep",
      accommodation: token,
      required: true,
      confidence: 1,
    });
    seen.add(token);
  }

  return next;
}

function alreadyApplied(
  evidenceProvenance: unknown,
  event: Pick<IepPlanAccommodationsChanged, "planId" | "planVersionId" | "change">,
): boolean {
  if (!Array.isArray(evidenceProvenance)) return false;
  return evidenceProvenance.some((item) => {
    if (!item || typeof item !== "object") return false;
    const rec = item as Record<string, unknown>;
    return (
      rec.source === "iep_plan_accommodations_changed" &&
      rec.planId === event.planId &&
      rec.planVersionId === event.planVersionId &&
      rec.change === event.change
    );
  });
}

export async function applyIepAccommodationsChanged(
  db: Database,
  event: IepPlanAccommodationsChanged,
): Promise<ApplyIepAccommodationsResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (db as any).transaction(async (tx: any) => {
    await lockLearnerRevisionWriters(tx, event.learnerId);

    const prior = await selectGoverningRevision(tx, {
      tenantId: event.tenantId,
      learnerId: event.learnerId,
    });

    if (prior && alreadyApplied(prior.evidenceProvenance, event)) {
      return {
        applied: false,
        reason: "duplicate" as const,
        revisionId: prior.id,
        profileVersion: prior.profileVersion,
      };
    }

    let enrolledGrade = prior?.enrolledGrade;
    let targetCurriculumGrade = prior?.targetCurriculumGrade;
    if (!enrolledGrade || !targetCurriculumGrade) {
      const [learner] = await tx
        .select({ gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(and(eq(learners.id, event.learnerId), eq(learners.tenantId, event.tenantId)))
        .limit(1);
      if (!learner && !prior) {
        return { applied: false, reason: "no_learner_or_profile" as const };
      }
      enrolledGrade = enrolledGrade ?? learner?.gradeLevel ?? "K";
      targetCurriculumGrade = targetCurriculumGrade ?? learner?.gradeLevel ?? enrolledGrade;
    }

    const nextAccommodations = mergeAccommodations(prior?.accommodations, event.added, event.removed);
    const effectiveAt = Number.isNaN(Date.parse(event.occurredAt)) ? new Date() : new Date(event.occurredAt);

    const priorProvenance = Array.isArray(prior?.evidenceProvenance) ? prior.evidenceProvenance : [];
    const provenanceEntry = {
      source: "iep_plan_accommodations_changed",
      planId: event.planId,
      planVersionId: event.planVersionId,
      planType: event.planType,
      change: event.change,
      added: event.added,
      removed: event.removed,
      unmappedCount: event.unmappedCount,
      recordedAt: event.occurredAt,
    };

    const [latest] = await tx
      .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
      .from(learnerAdaptiveProfiles)
      .where(
        and(
          eq(learnerAdaptiveProfiles.learnerId, event.learnerId),
          eq(learnerAdaptiveProfiles.tenantId, event.tenantId),
        ),
      )
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    const profileVersion = (latest?.profileVersion ?? 0) + 1;

    const [inserted] = await tx
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: event.tenantId,
        learnerId: event.learnerId,
        profileVersion,
        enrolledGrade,
        targetCurriculumGrade,
        curriculumFramework: prior?.curriculumFramework ?? "AIVO",
        schoolingMode: prior?.schoolingMode ?? "in_school",
        academicPlacements: prior?.academicPlacements ?? {},
        accessProfile: prior?.accessProfile ?? {},
        cognitiveProfile: prior?.cognitiveProfile ?? {},
        accommodations: nextAccommodations,
        prerequisiteGaps: prior?.prerequisiteGaps ?? [],
        evidenceProvenance: [...priorProvenance, provenanceEntry],
        revisionReason: "iep_accommodations_changed",
        fieldProvenance: prior?.fieldProvenance ?? {},
        synthesisProfile: prior?.synthesisProfile ?? {},
        reviewStatus: "approved",
        effectiveAt,
      })
      .returning({
        id: learnerAdaptiveProfiles.id,
        profileVersion: learnerAdaptiveProfiles.profileVersion,
      });

    return {
      applied: true,
      revisionId: inserted.id,
      profileVersion: inserted.profileVersion,
    };
  });
}
