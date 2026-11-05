/**
 * New school year: move every learner up one school year
 * (docs/onboarding/dob-grade-design.md §6). Driven by
 * scripts/school-year-rollover.ts (dry run by default, `--apply` writes) and
 * the suspended CronJob infra/k8s/base/identity-school-year-rollover.yaml.
 *
 * For each learner whose grade was placed for an EARLIER school year:
 *   - the next grade is @aivo/grade-placement nextSchoolYearGrade: the
 *     child's offset from the age-expected grade is kept when the date of
 *     birth is known, otherwise one grade up; never down;
 *   - grade 12 does not change: the rollover row is written with
 *     `at_top = true` (flagged for the transition track);
 *   - one `grade_rollovers` row per learner per school year (unique), the
 *     learner's grade, school year (and, for `suggested_auto`, the rule
 *     version) and the curriculum grade keys move in ONE transaction with the
 *     brain grade command and the parent's notice on the transactional outbox
 *     (comms-svc /api/comms/internal/in-app-notify, idempotent on eventKey).
 *     A second run in the same school year finds the row and changes nothing.
 *
 * Learners the job does not move (reported, never guessed):
 *   - no grade, or a grade that is not an exact grade (`skipped_no_grade`,
 *     `skipped_unparseable_grade`);
 *   - placed for this school year already (`already_current`);
 *   - placed two or more school years ago (`needs_review`): one step would
 *     be wrong and several would be a guess;
 *   - already rolled this school year (`already_rolled`).
 *
 * Privacy: the plan, the log lines and the notice carry no date of birth.
 */
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { enqueueAdaptiveEvent, gradeRollovers, learners } from "@aivo/db";
import {
  GRADE_RULE_VERSION,
  nextSchoolYearGrade,
  parseStoredGradeLevel,
  schoolYearFor,
  toStoredGradeLevel,
  todayUtc,
} from "@aivo/grade-placement";
import { alignmentAfterGradeChange } from "../services/enrollment-alignment.js";
import { enqueueEnrolledGradeCommand } from "./brain-grade-command.js";
import { placementLocation, storedDateOfBirth } from "./learner-grade.js";
import { GRADE_ROLLOVER_GUARDIAN_EVENT, IDENTITY_SOURCE } from "./staff-invite-operations.js";

export type RolloverStatus =
  | "move_up"
  | "at_top"
  | "already_rolled"
  | "already_current"
  | "needs_review"
  | "skipped_no_grade"
  | "skipped_unparseable_grade"
  /** The write was refused (for example a subject under erasure); nothing changed for this learner. */
  | "failed";

export interface RolloverPlanItem {
  learnerId: string;
  tenantId: string;
  status: RolloverStatus;
  /** The school year the grade was placed for (stored, or the year the learner was created in). */
  placedFor: string | null;
  fromGrade: string | null;
  toGrade: string | null;
  gradeOffset: number | null;
  gradeSource: string | null;
  /** Set when the write was refused (a database error code, never row data). */
  error?: string;
}

export interface RolloverOptions {
  apply: boolean;
  /** `MM-DD` (AIVO_SCHOOL_YEAR_START). */
  schoolYearStart: string;
  /** `YYYY-MM-DD`; defaults to today in UTC. */
  today?: string;
  /** Limit to one tenant. */
  tenantId?: string;
  webBaseUrl?: string;
}

export interface RolloverResult {
  schoolYear: string;
  apply: boolean;
  counts: Record<RolloverStatus, number>;
  /** Rows actually written by this run (0 on a dry run or a rerun). */
  written: number;
  items: RolloverPlanItem[];
}

function startYearOf(label: string | null | undefined): number | null {
  const m = /^(\d{4})-\d{2}$/.exec(String(label ?? ""));
  return m ? Number(m[1]) : null;
}

function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const s = typeof value === "string" ? value.slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function firstName(name: unknown): string {
  const first = String(name ?? "").trim().split(/\s+/)[0];
  return first && first.length <= 60 ? first : "Your learner";
}

