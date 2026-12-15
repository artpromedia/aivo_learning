/** Fresh placement and profile proof for rows offered to a device. */
import { and, desc, eq, inArray } from "drizzle-orm";
import { brainStates, generatedLessonScripts, learnerProfiles, learners, lessonReserveItems, lessonStudioAssignments } from "@aivo/db";
import { normalizeGradeBand } from "@aivo/scoring";
import { learningRouteLog } from "../lib/route-log.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import { lookupGoverningProfile } from "./governing-profile-lookup.js";
import { reserveProfileRevision, withReserveTenantContext } from "./lesson-reserve.js";
import { occurrencePinOf, resolveStudioPlan, studioScopeOf, type StudioAssignmentRow } from "./lesson-studio-plan.js";
import { resolveServedGradeTargets, resolveServedLessonPlacement, type AcademicPlacements } from "./served-lesson-level.js";

type ReserveRow = typeof lessonReserveItems.$inferSelect;
type LearnerScope = { tenantId: string; learnerId: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bandIn(value: unknown) {
  const raw = (value as { deliveryLevel?: unknown } | null)?.deliveryLevel;
  return typeof raw === "string" ? normalizeGradeBand(raw) : null;
}

async function storedShellBands(db: any, rows: ReserveRow[]) {
  const bands = new Map<string, string>();
  const missing = rows.filter((row) => {
    // Older authored fills recorded the exact delivery level on the
    // grounding receipt. Older generated fills stored only an activity
    // family, and need their original script cell's exact band.
    const band = bandIn(row.activityPlan) ?? bandIn(row.groundingReceipt);
    if (band) bands.set(row.id, band);
    return !band && UUID_RE.test(row.generationId);
  });
  if (missing.length === 0) return bands;

  const scripts = await db
    .select({ id: generatedLessonScripts.id, deliveryLevel: generatedLessonScripts.deliveryLevel, groundingKey: generatedLessonScripts.groundingKey })
    .from(generatedLessonScripts)
    .where(inArray(generatedLessonScripts.id, [...new Set(missing.map((row) => row.generationId))]));
  const byId = new Map<string, { deliveryLevel: string; groundingKey: string | null }>(
    scripts.map((script: typeof generatedLessonScripts.$inferSelect) => [script.id, script]),
  );
  for (const row of missing) {
    const script = byId.get(row.generationId);
    if (!script || script.groundingKey !== row.groundingKey) continue;
    const band = normalizeGradeBand(script.deliveryLevel);
    if (band) bands.set(row.id, band);
  }
  return bands;
}

async function matchingShellBands(db: any, scope: LearnerScope, rows: ReserveRow[]): Promise<Map<string, string>> {
  const { tenantId, learnerId } = scope;
  const matches = new Map<string, string>();
  const [learner] = await db
    .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!learner) return matches;

  const [brain] = await db
    .select({ id: brainStates.id, version: brainStates.version, curriculumAlignment: brainStates.curriculumAlignment, learningProfileRevisionId: brainStates.learningProfileRevisionId, approvalStatus: brainStates.approvalStatus })
    .from(brainStates)
    .where(and(eq(brainStates.learnerId, learnerId), eq(brainStates.tenantId, tenantId)))
    .orderBy(desc(brainStates.version))
    .limit(1);
  if (!brain || (brain.approvalStatus && !["approved", "amended"].includes(brain.approvalStatus))) return matches;

  const [profile] = await db
    .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId))
    .limit(1);
  const release = await readDiscoveryRelease(db, tenantId, learnerId);
  const lookup = await lookupGoverningProfile(db, scope);
  if (lookup.status === "authority_withdrawn" || lookup.status === "temporarily_unavailable") return matches;
  const approved = lookup.status === "approved" ? lookup.revision : null;
  if (release.managed && (
    !release.active_revision_id ||
    brain.id !== release.brain_id ||
    brain.learningProfileRevisionId !== release.active_revision_id ||
    approved?.id !== release.active_revision_id
  )) return matches;

  const liveRevision = reserveProfileRevision({
    approvedRevisionId: approved?.id,
    brain,
    confirmedSupports: lookup.confirmedSupports,
  });
  const currentRows = rows.filter((row) => row.profileRevision === liveRevision);
  const stored = await storedShellBands(db, currentRows);
  const now = new Date();
  const bySubject = new Map<string, string | null>();
  for (const row of currentRows) {
    const band = stored.get(row.id);
    if (!band) continue;
    if (!bySubject.has(row.subject)) {
      const { baselineGate, alignment } = await resolveServedLessonPlacement(db, {
        learnerId,
        subject: row.subject,
        mode: "lesson",
        learner,
        brainAlignment: brain.curriculumAlignment,
        baselineCompleted: Boolean(release.active_revision_id || profile?.baselineCompletedAt),
        recordMarker: false,
        now,
      });
      const targets = baselineGate.kind === "baseline_required" ? null : resolveServedGradeTargets({
        alignment,
        academicPlacements: approved?.academicPlacements as AcademicPlacements | null | undefined,
        learnerGradeLevel: learner.gradeLevel,
        subject: row.subject,
      });
      bySubject.set(row.subject, targets?.ok ? targets.deliveryLevel : null);
    }
    if (bySubject.get(row.subject) === band) matches.set(row.id, band);
  }
  return matches;
}

