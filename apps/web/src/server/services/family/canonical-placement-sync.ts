/**
 * The parent roster's read-back of the canonical learner record in
 * identity-svc: name, grade and its provenance, date of birth and age.
 *
 * Why: the parent list reads the web BFF's LOCAL row (aivo_web.learners), but
 * every edit (child settings, grade confirmation, the school-year rollover)
 * is written to identity-svc only. The local row was inserted once at create
 * and never refreshed, so the list kept showing the creation-time grade and
 * age after a parent changed the date of birth or the grade. And a learner
 * that exists only in family-svc has no local row at all, so the roster had
 * nothing to state a grade or an age from.
 *
 * One canonical read per request (readCanonicalPlacements) serves both uses:
 *   - refreshLocalPlacement copies what differs onto the guardian's own local
 *     rows and returns them as they now stand;
 *   - familyOnlyPlacement gives a learner with no local row its placement
 *     fields, or says that they could not be read.
 * refreshGuardianPlacement is the first of these for the onboarding context,
 * which reads the same local rows (child settings takes the grade source
 * from it); canonicalGradeSourcesOf gives that context the grade source of
 * each learner as identity-svc answered it on that request.
 *
 * Read-time and fail-soft. When identity-svc is unconfigured, unreachable,
 * slow, or answers anything unexpected, there is NO canonical answer: local
 * rows are returned unchanged and a family-only learner is marked
 * `placementUnavailable`. identity-svc's list answers `200 []` on its own
 * internal error, so an empty list (and a learner missing from a non-empty
 * one) means "could not be read", never "has no placement": nothing here
 * clears or overwrites a value because the canonical answer lacked it.
 *
 * Scope. Only a parent's own learners are read: a canonical record is used
 * only when it is in the actor's tenant AND the actor is its parent. For a
 * parent, identity-svc's list also carries learners the parent is merely
 * connected to (as an accepted caregiver, teacher or therapist of another
 * family's child, in any tenant); those never reach either use. The local
 * write is additionally scoped to tenant, row id and guardianship.
 *
 * Read-only sessions. A "View As" session (platform staff acting as the
 * parent) is read-only (lib/auth/impersonation-policy.ts): its unsafe
 * requests are refused, so these GETs must not write for it either. It still
 * reads the canonical record and is shown it; the local row is left as
 * stored (mayWriteLocalMirror, `persist`).
 *
 * Privacy: the date of birth is copied store to store and is never logged
 * here; a failed write is swallowed without its message (Drizzle's error text
 * embeds the query parameters).
 */