function webBase(override?: string): string {
  return (override || process.env.WEB_BASE_URL || process.env.APP_BASE_URL || "https://app.aivolearning.com").replace(/\/$/, "");
}

const EMPTY_COUNTS = (): Record<RolloverStatus, number> => ({
  move_up: 0,
  at_top: 0,
  already_rolled: 0,
  already_current: 0,
  needs_review: 0,
  skipped_no_grade: 0,
  skipped_unparseable_grade: 0,
  failed: 0,
});

/** The plan for one learner row (pure apart from the already-rolled set). */
export function planLearner(
  row: any,
  ctx: { schoolYear: string; startYear: number; schoolYearStart: string; startsOn: string; rolled: Set<string> },
): RolloverPlanItem {
  const base = {
    learnerId: row.id,
    tenantId: row.tenantId,
    fromGrade: row.gradeLevel ?? null,
    toGrade: null,
    gradeOffset: null,
    gradeSource: row.gradeSource ?? null,
  };
  const createdOn = dateOnly(row.createdAt);
  const placedFor: string | null =
    row.gradeSchoolYear ?? (createdOn ? schoolYearFor(createdOn, ctx.schoolYearStart).label : null);
  if (ctx.rolled.has(row.id)) return { ...base, placedFor, status: "already_rolled" };
  if (row.gradeLevel === null || row.gradeLevel === undefined || row.gradeLevel === "") {
    return { ...base, placedFor, status: "skipped_no_grade" };
  }
  const current = parseStoredGradeLevel(row.gradeLevel);
  if (!current) return { ...base, placedFor, status: "skipped_unparseable_grade" };
  const placedYear = startYearOf(placedFor);
  if (placedYear !== null && placedYear >= ctx.startYear) return { ...base, placedFor, status: "already_current" };
  if (placedYear !== null && ctx.startYear - placedYear > 1) return { ...base, placedFor, status: "needs_review" };

  const loc = placementLocation({ zipCode: row.zipCode, country: row.country });
  const next = nextSchoolYearGrade({
    current,
    dateOfBirth: storedDateOfBirth(row.dateOfBirth),
    location: loc.ok ? loc.location : null,
    newSchoolYearStartsOn: ctx.startsOn,
    schoolYearStart: ctx.schoolYearStart,
  });
  if (next.atTop) {
    return { ...base, placedFor, status: "at_top", toGrade: toStoredGradeLevel(current), gradeOffset: next.offset };
  }
  return { ...base, placedFor, status: "move_up", toGrade: toStoredGradeLevel(next.grade), gradeOffset: next.offset };
}

function notice(row: any, item: RolloverPlanItem, schoolYear: string, base: string) {
  const first = firstName(row.name);
  const atTop = item.status === "at_top";
  return {
    parentId: row.parentId,
    learnerId: row.id,
    category: "account",
    template: atTop ? "grade_rollover_at_top" : "grade_rollover",
    title: atTop
      ? `${first} stays in ${item.toGrade} for ${schoolYear}`
      : `${first} is now in ${item.toGrade} for ${schoolYear}`,
    body: atTop
      ? `${first} is in ${item.toGrade}, the last grade, so the grade did not change for the new school year. ` +
        `You can review ${first}'s plan for what comes after school, or change the grade if it is not right.`
      : `For the new school year we moved ${first} up from ${item.fromGrade} to ${item.toGrade}. ` +
        `If that is not right, you can change the grade.`,
    link: `${base}/parent/learners/${row.id}/edit`,
    eventKey: `grade_rollover:${row.id}:${schoolYear}`,
    // Localizable parameters (docs/onboarding/part-b-frontend-requests.md
    // item 1): clients that recognize the template render reviewed copy from
    // these; title and body above stay the English fallbacks.
    params: {
      learnerName: first,
      fromGrade: item.fromGrade ?? item.toGrade!,
      toGrade: item.toGrade!,
      schoolYear,
    },
  };
}

/**
 * Plan (and with `apply`, write) the rollover into the school year that
 * contains `today`. Rerunning is a no-op: each learner's row is unique per
 * school year and the write re-checks it inside its own transaction.
 */
