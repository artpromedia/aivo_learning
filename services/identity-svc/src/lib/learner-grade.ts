/**
 * Date of birth and grade placement for identity-svc learners
 * (docs/onboarding/dob-grade-design.md). identity-svc is the authority; the
 * web BFF forwards to it. Every rule here comes from @aivo/grade-placement
 * (pure, versioned): date validation, the suggested grade, the grade source,
 * the age band and the under-13 / minor rules. Nothing here builds a `Date`
 * from a date of birth.
 *
 * Privacy:
 *   - a date of birth is returned ONLY to the learner's guardians (the parent
 *     of record, an ACCEPTED/ACTIVE co-parent seat or an ACCEPTED guardian
 *     grant — the guardian clause of the shared resolver,
 *     packages/db/src/learner-access.ts). Every other viewer gets
 *     `ageYears` and `ageBand` and no date;
 *   - a date of birth is never logged and never written to audit `details`
 *     (callers record `ageBand`); `safeErrorForLog` strips query parameters
 *     from database errors before they reach a log line.
 */
import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { learnerAccessGrants, learnerParents, learners } from "@aivo/db";
import {
  DEFAULT_AGE_RANGE,
  DEFAULT_SCHOOL_YEAR_START,
  GRADES_IN_LEGACY_BAND,
  GRADE_RULE_VERSION,
  ageBandForAge,
  ageYearsOn,
  classifyGradeInput,
  isMinor,
  isUnder13,
  parseCalendarDate,
  parseDateOfBirth,
  parseStoredGradeLevel,
  resolveGradeForCreate,
  resolveLocation,
  schoolYearFor,
  todayUtc,
  type AgeBand,
  type ExactGrade,
  type GradeResolutionError,
  type GradeSource,
  type LocationInput,
  type PlacementOptions,
} from "@aivo/grade-placement";

export const GRADE_SOURCES: readonly GradeSource[] = [
  "suggested_auto",
  "suggested_confirmed",
  "parent_selected",
  "parent_override",
  "legacy_band",
  "legacy_default",
];

/** Grade sources where the parent chose the grade (nothing left to confirm). */
const PARENT_CHOSEN: ReadonlySet<string> = new Set(["suggested_confirmed", "parent_selected", "parent_override"]);

/** The values apps/web sends today (`unknown` is stored as NULL: needs review). */
export const SCHOOLING_MODES = ["in_school", "homeschool", "hybrid", "not_in_school"] as const;
export const SCHOOLING_MODE_INPUTS = [...SCHOOLING_MODES, "unknown"] as const;

// --------------------------------------------------------------- config

const MONTH_DAY = /^(\d{2})-(\d{2})$/;

/** `MM-DD` from AIVO_SCHOOL_YEAR_START (default 08-01); null when the value is not a real month-day. */
export function parseSchoolYearStart(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim() || DEFAULT_SCHOOL_YEAR_START;
  const m = MONTH_DAY.exec(value);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  // Checked against a common year: a 02-29 start would not exist most years.
  const probe = parseCalendarDate(`2001-${m[1]}-${m[2]}`);
  if (!probe.ok || month < 1 || month > 12 || day < 1) return null;
  return value;
}

let warnedBadStart = false;
/** The configured school-year start for request handling (falls back to 08-01, loudly). */
export function schoolYearStartFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  const parsed = parseSchoolYearStart(env.AIVO_SCHOOL_YEAR_START);
  if (parsed) return parsed;
  if (!warnedBadStart) {
    warnedBadStart = true;
    console.warn(
      `[identity-svc] AIVO_SCHOOL_YEAR_START must be MM-DD; using ${DEFAULT_SCHOOL_YEAR_START}`,
    );
  }
  return DEFAULT_SCHOOL_YEAR_START;
}

export function placementOptions(extra: Partial<PlacementOptions> = {}): PlacementOptions {
  return { schoolYearStart: schoolYearStartFromEnv(), ...extra };
}

/** Bounds for a date of birth already on file: the child has aged since it was checked. */
const STORED_DOB_BOUNDS = { minAge: 0, maxAge: 120 } as const;

// --------------------------------------------------------------- errors

export interface TypedRefusal {
  status: 400;
  body: { code: string; error: string; detail?: string; retryable: false };
}

const DOB_MESSAGES: Record<string, string> = {
  format: "Send the date of birth as YYYY-MM-DD.",
  not_a_date: "That date of birth is not a real calendar date.",
  in_future: "The date of birth cannot be in the future.",
  too_young: `The child must be at least ${DEFAULT_AGE_RANGE.min} years old.`,
  too_old: `The learner must be ${DEFAULT_AGE_RANGE.max} or younger.`,
};

