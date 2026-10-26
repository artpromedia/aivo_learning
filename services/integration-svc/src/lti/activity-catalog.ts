/**
 * IX04 — the AIVO activities a teacher can assign from an LMS (deep linking)
 * and that a launch's AIVO custom parameters may name.
 *
 * Four activity types (LMS_ACTIVITY_TYPES):
 *   - tutor_unit      a tutor's lessons: `<tutorSlug>` or `<tutorSlug>:<unitId>`
 *   - skill_practice  practice on one skill-graph skill: `<skillId>`
 *   - assessment      a per-subject skill check: `skill-check:<subject>`
 *                     (NOT offered yet — see SKILL_CHECKS_ASSIGNABLE)
 *   - homework        homework help with a tutor: `tutor:<tutorSlug>`
 *                     (posts completion only — never a correctness score)
 *
 * The sources are the platform's own catalogues, snapshotted into
 * activity-catalog.data.ts (drift-pinned by __tests__/lti-activity-catalog
 * .test.ts). The catalogue is platform-wide; tenant scoping is enforced by
 * the callers (the deep-link session and the caller's JWT both name the
 * tenant every created assignment belongs to).
 *
 * The platform has no assignable-assessment catalogue yet, so `assessment`
 * activities are the per-subject skill checks derived from the skill
 * catalogue's subjects; assessment-svc records the activity id as the
 * attempt's assessment key when started from an LMS assignment (IX04 §D).
 */
import type { LmsActivityType } from "@aivo/db";
import { CATALOG_SKILLS, CATALOG_TUTORS } from "./activity-catalog.data.js";

export const DEFAULT_SCORE_MAXIMUM = 100;

/** Hard page bound for GET /api/lti/deeplinking/activities. */
export const CATALOG_MAX_PAGE = 200;

/**
 * Skill checks (`assessment` / `skill-check:<subject>`) wait on a
 * server-scored skill check. assessment-svc sends an LMS event for a skill
 * check only when the attempt was scored server-side (its
 * lmsAssessmentActivityId), and AIVO has no server-scored skill-check path
 * yet, so an assignment for one would leave the teacher's gradebook silently
 * empty. While this is false the catalogue neither lists nor resolves them:
 * the deep-link picker never offers one, the `selections` leg of POST
 * /api/lti/deeplinking/select and POST /api/lms/assignments refuse one with
 * SKILL_CHECK_UNASSIGNABLE, and a launch naming one in its custom params
 * upserts nothing. The pre-IX04 `content_items` leg (routes/lti.ts) does not
 * call this gate yet. Flip it once the server-scored skill check ships; the
 * code paths below are kept for it.
 */
export const SKILL_CHECKS_ASSIGNABLE: boolean = false;

/** Why an activity cannot be assigned: it could never post a grade. */
export const SKILL_CHECK_UNASSIGNABLE = "skill_check_not_server_scored";
export const SKILL_CHECK_PREFIX = "skill-check:";

/**
 * The typed reason an (activityType, activityId) pair may not be assigned,
 * or null when nothing rules it out. Checked before the catalogue (POST
 * /api/lms/assignments takes ids the catalogue does not list).
 */
export function unassignableActivityReason(activityType: unknown, activityId: unknown): string | null {
  if (
    !SKILL_CHECKS_ASSIGNABLE &&
    activityType === "assessment" &&
    typeof activityId === "string" &&
    activityId.trim().startsWith(SKILL_CHECK_PREFIX)
  ) {
    return SKILL_CHECK_UNASSIGNABLE;
  }
  return null;
}

export interface CatalogActivity {
  activityType: LmsActivityType;
  activityId: string;
  title: string;
  defaultScoreMaximum: number;
  subject?: string;
  gradeBand?: string;
}

/** Unit ids appended to a tutor slug: short, URL-safe, no markup. */
const UNIT_ID_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;