import { and, arrayContains, eq } from "drizzle-orm";
import { ageBandForAge, parseCalendarDate, parseStoredGradeLevel, toStoredGradeLevel, type GradeSource } from "@aivo/grade-placement";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import type { Learner } from "@/lib/contracts/types";
import { getServiceSession } from "@/lib/services/auth";
import type { Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { callIdentity } from "@/server/services/family/identity-upstream";
import { gradeAge, gradeBand } from "@/server/services/family/learner-dto";
import { isGradeSource } from "@/server/services/family/learner-onboarding";

/** The canonical fields this module reads (GET /api/users/learners, identity-svc). */
export interface CanonicalLearner {
  id: string;
  tenantId?: unknown;
  parentId?: unknown;
  name?: unknown;
  gradeLevel?: unknown;
  gradeSource?: unknown;
  gradeSchoolYear?: unknown;
  gradeRuleVersion?: unknown;
  needsGradeConfirmation?: unknown;
  /** Present only for a guardian of the learner; `null` means none on file. */
  dateOfBirth?: unknown;
  /** Completed years from the date of birth; `null` when none is on file. */
  ageYears?: unknown;
  needsDateOfBirth?: unknown;
}

/** The actor's own canonical learners, by id. */
export type CanonicalPlacements = ReadonlyMap<string, CanonicalLearner>;

export interface LocalPlacementRow {
  id: string;
  /** Scope of the row; a row that states neither is never patched without a guarded write. */
  tenantId?: string;
  guardianIds?: string[];
  firstName: string;
  lastName: string;
  grade: string;
  dateOfBirth?: string | null;
  gradeSource?: string | null;
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  gradeNeedsConfirmation?: boolean | null;
}

/**
 * The columns to write. A name, a grade, a date of birth and the
 * confirmation flag are only ever SET. The three provenance texts can also
 * become null, in exactly one case: the grade itself changed and identity-svc
 * sent no value for them (see placementPatch).
 */
export interface PlacementPatch {
  firstName?: string;
  lastName?: string;
  grade?: string;
  dateOfBirth?: string;
  gradeSource?: GradeSource | null;
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  gradeNeedsConfirmation?: boolean;
}

const DOB_RE = /^\d{4}-\d{2}-\d{2}$/;

/** How long the roster waits for identity-svc before it serves what it has. */
export const CANONICAL_READ_TIMEOUT_MS = 4000;

/**
 * The columns of `row` that differ from the canonical learner. Pure.
 *
 * A canonical value this code cannot read (unknown grade spelling, malformed
 * or impossible date, missing field) changes nothing: a local value is never
 * cleared on a guess.
 *
 *   - Name: the first name follows the canonical name. The rest of the name
 *     is copied when there is one; a canonical name with a first name only
 *     leaves the local last name as it is (never emptied).
 *   - Date of birth: a canonical `null` (the guardian's own answer that none
 *     is on file) or an absent field (the viewer is not shown it, as in a
 *     support session) is not copied: a locally stored date is still the
 *     better display fact.
 *   - Grade: copied when readable. Its provenance (source, school year, rule
 *     version, confirmation flag) is the canonical one, never recomputed
 *     here, so a parent's override stays an override. While the grade is
 *     unchanged only readable provenance is copied. When the grade CHANGED,
 *     provenance identity-svc did not send becomes unknown (null): the old
 *     values described the old grade, and keeping them would label the new
 *     grade with a choice nobody made for it.
 */
export function placementPatch(row: LocalPlacementRow, canonical: CanonicalLearner): PlacementPatch {
  const patch: PlacementPatch = {};

  if (typeof canonical.name === "string" && canonical.name.trim()) {
    const [firstName, ...rest] = canonical.name.trim().split(/\s+/);
    const lastName = rest.join(" ");
    if (firstName && firstName !== row.firstName) patch.firstName = firstName;
    if (lastName && lastName !== row.lastName) patch.lastName = lastName;
  }

  const grade = parseStoredGradeLevel(canonical.gradeLevel);
  if (grade) {
    const stored = toStoredGradeLevel(grade);
    if (stored !== row.grade) patch.grade = stored;
    const gradeChanged = parseStoredGradeLevel(row.grade) !== grade;

    const source = isGradeSource(canonical.gradeSource) ? canonical.gradeSource : null;
    if (source !== (row.gradeSource ?? null) && (source !== null || gradeChanged)) patch.gradeSource = source;
    const schoolYear = typeof canonical.gradeSchoolYear === "string" && canonical.gradeSchoolYear ? canonical.gradeSchoolYear : null;
    if (schoolYear !== (row.gradeSchoolYear ?? null) && (schoolYear !== null || gradeChanged)) patch.gradeSchoolYear = schoolYear;
    const ruleVersion = typeof canonical.gradeRuleVersion === "string" && canonical.gradeRuleVersion ? canonical.gradeRuleVersion : null;
    if (ruleVersion !== (row.gradeRuleVersion ?? null) && (ruleVersion !== null || gradeChanged)) patch.gradeRuleVersion = ruleVersion;
    if (typeof canonical.needsGradeConfirmation === "boolean" && canonical.needsGradeConfirmation !== (row.gradeNeedsConfirmation === true)) {
      patch.gradeNeedsConfirmation = canonical.needsGradeConfirmation;
    }
  }

  if (
    typeof canonical.dateOfBirth === "string" &&
    DOB_RE.test(canonical.dateOfBirth) &&
    parseCalendarDate(canonical.dateOfBirth).ok &&
    canonical.dateOfBirth !== (row.dateOfBirth ?? null)
  ) {
    patch.dateOfBirth = canonical.dateOfBirth;
  }
  return patch;
}

/**
 * The actor's own learners as identity-svc holds them, by id; null when
 * there is no canonical answer to use.
 *
 * Null covers every way of not knowing: the actor is not a parent (the list
 * for other roles is not a family's roster and is not asked for),
 * identity-svc is unconfigured, unreachable or too slow, it answered other
 * than 200 or with a body this cannot read, or nothing in the answer is the
 * actor's own (an older identity-svc answered `200 []` on an internal error;
 * since D9 that is a 503, which is "other than 200" above).
 * Never throws.
 */
export async function readCanonicalPlacements(actor: { id: string; role: string; tenantId: string }): Promise<CanonicalPlacements | null> {
  if (actor.role !== "parent" || !actor.id || !actor.tenantId) return null;
  let json: unknown;
  try {
    const res = await callIdentity(actor, "GET", ["api", "users", "learners"], { timeoutMs: CANONICAL_READ_TIMEOUT_MS });
    if (res.kind !== "response" || res.status !== 200) return null;
    json = res.json;
  } catch {
    return null;
  }
  const list = Array.isArray(json)
    ? json
    : json && typeof json === "object" && Array.isArray((json as { data?: unknown }).data)
      ? (json as { data: unknown[] }).data
      : null;
  if (!list) return null;
  const mine = new Map<string, CanonicalLearner>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const learner = item as CanonicalLearner;
    if (typeof learner.id !== "string" || !learner.id) continue;
    // Fail closed: a record with no tenant or no parent on it is not used.
    if (learner.tenantId !== actor.tenantId || learner.parentId !== actor.id) continue;
    mine.set(learner.id, learner);
  }
  return mine.size > 0 ? mine : null;
}