export function refusal(code: string, error: string, detail?: string): TypedRefusal {
  return { status: 400, body: { code, error, ...(detail ? { detail } : {}), retryable: false } };
}

/** The typed 400 for a grade-placement error. Never a 500. */
export function gradeErrorRefusal(error: GradeResolutionError): TypedRefusal {
  switch (error.code) {
    case "INVALID_DATE_OF_BIRTH":
      return refusal(error.code, DOB_MESSAGES[error.detail] ?? "That date of birth is not valid.", error.detail);
    case "GRADE_OR_DOB_REQUIRED":
      return refusal(error.code, "Send the child's date of birth (YYYY-MM-DD) or an exact grade (PreK, K or 1 to 12).");
    case "INVALID_GRADE":
      return refusal(error.code, "Choose a grade from PreK, K or 1 to 12.");
    case "GRADE_RANGE_NOT_ACCEPTED":
      return refusal(
        error.code,
        "Grade ranges are no longer accepted. Send the child's dateOfBirth (YYYY-MM-DD) or an exact grade (PreK, K or 1 to 12).",
        error.detail,
      );
    case "INVALID_LOCATION":
      return refusal(
        error.code,
        'Send location as { "zip": "12345" } (a US ZIP code) or { "country": "GB" } (a two-letter country code).',
        error.detail,
      );
  }
}

// --------------------------------------------------------------- inputs

const US_ZIP = /^\d{5}(?:-\d{4})?$/;
const COUNTRY = /^[A-Za-z]{2}$/;

/**
 * The placement location. An explicit `location` is validated strictly
 * (INVALID_LOCATION); without one, the legacy `zipCode` / `country` fields
 * (curriculum lookup) are used only when they are a US ZIP or a two-letter
 * country code, and otherwise ignored (the default rule applies).
 */
export function placementLocation(body: {
  location?: unknown;
  zipCode?: unknown;
  country?: unknown;
}): { ok: true; location: LocationInput | null } | { ok: false; refusal: TypedRefusal } {
  if (body.location !== undefined && body.location !== null) {
    const loc = body.location as Record<string, unknown>;
    const shapeOk =
      typeof loc === "object" &&
      !Array.isArray(loc) &&
      (loc.zip === undefined || loc.zip === null || typeof loc.zip === "string") &&
      (loc.country === undefined || loc.country === null || typeof loc.country === "string");
    if (!shapeOk) return { ok: false, refusal: gradeErrorRefusal({ code: "INVALID_LOCATION", detail: "location_shape" }) };
    const input: LocationInput = {
      ...(typeof loc.zip === "string" && loc.zip !== "" ? { zip: loc.zip } : {}),
      ...(typeof loc.country === "string" && loc.country !== "" ? { country: loc.country } : {}),
    };
    const resolved = resolveLocation(input);
    if (!resolved.ok) return { ok: false, refusal: gradeErrorRefusal({ code: "INVALID_LOCATION", detail: resolved.detail }) };
    return { ok: true, location: input.zip || input.country ? input : null };
  }
  const zip = typeof body.zipCode === "string" ? body.zipCode.trim() : "";
  if (US_ZIP.test(zip)) return { ok: true, location: { zip } };
  const country = typeof body.country === "string" ? body.country.trim() : "";
  if (COUNTRY.test(country)) return { ok: true, location: { country } };
  return { ok: true, location: null };
}

/** `unknown` → null (needs review); undefined when absent; refusal when not one of the values. */
export function parseSchoolingMode(
  raw: unknown,
): { ok: true; value: string | null | undefined } | { ok: false; refusal: TypedRefusal } {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: undefined };
  const mode = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if ((SCHOOLING_MODES as readonly string[]).includes(mode)) return { ok: true, value: mode };
  if (mode === "unknown") return { ok: true, value: null };
  return {
    ok: false,
    refusal: refusal("INVALID_SCHOOLING_MODE", `schoolingMode must be one of ${SCHOOLING_MODE_INPUTS.join(", ")}.`),
  };
}