export async function runSchoolYearRollover(db: any, options: RolloverOptions): Promise<RolloverResult> {
  const today = options.today ?? todayUtc();
  const year = schoolYearFor(today, options.schoolYearStart);
  const startsOn = `${year.startYear}-${options.schoolYearStart}`;
  const filters = [isNotNull(learners.id)];
  if (options.tenantId) filters.push(eq(learners.tenantId, options.tenantId));
  const rows = await db.select().from(learners).where(and(...filters));
  const ids = rows.map((r: any) => r.id);
  const rolledRows = ids.length
    ? await db
        .select({ learnerId: gradeRollovers.learnerId })
        .from(gradeRollovers)
        .where(and(eq(gradeRollovers.schoolYear, year.label), inArray(gradeRollovers.learnerId, ids)))
    : [];
  const rolled = new Set<string>(rolledRows.map((r: any) => r.learnerId));
  const ctx = { schoolYear: year.label, startYear: year.startYear, schoolYearStart: options.schoolYearStart, startsOn, rolled };

  const counts = EMPTY_COUNTS();
  const items: RolloverPlanItem[] = [];
  let written = 0;
  const base = webBase(options.webBaseUrl);
  for (const row of rows) {
    const item = planLearner(row, ctx);
    if (options.apply && (item.status === "move_up" || item.status === "at_top")) {
      const wrote = await db.transaction(async (tx: any): Promise<boolean> => {
        const inserted = await tx
          .insert(gradeRollovers)
          .values({
            learnerId: row.id,
            tenantId: row.tenantId,
            schoolYear: year.label,
            fromGrade: row.gradeLevel,
            toGrade: item.toGrade!,
            gradeOffset: item.gradeOffset,
            atTop: item.status === "at_top",
            ruleVersion: GRADE_RULE_VERSION,
            notifiedAt: new Date(),
          })
          .onConflictDoNothing({ target: [gradeRollovers.learnerId, gradeRollovers.schoolYear] })
          .returning({ id: gradeRollovers.id });
        // Another run got here first: nothing else to do.
        if (inserted.length === 0) return false;
        if (item.status === "move_up") {
          const update: Record<string, unknown> = {
            gradeLevel: item.toGrade,
            gradeSchoolYear: year.label,
            updatedAt: new Date(),
          };
          if (row.gradeSource === "suggested_auto") update.gradeRuleVersion = GRADE_RULE_VERSION;
          const alignment = alignmentAfterGradeChange(row.curriculumAlignment ?? null, item.toGrade);
          if (alignment) update.curriculumAlignment = alignment;
          await tx.update(learners).set(update).where(eq(learners.id, row.id));
          if (alignment) {
            await enqueueEnrolledGradeCommand(tx, {
              tenantId: row.tenantId,
              learnerId: row.id,
              gradeLevel: item.toGrade!,
              previousGradeLevel: row.gradeLevel ?? null,
              changeId: `rollover-${year.label}`,
            });
          }
        }
        if (row.parentId) {
          await enqueueAdaptiveEvent(tx, {
            tenantId: row.tenantId,
            learnerId: row.id,
            eventType: GRADE_ROLLOVER_GUARDIAN_EVENT,
            aggregateType: "grade_rollover",
            aggregateId: inserted[0].id,
            payload: notice(row, item, year.label, base),
            sourceService: IDENTITY_SOURCE,
            audience: "comms-svc",
            targetPath: "/api/comms/internal/in-app-notify",
            idempotencyKey: `grade-rollover:${row.id}:${year.label}:${row.parentId}`,
          });
        }
        return true;
      }).catch((err: any) => {
        // One learner's refusal never stops the run; the code names why.
        item.error = String(err?.code ?? err?.cause?.code ?? err?.name ?? "error");
        return null;
      });
      if (wrote === true) written += 1;
      else if (wrote === false) item.status = "already_rolled";
      else item.status = "failed";
    }
    counts[item.status] += 1;
    items.push(item);
  }
  return { schoolYear: year.label, apply: options.apply, counts, written, items };
}