/**
 * Whether this request may write the local mirror.
 *
 * A "View As" session is read-only: every unsafe request it makes is
 * refused (middleware and BFF), and a GET must not change stored data for
 * it either. Fail closed: a session that cannot be read may not write.
 * Never throws.
 */
export async function mayWriteLocalMirror(): Promise<boolean> {
  try {
    const session = await getServiceSession();
    return !!session && !isImpersonationSessionData(session);
  } catch {
    return false;
  }
}

/** The audit action of a local mirror write that changed a row (O31). */
export const MIRROR_SYNC_AUDIT_ACTION = "learner_mirror_synced";

/**
 * Which read wrote the mirror, for the audit event (O31). Only the parent
 * roster and the onboarding context audit their mirror writes.
 */
export type MirrorSyncVia = "parent_roster" | "onboarding_context";

/**
 * Apply the canonical placement to the guardian's local rows and return the
 * rows as they now stand. Never throws.
 *
 * `persist: true` writes the changed columns. The write names the row id,
 * the actor's tenant and the actor as a guardian of the row, so a row this
 * actor does not guard is never written whatever the caller passed in. A
 * write that fails or matches no row leaves that row exactly as it was read.
 *
 * `audit` (O31): each write that changes a row appends ONE audit event,
 * `learner_mirror_synced` on `learner/<id>`, in the same transaction as the
 * write, so a row is never changed without its event (a failed append
 * undoes the write and the row is returned as read). The event names the
 * changed columns and the read that wrote them, never their values: the
 * name and the date of birth stay out of the audit log. A read that changes
 * nothing, a row the write did not match, and `persist: false` append
 * nothing.
 *
 * `persist: false` (a read-only session) writes nothing: the canonical
 * values are laid over the returned rows only, under the same scope rule,
 * checked on the row itself.
 */
export async function refreshLocalPlacement<T extends LocalPlacementRow>(
  db: Db,
  actor: { id: string; tenantId: string },
  rows: T[],
  canonical: CanonicalPlacements | null,
  opts: { persist: boolean; audit?: { actorRole: string; via: MirrorSyncVia } },
): Promise<T[]> {
  if (!canonical || canonical.size === 0 || rows.length === 0) return rows;
  const out: T[] = [];
  for (const row of rows) {
    const match = canonical.get(row.id);
    const patch = match ? placementPatch(row, match) : {};
    if (Object.keys(patch).length === 0) {
      out.push(row);
      continue;
    }
    if (!opts.persist) {
      const guarded = row.tenantId === actor.tenantId && Array.isArray(row.guardianIds) && row.guardianIds.includes(actor.id);
      out.push(guarded ? { ...row, ...patch } : row);
      continue;
    }
    const audit = opts.audit;
    const write = async (tx: Db) => {
      const written = await tx
        .update(learners)
        .set(patch)
        .where(and(
          eq(learners.id, row.id),
          eq(learners.tenantId, actor.tenantId),
          arrayContains(learners.guardianIds, [actor.id]),
        ))
        .returning({ id: learners.id });
      if (written.length > 0 && audit) {
        await appendAudit(tx, {
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole: audit.actorRole,
          action: MIRROR_SYNC_AUDIT_ACTION,
          resource: `learner/${row.id}`,
          subjectId: row.id,
          details: { via: audit.via, source: "identity-svc", fields: Object.keys(patch).sort() },
        });
      }
      return written.length > 0;
    };
    try {
      const changed = audit ? await db.transaction((tx) => write(tx as unknown as Db)) : await write(db);
      out.push(changed ? { ...row, ...patch } : row);
    } catch {
      out.push(row);
    }
  }
  return out;
}

/**
 * For a reader of the guardian's local rows other than the roster (the
 * onboarding context): bring those rows up to date before they are read.
 * The same read-back, with the same scope and the same fail-soft rule: with
 * no canonical answer, or if anything here fails, the rows stay as they are.
 * Returns the canonical answer it read (null when there was none), so the
 * caller does not ask identity-svc twice. A read-only session (see
 * mayWriteLocalMirror) gets that answer and the rows are left as stored.
 * Each row the write changes appends one audit event (O31, see
 * refreshLocalPlacement). Never throws.
 */