function humanizeSubject(subject: string): string {
  return subject
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const TUTOR_BY_SLUG = new Map(CATALOG_TUTORS.map((t) => [t.slug, t]));
const SKILL_BY_ID = new Map(CATALOG_SKILLS.map((s) => [s.id, s]));
const SUBJECTS = [...new Set(CATALOG_SKILLS.map((s) => s.subject))].sort();

function buildActivities(): CatalogActivity[] {
  const out: CatalogActivity[] = [];
  for (const t of CATALOG_TUTORS) {
    out.push({
      activityType: "tutor_unit",
      activityId: t.slug,
      title: `${t.name} — ${t.domain}`,
      defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
    });
  }
  for (const s of CATALOG_SKILLS) {
    out.push({
      activityType: "skill_practice",
      activityId: s.id,
      title: s.label,
      defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
      subject: s.subject,
      gradeBand: s.gradeBand,
    });
  }
  for (const subject of SKILL_CHECKS_ASSIGNABLE ? SUBJECTS : []) {
    out.push({
      activityType: "assessment",
      activityId: `${SKILL_CHECK_PREFIX}${subject}`,
      title: `${humanizeSubject(subject)} skill check`,
      defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
      subject,
    });
  }
  for (const t of CATALOG_TUTORS) {
    out.push({
      activityType: "homework",
      activityId: `tutor:${t.slug}`,
      title: `Homework help with ${t.name}`,
      defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
    });
  }
  return out;
}

const ALL_ACTIVITIES: readonly CatalogActivity[] = buildActivities();

export interface CatalogFilter {
  activityType?: LmsActivityType;
  subject?: string;
  /** Case-insensitive substring of the title or id. */
  q?: string;
  limit?: number;
  offset?: number;
}

export function listCatalogActivities(filter: CatalogFilter = {}): {
  activities: CatalogActivity[];
  total: number;
} {
  const q = (filter.q ?? "").trim().toLowerCase().slice(0, 100);
  const matches = ALL_ACTIVITIES.filter(
    (a) =>
      (!filter.activityType || a.activityType === filter.activityType) &&
      (!filter.subject || a.subject === filter.subject) &&
      (!q || a.title.toLowerCase().includes(q) || a.activityId.toLowerCase().includes(q)),
  );
  const limit = Math.min(
    Math.max(1, Math.floor(Number.isFinite(filter.limit) ? Number(filter.limit) : CATALOG_MAX_PAGE)),
    CATALOG_MAX_PAGE,
  );
  const offset = Math.max(0, Math.floor(Number.isFinite(filter.offset) ? Number(filter.offset) : 0));
  return { activities: matches.slice(offset, offset + limit).map((a) => ({ ...a })), total: matches.length };
}

/**
 * The catalogue entry an (activityType, activityId) pair names, or null when
 * it is not an AIVO activity. `tutor_unit` also accepts `<slug>:<unitId>`
 * for a known tutor.
 */
export function resolveCatalogActivity(
  activityType: string,
  activityId: string,
): CatalogActivity | null {
  if (typeof activityId !== "string" || activityId.length === 0 || activityId.length > 256) {
    return null;
  }
  switch (activityType) {
    case "tutor_unit": {
      const sep = activityId.indexOf(":");
      const slug = sep === -1 ? activityId : activityId.slice(0, sep);
      const tutor = TUTOR_BY_SLUG.get(slug);
      if (!tutor) return null;
      if (sep === -1) {
        return {
          activityType: "tutor_unit",
          activityId,
          title: `${tutor.name} — ${tutor.domain}`,
          defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
        };
      }
      const unitId = activityId.slice(sep + 1);
      if (!UNIT_ID_PATTERN.test(unitId)) return null;
      return {
        activityType: "tutor_unit",
        activityId,
        title: `${tutor.name} — ${tutor.domain} (${unitId})`,
        defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
      };
    }
    case "skill_practice": {
      const skill = SKILL_BY_ID.get(activityId);
      return skill
        ? {
            activityType: "skill_practice",
            activityId,
            title: skill.label,
            defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
            subject: skill.subject,
            gradeBand: skill.gradeBand,
          }
        : null;
    }
    case "assessment": {
      if (!SKILL_CHECKS_ASSIGNABLE || !activityId.startsWith(SKILL_CHECK_PREFIX)) return null;
      const subject = activityId.slice(SKILL_CHECK_PREFIX.length);
      return SUBJECTS.includes(subject)
        ? {
            activityType: "assessment",
            activityId,
            title: `${humanizeSubject(subject)} skill check`,
            defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
            subject,
          }
        : null;
    }
    case "homework": {
      if (!activityId.startsWith("tutor:")) return null;
      const tutor = TUTOR_BY_SLUG.get(activityId.slice("tutor:".length));
      return tutor
        ? {
            activityType: "homework",
            activityId,
            title: `Homework help with ${tutor.name}`,
            defaultScoreMaximum: DEFAULT_SCORE_MAXIMUM,
          }
        : null;
    }
    default:
      return null;
  }
}
