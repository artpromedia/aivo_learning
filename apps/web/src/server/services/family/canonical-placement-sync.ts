/**
 * Keep the web BFF's local learner row (aivo_web.learners) in step with the
 * canonical one in identity-svc for the fields a parent can edit there:
 * name, grade and its provenance, and the date of birth.
 *
 * Why: the parent list reads the LOCAL row, but every edit (child settings,
 * grade confirmation, the school-year rollover) is written to identity-svc
 * only. The local row was inserted once at create and never refreshed, so
 * the list kept showing the creation-time grade and age after a parent
 * changed the date of birth or the grade.
 *
 * Read-time, fail-soft: when identity-svc is unconfigured, unreachable or
 * answers anything unexpected, the local rows are returned unchanged.
 */
import { and, eq } from "drizzle-orm";
import { parseStoredGradeLevel, toStoredGradeLevel } from "@aivo/grade-placement";
import { learners } from "@/server/db/schema";
import { callIdentity } from "@/server/services/family/identity-upstream";
import { isGradeSource } from "@/server/services/family/learner-onboarding";
import type { Db } from "@/server/db/client";

/** The canonical fields this sync reads (GET /api/users/learners, identity-svc). */
export interface CanonicalLearner {
  id: string;
  name?: unknown;
  gradeLevel?: unknown;
  gradeSource?: unknown;
  gradeSchoolYear?: unknown;
  gradeRuleVersion?: unknown;
  needsGradeConfirmation?: unknown;
  /** Present only for a guardian of the learner; `null` means none on file. */
  dateOfBirth?: unknown;
}

export interface LocalPlacementRow {
  id: string;
  firstName: string;
  lastName: string;
  grade: string;
  dateOfBirth?: string | null;
  gradeSource?: string | null;
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  gradeNeedsConfirmation?: boolean | null;
}

/** Only ever SETS a value; this sync never writes a null. */
export interface PlacementPatch {
  firstName?: string;
  lastName?: string;
  grade?: string;
  dateOfBirth?: string;
  gradeSource?: string;
  gradeSchoolYear?: string;
  gradeRuleVersion?: string;
  gradeNeedsConfirmation?: boolean;
}

const DOB_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The columns of `row` that differ from the canonical learner. Pure. A
 * canonical value this code cannot read (unknown grade spelling, malformed
 * date, missing field) changes nothing — the local value is never cleared
 * on a guess. The one deliberate clear: a canonical `dateOfBirth: null`
 * (the guardian's own answer that none is on file) is not copied either,
 * because a locally-entered date is still the better display fact.
 */
export function placementPatch(row: LocalPlacementRow, canonical: CanonicalLearner): PlacementPatch {
  const patch: PlacementPatch = {};

  if (typeof canonical.name === "string" && canonical.name.trim()) {
    const [firstName, ...rest] = canonical.name.trim().split(/\s+/);
    const lastName = rest.join(" ");
    if (firstName && firstName !== row.firstName) patch.firstName = firstName;
    if (firstName && lastName !== row.lastName) patch.lastName = lastName;
  }

  const grade = parseStoredGradeLevel(canonical.gradeLevel);
  if (grade) {
    const stored = toStoredGradeLevel(grade);
    if (stored !== row.grade) patch.grade = stored;
    // Provenance travels with the grade it describes.
    const source = isGradeSource(canonical.gradeSource) ? canonical.gradeSource : null;
    if (source && source !== (row.gradeSource ?? null)) patch.gradeSource = source;
    if (typeof canonical.gradeSchoolYear === "string" && canonical.gradeSchoolYear !== (row.gradeSchoolYear ?? null)) {
      patch.gradeSchoolYear = canonical.gradeSchoolYear;
    }
    if (typeof canonical.gradeRuleVersion === "string" && canonical.gradeRuleVersion !== (row.gradeRuleVersion ?? null)) {
      patch.gradeRuleVersion = canonical.gradeRuleVersion;
    }
    if (typeof canonical.needsGradeConfirmation === "boolean" && canonical.needsGradeConfirmation !== (row.gradeNeedsConfirmation === true)) {
      patch.gradeNeedsConfirmation = canonical.needsGradeConfirmation;
    }
  }

  if (typeof canonical.dateOfBirth === "string" && DOB_RE.test(canonical.dateOfBirth) && canonical.dateOfBirth !== (row.dateOfBirth ?? null)) {
    patch.dateOfBirth = canonical.dateOfBirth;
  }
  return patch;
}

/** identity-svc's learners for this actor, or null when it cannot be asked. */
export async function fetchCanonicalLearners(actor: { id: string; role: string }): Promise<CanonicalLearner[] | null> {
  const res = await callIdentity(actor, "GET", ["api", "users", "learners"]);
  if (res.kind !== "response" || res.status !== 200) return null;
  const json = res.json as unknown;
  const list = Array.isArray(json)
    ? json
    : json && typeof json === "object" && Array.isArray((json as { data?: unknown }).data)
      ? (json as { data: unknown[] }).data
      : null;
  if (!list) return null;
  return list.filter((l): l is CanonicalLearner => !!l && typeof l === "object" && typeof (l as { id?: unknown }).id === "string");
}

/**
 * Apply the canonical placement to the given local rows: writes the changed
 * columns (tenant-scoped) and returns the rows as they now stand. Never
 * throws; a failed write leaves that row as it was read.
 */
export async function refreshLocalPlacement<T extends LocalPlacementRow>(
  db: Db,
  actor: { id: string; role: string; tenantId: string },
  rows: T[],
): Promise<T[]> {
  if (rows.length === 0) return rows;
  let canonical: CanonicalLearner[] | null = null;
  try {
    canonical = await fetchCanonicalLearners(actor);
  } catch {
    canonical = null;
  }
  if (!canonical || canonical.length === 0) return rows;
  const byId = new Map(canonical.map((c) => [c.id, c]));
  const out: T[] = [];
  for (const row of rows) {
    const match = byId.get(row.id);
    const patch = match ? placementPatch(row, match) : {};
    if (Object.keys(patch).length === 0) {
      out.push(row);
      continue;
    }
    try {
      await db
        .update(learners)
        .set(patch)
        .where(and(eq(learners.id, row.id), eq(learners.tenantId, actor.tenantId)));
      out.push({ ...row, ...patch });
    } catch {
      out.push(row);
    }
  }
  return out;
}