export async function refreshGuardianPlacement(
  db: Db,
  actor: { id: string; role: string; tenantId: string },
  opts: { auditVia: MirrorSyncVia },
): Promise<CanonicalPlacements | null> {
  const canonical = await readCanonicalPlacements(actor);
  if (!canonical) return null;
  if (!(await mayWriteLocalMirror())) return canonical;
  try {
    const rows = await db
      .select()
      .from(learners)
      .where(and(eq(learners.tenantId, actor.tenantId), arrayContains(learners.guardianIds, [actor.id])));
    await refreshLocalPlacement(db, actor, rows, canonical, {
      persist: true,
      audit: { actorRole: actor.role, via: opts.auditVia },
    });
  } catch {
    // Fail-soft: the caller reads the rows as they are.
  }
  return canonical;
}

/**
 * The recorded grade source of each of the actor's own canonical learners,
 * by learner id, as identity-svc answered it on this request. Pure.
 *
 * Child settings must know whether the grade on file is the parent's
 * explicit override before a new date of birth may move it, and only this
 * answer says so for certain: a local row can be stale (it is refreshed on
 * a read, and not at all for a co-guardian who is not the learner's parent
 * in identity-svc), a learner known only to family-svc has no local row,
 * and the family-svc detail read carries no grade source.
 *
 * `null` is identity-svc's own answer that no source is recorded. A record
 * that does not state one, or states one this build does not recognize, is
 * left OUT, so the client treats it as not known and keeps the grade (fail
 * closed), as it does for a learner that is not in the answer at all.
 *
 * Returns null when there is no canonical answer or nothing to state.
 */
export function canonicalGradeSourcesOf(canonical: CanonicalPlacements | null): Record<string, GradeSource | null> | null {
  if (!canonical) return null;
  const out: Record<string, GradeSource | null> = {};
  let any = false;
  for (const [id, learner] of canonical) {
    const source = learner.gradeSource;
    if (source === null) out[id] = null;
    else if (isGradeSource(source)) out[id] = source;
    else continue;
    any = true;
  }
  return any ? out : null;
}

/** The placement fields of the roster DTO. */
export type RosterPlacement = Pick<
  Learner,
  | "age"
  | "gradeBand"
  | "gradeLevel"
  | "gradeSource"
  | "gradeSchoolYear"
  | "gradeRuleVersion"
  | "ageYears"
  | "ageBand"
  | "needsGradeConfirmation"
  | "needsDateOfBirth"
  | "requiresParentConsent"
  | "placementUnavailable"
>;

/**
 * Placement for a roster learner that has no local row (it exists only in
 * family-svc), from the canonical record. Pure.
 *
 * Mirrors toLearnerDto: `gradeBand` (content) comes from the grade; `age` is
 * the real age when a date of birth is on file, else the grade estimate. The
 * date of birth itself is not read here (the DTO never carries it, and
 * identity-svc sends it to guardians only): the age comes from the canonical
 * `ageYears`, and the age band from that age by the shared rule.
 * `requiresParentConsent` is the under-13 rule on that age, and stays on
 * when no date is on file.
 *
 * With no canonical record, or one that states neither a readable grade nor
 * an age, the answer is `placementUnavailable`: the placeholders `age: 0` and
 * `gradeBand: ""` are then not facts and no placement field is invented.
 */
export function familyOnlyPlacement(canonical: CanonicalLearner | undefined): RosterPlacement {
  const unavailable: RosterPlacement = { age: 0, gradeBand: "", placementUnavailable: true };
  if (!canonical) return unavailable;
  const grade = parseStoredGradeLevel(canonical.gradeLevel);
  const gradeLevel = grade ? toStoredGradeLevel(grade) : null;
  const ageYears =
    typeof canonical.ageYears === "number" && Number.isInteger(canonical.ageYears) && canonical.ageYears >= 0 ? canonical.ageYears : null;
  if (gradeLevel === null && ageYears === null) return unavailable;
  return {
    age: ageYears ?? (gradeLevel ? gradeAge(gradeLevel) : 0),
    gradeBand: gradeLevel ? gradeBand(gradeLevel) : "",
    ...(gradeLevel
      ? {
          gradeLevel,
          gradeSource: isGradeSource(canonical.gradeSource) ? canonical.gradeSource : null,
          gradeSchoolYear: typeof canonical.gradeSchoolYear === "string" && canonical.gradeSchoolYear ? canonical.gradeSchoolYear : null,
          gradeRuleVersion: typeof canonical.gradeRuleVersion === "string" && canonical.gradeRuleVersion ? canonical.gradeRuleVersion : null,
          ...(typeof canonical.needsGradeConfirmation === "boolean" ? { needsGradeConfirmation: canonical.needsGradeConfirmation } : {}),
        }
      : {}),
    ageYears,
    ageBand: ageYears === null ? null : ageBandForAge(ageYears),
    needsDateOfBirth: typeof canonical.needsDateOfBirth === "boolean" ? canonical.needsDateOfBirth : ageYears === null,
    requiresParentConsent: ageYears === null || ageYears < 13,
  };
}