function studioAssignmentPins(row: ReserveRow): { assignmentId: string; occurrenceId: string } | null {
  try {
    const pins: unknown = JSON.parse(row.groundingKey);
    if (Array.isArray(pins) && pins[0] === "aivo.lesson.v1" && typeof pins[2] === "string" && typeof pins[3] === "string") {
      return { assignmentId: pins[2], occurrenceId: pins[3] };
    }
  } catch {
    // The stored row cannot be matched to an authorized occurrence.
  }
  return null;
}

async function matchingStudioBands(db: any, scope: LearnerScope, rows: ReserveRow[]): Promise<Map<string, string>> {
  const checks = rows.flatMap((row) => {
    const pins = studioAssignmentPins(row);
    const band = bandIn(row.activityPlan);
    return pins && band ? [{ row, ...pins, band }] : [];
  });
  const matches = new Map<string, string>();
  if (checks.length === 0) return matches;

  const assignments: StudioAssignmentRow[] = await db
    .select()
    .from(lessonStudioAssignments)
    .where(and(
      eq(lessonStudioAssignments.tenantId, scope.tenantId),
      eq(lessonStudioAssignments.learnerId, scope.learnerId),
      eq(lessonStudioAssignments.status, "active"),
      inArray(lessonStudioAssignments.assignmentId, [...new Set(checks.map(({ assignmentId }) => assignmentId))]),
    ));
  const byOccurrence = new Map(assignments.map((assignment) => [
    JSON.stringify([assignment.assignmentId, occurrencePinOf(assignment)]),
    assignment,
  ]));
  for (const { row, assignmentId, occurrenceId, band } of checks) {
    const assignment = byOccurrence.get(JSON.stringify([assignmentId, occurrenceId]));
    if (!assignment || assignment.tutorSlug !== row.tutorSlug) continue;
    const current = await resolveStudioPlan(db, assignment, { recordPlacementMarker: false });
    if (!current.ok || current.server.deliveryLevel !== band || current.plan.request.profileRevision !== row.profileRevision) continue;
    if (studioScopeOf({ ...current.plan.request, occurrenceId }) === row.groundingKey) matches.set(row.id, band);
  }
  return matches;
}

/** Refuse unproved rows without retiring them on a temporary read failure. */
export async function matchingOfflineReserveBands(db: any, scope: LearnerScope, rows: ReserveRow[]): Promise<Map<string, string>> {
  const matches = await Promise.all([
    matchFormat("lesson_shell", matchingShellBands),
    matchFormat("lesson_studio_v1", matchingStudioBands),
  ]);
  return new Map(matches.flatMap((result) => [...result]));

  async function matchFormat(format: string, match: typeof matchingShellBands) {
    const candidates = rows.filter((row) => row.format === format);
    if (candidates.length === 0) return new Map<string, string>();
    try {
      return await withReserveTenantContext(db, scope.tenantId, (tx) => match(tx, scope, candidates));
    } catch {
      learningRouteLog.logger.warn({ event: "lesson_reserve.live_level_unavailable", format }, "reserve envelopes withheld until live placement can be checked");
      return new Map<string, string>();
    }
  }
}