function present(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

// --------------------------------------------------------------- placement

/** The columns a placement writes on `learners`. */
export interface PlacementColumns {
  gradeLevel: string | null;
  gradeSource: GradeSource | null;
  gradeSchoolYear: string | null;
  gradeRuleVersion: string | null;
  gradeNeedsConfirmation: boolean | null;
  dateOfBirth: string | null;
}

/**
 * Placement for a new learner. `gradeOptional` (org provisioning, where the
 * guardian completes the grade later) stores no grade when neither a grade
 * nor a date of birth was sent; the parent path refuses that with
 * GRADE_OR_DOB_REQUIRED.
 */
export function placementForCreate(
  body: { dateOfBirth?: unknown; gradeLevel?: unknown },
  location: LocationInput | null,
  options: { gradeOptional?: boolean; placement?: PlacementOptions } = {},
): { ok: true; columns: PlacementColumns } | { ok: false; refusal: TypedRefusal } {
  const opts = options.placement ?? placementOptions();
  if (options.gradeOptional && !present(body.dateOfBirth) && !present(body.gradeLevel)) {
    return {
      ok: true,
      columns: {
        gradeLevel: null,
        gradeSource: null,
        gradeSchoolYear: null,
        gradeRuleVersion: null,
        gradeNeedsConfirmation: null,
        dateOfBirth: null,
      },
    };
  }
  const r = resolveGradeForCreate({ dateOfBirth: body.dateOfBirth, grade: body.gradeLevel, location }, opts);
  if (!r.ok) return { ok: false, refusal: gradeErrorRefusal(r.error) };
  return {
    ok: true,
    columns: {
      gradeLevel: r.value.gradeLevel,
      gradeSource: r.value.gradeSource,
      gradeSchoolYear: r.value.schoolYear,
      gradeRuleVersion: r.value.ruleVersion,
      gradeNeedsConfirmation: r.value.needsGradeConfirmation,
      dateOfBirth: r.value.dateOfBirth,
    },
  };
}

/** A stored date of birth as `YYYY-MM-DD` (tolerates a driver `Date` at UTC midnight). */
export function storedDateOfBirth(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const s = String(value).slice(0, 10);
  return parseCalendarDate(s).ok ? s : null;
}

export interface StoredLearnerPlacement {
  gradeLevel?: string | null;
  gradeSource?: string | null;
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  gradeNeedsConfirmation?: boolean | null;
  dateOfBirth?: unknown;
  zipCode?: string | null;
  country?: string | null;
}

/**
 * Placement for an update (PUT /api/users/learners/:id). Returns the columns
 * to write (only the ones that change) or a typed refusal.
 *
 * - `gradeLevel` sent: validated like a create; the grade source is set
 *   against the suggestion from the date of birth (the new one, or the one
 *   on file): suggested_confirmed / parent_selected / parent_override.
 *   A legacy band code whose band already holds the learner's exact grade
 *   is no change (the old edit forms resend the band of the current grade).
 * - only `dateOfBirth` sent: the grade is kept (a learner with no grade at
 *   all gets the suggested one, `suggested_auto`); needsDateOfBirth clears
 *   and needsGradeConfirmation is recomputed: false when the parent chose
 *   the grade, otherwise true unless the kept grade IS the cutoff-rule
 *   suggestion.
 */
export function placementForUpdate(
  current: StoredLearnerPlacement,
  body: { dateOfBirth?: unknown; gradeLevel?: unknown; location?: unknown },
  options: { placement?: PlacementOptions } = {},
): { ok: true; columns: Partial<PlacementColumns> } | { ok: false; refusal: TypedRefusal } {
  const opts = options.placement ?? placementOptions();
  const loc = placementLocation({ location: body.location, zipCode: current.zipCode, country: current.country });
  if (!loc.ok) return loc;
  const location = loc.location;

  let newDob: string | null = null;
  if (present(body.dateOfBirth)) {
    const parsed = parseDateOfBirth(body.dateOfBirth, opts);
    if (!parsed.ok) return { ok: false, refusal: gradeErrorRefusal({ code: "INVALID_DATE_OF_BIRTH", detail: parsed.detail }) };
    newDob = parsed.dateOfBirth;
  }
  const storedDob = storedDateOfBirth(current.dateOfBirth);
  const currentGrade = parseStoredGradeLevel(current.gradeLevel);

  let gradeChange = present(body.gradeLevel);
  if (gradeChange) {
    const input = classifyGradeInput(body.gradeLevel);
    if (input.kind === "legacy_band" && currentGrade && GRADES_IN_LEGACY_BAND[input.band].includes(currentGrade)) {
      gradeChange = false;
    }
  }

  if (gradeChange) {
    const dob = newDob ?? storedDob;
    const r = resolveGradeForCreate(
      { dateOfBirth: dob, grade: body.gradeLevel, location },
      newDob ? opts : { ...opts, ...STORED_DOB_BOUNDS },
    );
    if (!r.ok) return { ok: false, refusal: gradeErrorRefusal(r.error) };
    return {
      ok: true,
      columns: {
        gradeLevel: r.value.gradeLevel,
        gradeSource: r.value.gradeSource,
        gradeSchoolYear: r.value.schoolYear,
        gradeRuleVersion: r.value.ruleVersion,
        gradeNeedsConfirmation: r.value.needsGradeConfirmation,
        ...(newDob ? { dateOfBirth: newDob } : {}),
      },
    };
  }

  if (!newDob) {
    // Nothing to place (no grade change, no new date). An explicit location
    // was still validated above, so a bad one is refused, not ignored.
    return { ok: true, columns: {} };
  }

  // The automatic placement for this date (the package's own rule for when
  // the parent is asked: near the cutoff, the default rule, a district that
  // may set its own date, too young or past grade 12).
  const auto = resolveGradeForCreate({ dateOfBirth: newDob, location }, opts);
  if (!auto.ok) return { ok: false, refusal: gradeErrorRefusal(auto.error) };
  if (current.gradeLevel === null || current.gradeLevel === undefined || current.gradeLevel === "") {
    return {
      ok: true,
      columns: {
        dateOfBirth: newDob,
        gradeLevel: auto.value.gradeLevel,
        gradeSource: auto.value.gradeSource,
        gradeSchoolYear: auto.value.schoolYear,
        gradeRuleVersion: auto.value.ruleVersion,
        gradeNeedsConfirmation: auto.value.needsGradeConfirmation,
      },
    };
  }
  const parentChose = typeof current.gradeSource === "string" && PARENT_CHOSEN.has(current.gradeSource);
  const keptIsTheRule = currentGrade !== null && currentGrade === auto.value.grade && !auto.value.needsGradeConfirmation;
  return { ok: true, columns: { dateOfBirth: newDob, gradeNeedsConfirmation: parentChose ? false : !keptIsTheRule } };
}

// --------------------------------------------------------------- age rules

/** Completed years on `today` (UTC); null without a usable date. */
export function ageYearsFromDob(dob: unknown, today: string = todayUtc()): number | null {
  const s = storedDateOfBirth(dob);
  if (!s) return null;
  const birth = parseCalendarDate(s);
  const on = parseCalendarDate(today);
  if (!birth.ok || !on.ok) return null;
  return ageYearsOn(birth.date, on.date);
}

/** Under-13 consent rule: the real date when present; no date keeps the safe default (treated as under 13). */
export function requiresParentConsentFor(dob: unknown): boolean {
  const s = storedDateOfBirth(dob);
  return s ? isUnder13(s) : true;
}

/** Minor status: the real date when present; no date is treated as a minor (safe default). */
export function isMinorLearner(dob: unknown): boolean {
  const s = storedDateOfBirth(dob);
  return s ? isMinor(s) : true;
}

export function ageBandFromDob(dob: unknown): AgeBand | null {
  const age = ageYearsFromDob(dob);
  return age === null ? null : ageBandForAge(age);
}

// --------------------------------------------------------------- reads

export interface PresentedPlacement {
  gradeSource: string | null;
  gradeSchoolYear: string | null;
  gradeRuleVersion: string | null;
  ageYears: number | null;
  ageBand: AgeBand | null;
  needsGradeConfirmation: boolean;
  needsDateOfBirth: boolean;
  locationNeedsConfirmation: boolean;
  dateOfBirth?: string | null;
}

/** needsGradeConfirmation: the stored flag, else derived from the grade source (legacy rows). */
export function needsGradeConfirmationFor(row: StoredLearnerPlacement): boolean {
  if (typeof row.gradeNeedsConfirmation === "boolean") return row.gradeNeedsConfirmation;
  const source = row.gradeSource ?? null;
  if (source === "legacy_band" || source === "legacy_default") return true;
  return source === null && storedDateOfBirth(row.dateOfBirth) === null;
}

/**
 * Every learner response goes through here. The date of birth is included
 * ONLY when `includeDateOfBirth` (the viewer is one of the learner's
 * guardians); the internal confirmation column is never sent as is.
 */
export function presentLearner<T extends Record<string, any>>(
  row: T,
  options: { includeDateOfBirth: boolean },
): Omit<T, "dateOfBirth" | "gradeNeedsConfirmation"> & PresentedPlacement {
  if (!row || typeof row !== "object") return row as any;
  const { dateOfBirth: rawDob, gradeNeedsConfirmation: _flag, ...rest } = row;
  const dob = storedDateOfBirth(rawDob);
  const ageYears = ageYearsFromDob(dob);
  return {
    ...(rest as any),
    ...(options.includeDateOfBirth ? { dateOfBirth: dob } : {}),
    gradeSource: row.gradeSource ?? null,
    gradeSchoolYear: row.gradeSchoolYear ?? null,
    gradeRuleVersion: row.gradeRuleVersion ?? null,
    ageYears,
    ageBand: ageYears === null ? null : ageBandForAge(ageYears),
    needsGradeConfirmation: needsGradeConfirmationFor(row),
    needsDateOfBirth: dob === null,
    locationNeedsConfirmation: row.country === null || row.country === undefined || row.country === "",
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The verified viewer of a learner response. */
export interface LearnerViewer {
  sub?: unknown;
  /** Support sessions (impersonation) carry the acting staff member; they never see a date of birth. */
  act?: unknown;
  imp_sid?: unknown;
}

/**
 * The learners (of `learnerIds`) the viewer is a guardian of — the guardian
 * clause of packages/db/src/learner-access.ts resolveLearnerAccess, batched:
 * learners.parent_id, an ACCEPTED/ACTIVE learner_parents seat, or an
 * ACCEPTED, effective, unexpired `guardian` grant.
 */
export async function guardianLearnerIds(db: any, viewer: LearnerViewer, learnerIds: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const viewerId = typeof viewer?.sub === "string" ? viewer.sub : "";
  if (!UUID_RE.test(viewerId) || viewer.act || viewer.imp_sid) return out;
  const all = Array.from(new Set(learnerIds.filter((id) => typeof id === "string" && UUID_RE.test(id))));
  // Bounded IN lists (a platform-wide listing can hold more ids than one
  // statement may bind).
  for (let i = 0; i < all.length; i += GUARDIAN_LOOKUP_CHUNK) {
    for (const id of await guardianChunk(db, viewerId, all.slice(i, i + GUARDIAN_LOOKUP_CHUNK))) out.add(id);
  }
  return out;
}

const GUARDIAN_LOOKUP_CHUNK = 5000;

async function guardianChunk(db: any, viewerId: string, ids: string[]): Promise<string[]> {
  const out: string[] = [];
  const [parentRows, seatRows, grantRows] = await Promise.all([
    db
      .select({ id: learners.id })
      .from(learners)
      .where(and(inArray(learners.id, ids), eq(learners.parentId, viewerId))),
    db
      .select({ id: learnerParents.learnerId })
      .from(learnerParents)
      .where(
        and(
          inArray(learnerParents.learnerId, ids),
          eq(learnerParents.userId, viewerId),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      ),
    db
      .select({ id: learnerAccessGrants.learnerId })
      .from(learnerAccessGrants)
      .where(
        and(
          inArray(learnerAccessGrants.learnerId, ids),
          eq(learnerAccessGrants.userId, viewerId),
          eq(learnerAccessGrants.relationship, "guardian"),
          eq(learnerAccessGrants.status, "ACCEPTED"),
          lte(learnerAccessGrants.effectiveAt, sql`now()`),
          or(isNull(learnerAccessGrants.expiresAt), gt(learnerAccessGrants.expiresAt, sql`now()`)),
        ),
      ),
  ]);
  for (const r of [...parentRows, ...seatRows, ...grantRows]) if (r?.id) out.push(r.id);
  return out;
}

/** Present a list of learner rows for one viewer (one guardian lookup for the whole list). */
export async function presentLearnersFor<T extends Record<string, any>>(db: any, viewer: LearnerViewer, rows: T[]) {
  const guardianOf = await guardianLearnerIds(
    db,
    viewer,
    rows.map((r) => r?.id),
  );
  return rows.map((row) => presentLearner(row, { includeDateOfBirth: guardianOf.has(row?.id) }));
}

// --------------------------------------------------------------- logging

/** A database error without its query parameters (which can carry a date of birth). */
export function safeErrorForLog(err: unknown): Record<string, unknown> {
  if (!err || typeof err !== "object") return { message: String(err) };
  const e = err as Record<string, any>;
  const cause = e.cause && typeof e.cause === "object" ? e.cause : null;
  const message = typeof e.message === "string" ? e.message.split("\nparams:")[0].replace(/^Failed query:[\s\S]*/, "Failed query") : undefined;
  return {
    name: e.name,
    message,
    code: e.code ?? cause?.code,
    constraint: e.constraint_name ?? e.constraint ?? cause?.constraint_name ?? cause?.constraint,
    statusCode: e.statusCode,
  };
}

export { GRADE_RULE_VERSION, schoolYearFor, type ExactGrade, type GradeSource };
