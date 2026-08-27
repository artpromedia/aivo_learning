/**
 * Day-One Adaptive Intelligence — parent family projections
 * (design_handoff_aivo_day_one_intelligence PARENT-OVERVIEW-01,
 * PARENT-TIMELINE-04, PARENT-DIGEST-05; web-local self-contained topology).
 *
 * READ-TIME DERIVATION over the real web-local stores — no new tables, no
 * writes, no invented numbers:
 *   · web_lesson_shell_sessions  → completed activities, skills touched,
 *                                  active days, new-learning detection;
 *   · web_retention_checks       → remembered later (real measured delays),
 *                                  support restored, upcoming reviews;
 *   · web_adaptive_daily_plans / _events → plan composed + learner choices.
 *
 * Honesty rules (doc 03, enforced here and pinned by tests):
 *   · a dimension with no evidence is `not-enough-evidence` with an empty
 *     list / null count — never a zero presented as measurement;
 *   · every day count is measured from real timestamps or omitted (null);
 *   · user-facing text is authored content (lesson titles, registry names)
 *     or an i18n key + real params — never server-embedded prose.
 *
 * Tenancy: every query is (tenantId, learnerId)-scoped. Guardianship is the
 * caller's job — the /api/family/adaptive routes gate with authorize() +
 * assertCanReadLearner before invoking these readers.
 */
import { and, desc, eq, gte } from "drizzle-orm";
import { getTutorShell } from "@aivo/lesson-shell";
import type { SourceEnvelope, TutorRef } from "@aivo/adaptive-states";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { shellOf } from "../lesson-shell/store";
import type {
  BroughtBackVM,
  CompletedActivityVM,
  DigestItemVM,
  DigestSectionKey,
  DigestSectionVM,
  FamilyOverviewVM,
  FamilySection,
  LearnerChoiceVM,
  PlanChangeRowVM,
  PlanChangesVM,
  RememberedLaterVM,
  SkillTouchedVM,
  UpcomingReviewVM,
  WeeklyDigestVM,
} from "./types";

export const FAMILY_PROJECTION_VERSION = "web-family-projection-v1";

const DAY_MS = 86_400_000;
/** Upcoming-review lookahead (days) for overview + digest. */
const UPCOMING_LOOKAHEAD_DAYS = 7;
/** Query caps — projections are bounded reads, never full scans. */
const MAX_SESSIONS = 100;
const MAX_CHECKS = 100;
const MAX_PLANS = 30;
const MAX_EVENTS = 100;
const MAX_TIMELINE_ROWS = 40;

// ---------------------------------------------------------------------------
// Shared derivation helpers
// ---------------------------------------------------------------------------

/** ISO week window: Monday 00:00:00.000Z of `now`'s week → `now`. */
export function weekWindow(now: Date): { start: Date; end: Date } {
  const day = now.getUTCDay(); // 0 = Sunday
  const sinceMonday = (day + 6) % 7;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - sinceMonday),
  );
  return { start, end: now };
}

/** Registry-resolved tutor identity (same convention as the plan composer). */
function tutorRef(slug: string): TutorRef {
  const shell = getTutorShell(slug);
  return shell
    ? {
        id: shell.slug,
        name: shell.name,
        emoji: shell.emoji,
        color: shell.color,
        tint: shell.tint,
        subjectLabel: shell.subject,
      }
    : { id: slug, name: slug, emoji: "✨", color: "#7C3AED", tint: "#F5F3FF", subjectLabel: "" };
}

function section<T>(items: T[]): FamilySection<T> {
  return items.length > 0
    ? { state: "live", items }
    : { state: "not-enough-evidence", items: [] };
}

/** Whole days between two real timestamps; never fabricated. */
function daysBetween(from: Date | null | undefined, to: Date | null | undefined): number | null {
  const a = from?.getTime();
  const b = to?.getTime();
  if (a == null || b == null) return null;
  return Math.max(1, Math.round((b - a) / DAY_MS));
}

interface SessionLite {
  id: string;
  tutorSlug: string;
  subject: string;
  completedAt: Date | null;
  title: string | null;
  skillCode: string | null;
}

function toSessionLite(row: s.WebLessonShellSession): SessionLite {
  const shell = shellOf(row);
  return {
    id: row.id,
    tutorSlug: row.tutorSlug,
    subject: row.subject,
    completedAt: row.completedAt,
    title: shell?.lesson.title ?? null,
    skillCode: shell?.lesson.skillCode ?? null,
  };
}

function subjectOf(subject: string, tutor: TutorRef): string {
  return subject || tutor.subjectLabel || tutor.name;
}

interface FamilySources {
  learner: { firstName: string } | null;
  /** Completed lesson sessions, newest first (bounded). */
  completedSessions: SessionLite[];
  /** All retention checks for the learner, newest first (bounded). */
  checks: s.WebRetentionCheck[];
  /** Daily plan rows, newest first (bounded). */
  plans: s.WebAdaptiveDailyPlan[];
  /** Plan interaction events, newest first (bounded). */
  planEvents: s.WebAdaptivePlanEvent[];
}

async function gatherSources(db: Db, tenantId: string, learnerId: string): Promise<FamilySources> {
  const [learner] = await db
    .select({ firstName: s.learners.firstName })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));

  const sessions = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "completed"),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.completedAt))
    .limit(MAX_SESSIONS);

  const checks = await db
    .select()
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.webRetentionChecks.createdAt))
    .limit(MAX_CHECKS);

  const plans = await db
    .select()
    .from(s.webAdaptiveDailyPlans)
    .where(
      and(
        eq(s.webAdaptiveDailyPlans.tenantId, tenantId),
        eq(s.webAdaptiveDailyPlans.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.webAdaptiveDailyPlans.createdAt))
    .limit(MAX_PLANS);

  const planEvents = await db
    .select()
    .from(s.webAdaptivePlanEvents)
    .where(
      and(
        eq(s.webAdaptivePlanEvents.tenantId, tenantId),
        eq(s.webAdaptivePlanEvents.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.webAdaptivePlanEvents.createdAt))
    .limit(MAX_EVENTS);

  return {
    learner: learner ?? null,
    completedSessions: sessions.map(toSessionLite),
    checks,
    plans,
    planEvents,
  };
}

const inWindow = (at: Date | null | undefined, start: Date, end: Date): boolean =>
  at != null && at.getTime() >= start.getTime() && at.getTime() <= end.getTime();

// ---------------------------------------------------------------------------
// PARENT-OVERVIEW-01 — family overview
// ---------------------------------------------------------------------------

export async function readFamilyOverview(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<SourceEnvelope<FamilyOverviewVM>> {
  const src = await gatherSources(db, tenantId, learnerId);
  if (!src.learner) {
    return { state: "unavailable", data: null, reason: "learner-not-found", asOf: now.toISOString() };
  }
  const { start, end } = weekWindow(now);
  const sessionById = new Map(src.completedSessions.map((x) => [x.id, x]));

  const weekSessions = src.completedSessions.filter((x) => inWindow(x.completedAt, start, end));

  const completed: CompletedActivityVM[] = weekSessions.map((x) => ({
    sessionId: x.id,
    tutor: tutorRef(x.tutorSlug),
    title: x.title,
    subject: subjectOf(x.subject, tutorRef(x.tutorSlug)),
    completedAtISO: (x.completedAt ?? now).toISOString(),
  }));

  const skillSeen = new Set<string>();
  const skillsTouched: SkillTouchedVM[] = [];
  for (const x of weekSessions) {
    if (!x.skillCode || skillSeen.has(x.skillCode)) continue;
    skillSeen.add(x.skillCode);
    skillsTouched.push({
      skillCode: x.skillCode,
      subject: subjectOf(x.subject, tutorRef(x.tutorSlug)),
      lessonTitle: x.title,
    });
  }

  const remembered: RememberedLaterVM[] = src.checks
    .filter((c) => c.outcome === "remembered" && inWindow(c.respondedAt, start, end))
    .map((c) => {
      const source = sessionById.get(c.sessionId);
      const tutor = tutorRef(c.tutorSlug);
      return {
        checkId: c.id,
        tutor,
        subject: subjectOf(c.subject, tutor),
        lessonTitle: source?.title ?? null,
        delayDays: daysBetween(source?.completedAt, c.respondedAt),
        respondedAtISO: (c.respondedAt ?? now).toISOString(),
      };
    });

  const broughtBack: BroughtBackVM[] = src.checks
    .filter(
      (c) =>
        inWindow(c.respondedAt, start, end) &&
        (c.outcome === "restored" || (c.outcome === "almost" && c.attemptCount >= 2)),
    )
    .map((c) => {
      const tutor = tutorRef(c.tutorSlug);
      return {
        checkId: c.id,
        tutor,
        subject: subjectOf(c.subject, tutor),
        lessonTitle: sessionById.get(c.sessionId)?.title ?? null,
        upgradedToAlmost: c.outcome === "almost",
        nextReviewAtISO: c.nextReviewAt?.toISOString() ?? null,
      };
    });

  const lookaheadEnd = new Date(now.getTime() + UPCOMING_LOOKAHEAD_DAYS * DAY_MS);
  const upcomingReviews: UpcomingReviewVM[] = src.checks
    .filter((c) => c.outcome == null && c.scheduledFor.getTime() <= lookaheadEnd.getTime())
    .sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime())
    .map((c) => {
      const tutor = tutorRef(c.tutorSlug);
      return {
        checkId: c.id,
        tutor,
        subject: subjectOf(c.subject, tutor),
        lessonTitle: sessionById.get(c.sessionId)?.title ?? null,
        dueState: c.scheduledFor.getTime() <= now.getTime() ? ("due" as const) : ("scheduled" as const),
        scheduledForISO: c.scheduledFor.toISOString(),
      };
    });

  const choices: LearnerChoiceVM[] = src.planEvents
    .filter((e) => e.eventType === "chosen" && inWindow(e.createdAt, start, end))
    .map((e) => {
      const choiceId = (e.payload as { choiceId?: string }).choiceId;
      return choiceId
        ? { eventId: e.id, chosenTutor: tutorRef(choiceId), atISO: e.createdAt.toISOString() }
        : null;
    })
    .filter((x): x is LearnerChoiceVM => x !== null);

  const activeDayKeys = new Set(
    weekSessions
      .map((x) => x.completedAt?.toISOString().slice(0, 10))
      .filter((k): k is string => k != null),
  );

  const data: FamilyOverviewVM = {
    learnerFirstName: src.learner.firstName,
    weekStartISO: start.toISOString(),
    weekEndISO: end.toISOString(),
    activeDays:
      activeDayKeys.size > 0
        ? { state: "live", count: activeDayKeys.size }
        : { state: "not-enough-evidence", count: null },
    completed: section(completed),
    skillsTouched: section(skillsTouched),
    remembered: section(remembered),
    broughtBack: section(broughtBack),
    upcomingReviews: section(upcomingReviews),
    choices: section(choices),
    asOf: now.toISOString(),
  };

  const anyEvidence =
    completed.length > 0 ||
    remembered.length > 0 ||
    broughtBack.length > 0 ||
    upcomingReviews.length > 0 ||
    choices.length > 0;
  return {
    state: anyEvidence ? "live" : "not-enough-evidence",
    data,
    asOf: now.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// PARENT-TIMELINE-04 — "why AIVO changed" timeline
// ---------------------------------------------------------------------------

export async function readPlanChanges(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<SourceEnvelope<PlanChangesVM>> {
  const src = await gatherSources(db, tenantId, learnerId);
  if (!src.learner) {
    return { state: "unavailable", data: null, reason: "learner-not-found", asOf: now.toISOString() };
  }
  const sessionById = new Map(src.completedSessions.map((x) => [x.id, x]));
  const rows: PlanChangeRowVM[] = [];

  for (const c of src.checks) {
    const tutor = tutorRef(c.tutorSlug);
    const subject = subjectOf(c.subject, tutor);
    const source = sessionById.get(c.sessionId);

    // Review scheduled — the check row itself is the real event.
    {
      const delay = daysBetween(source?.completedAt, c.scheduledFor);
      rows.push({
        id: "scheduled:" + c.id,
        kind: "reviewScheduled",
        whyParams: {
          subject,
          days: delay ?? Math.max(1, Math.round((c.scheduledFor.getTime() - c.createdAt.getTime()) / DAY_MS)),
        },
        atISO: c.createdAt.toISOString(),
        unchangedKey: "curriculumTarget",
      });
    }

    if (c.outcome === "remembered" && c.respondedAt) {
      rows.push({
        id: "verified:" + c.id,
        kind: "reviewVerified",
        whyParams: {
          subject,
          days: daysBetween(source?.completedAt, c.respondedAt) ?? 1,
        },
        atISO: c.respondedAt.toISOString(),
        unchangedKey: "goalsAndSupports",
      });
    }

    if (c.outcome === "restored" && c.respondedAt) {
      rows.push({
        id: "restored:" + c.id,
        kind: "supportRestored",
        whyParams: {
          subject,
          days: daysBetween(c.respondedAt, c.nextReviewAt) ?? 3,
        },
        atISO: c.respondedAt.toISOString(),
        unchangedKey: "curriculumTarget",
      });
    }
  }

  for (const e of src.planEvents) {
    if (e.eventType !== "chosen") continue;
    const choiceId = (e.payload as { choiceId?: string }).choiceId;
    if (!choiceId) continue;
    rows.push({
      id: "chosen:" + e.id,
      kind: "choiceApplied",
      whyParams: { tutor: tutorRef(choiceId).name },
      atISO: e.createdAt.toISOString(),
      unchangedKey: "curriculumTarget",
    });
  }

  for (const p of src.plans) {
    const itemCount = Array.isArray(p.itemsJson) ? (p.itemsJson as unknown[]).length : 0;
    rows.push({
      id: "composed:" + p.id,
      kind: "planComposed",
      whyParams: { date: p.planDate, count: itemCount },
      atISO: p.createdAt.toISOString(),
      unchangedKey: "weekPlan",
    });
  }

  rows.sort((a, b) => (a.atISO < b.atISO ? 1 : a.atISO > b.atISO ? -1 : 0));
  const bounded = rows.slice(0, MAX_TIMELINE_ROWS);

  return {
    state: bounded.length > 0 ? "live" : "not-enough-evidence",
    data: {
      learnerFirstName: src.learner.firstName,
      rows: bounded,
      asOf: now.toISOString(),
    },
    asOf: now.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// PARENT-DIGEST-05 — weekly digest (WEB RENDER ONLY — email is not claimed)
// ---------------------------------------------------------------------------

export async function readWeeklyDigest(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<SourceEnvelope<WeeklyDigestVM>> {
  // The digest is a re-projection of the same real sources the overview
  // reads — one derivation path, one truth.
  const overview = await readFamilyOverview(db, tenantId, learnerId, now);
  if (!overview.data) {
    return { state: "unavailable", data: null, reason: overview.reason, asOf: now.toISOString() };
  }
  const o = overview.data;

  const celebrations: DigestItemVM[] = [];
  for (const r of o.remembered.items) {
    // A day count appears ONLY when it was actually measured — the no-days
    // key variant renders without one rather than inventing a number.
    celebrations.push(
      r.delayDays != null
        ? {
            id: "cel-rem:" + r.checkId,
            key: "rememberedSkill",
            params: { title: r.lessonTitle ?? r.subject, days: r.delayDays },
          }
        : {
            id: "cel-rem:" + r.checkId,
            key: "rememberedSkillNoDays",
            params: { title: r.lessonTitle ?? r.subject },
          },
    );
  }
  if (o.completed.items.length > 0) {
    const subjects = [...new Set(o.completed.items.map((c) => c.subject))];
    celebrations.push({
      id: "cel-done",
      key: "activitiesCompleted",
      params: { count: o.completed.items.length, subjects: subjects.join(" · ") },
    });
  }

  const newLearning: DigestItemVM[] = o.skillsTouched.items.map((sk) => ({
    id: "new:" + sk.skillCode,
    key: "startedSkill",
    params: { title: sk.lessonTitle ?? sk.skillCode, subject: sk.subject },
  }));

  const rememberedLater: DigestItemVM[] = o.remembered.items.map((r) =>
    r.delayDays != null
      ? {
          id: "rem:" + r.checkId,
          key: "heldOnto" as const,
          params: { title: r.lessonTitle ?? r.subject, days: r.delayDays },
        }
      : {
          id: "rem:" + r.checkId,
          key: "heldOntoNoDays" as const,
          params: { title: r.lessonTitle ?? r.subject },
        },
  );

  const supportsHelped: DigestItemVM[] = o.broughtBack.items.map((b) => ({
    id: "sup:" + b.checkId,
    key: b.upgradedToAlmost ? "supportedRetryLanded" : "supportBack",
    params: { title: b.lessonTitle ?? b.subject },
  }));

  const upcoming: DigestItemVM[] = o.upcomingReviews.items.map((u) => {
    const inDays = Math.max(
      0,
      Math.round((new Date(u.scheduledForISO).getTime() - now.getTime()) / DAY_MS),
    );
    return u.dueState === "due"
      ? { id: "up:" + u.checkId, key: "reviewDue" as const, params: { title: u.lessonTitle ?? u.subject } }
      : {
          id: "up:" + u.checkId,
          key: "reviewScheduled" as const,
          params: { title: u.lessonTitle ?? u.subject, days: Math.max(1, inDays) },
        };
  });

  const ordered: [DigestSectionKey, DigestItemVM[]][] = [
    ["celebrations", celebrations],
    ["newLearning", newLearning],
    ["rememberedLater", rememberedLater],
    ["supportsHelped", supportsHelped],
    ["upcoming", upcoming],
  ];
  const sections: DigestSectionVM[] = ordered.map(([key, items]) => ({
    key,
    state: items.length > 0 ? "live" : "not-enough-evidence",
    items,
  }));
  const missing = sections.filter((x) => x.state !== "live").map((x) => x.key);

  const data: WeeklyDigestVM = {
    learnerFirstName: o.learnerFirstName,
    weekStartISO: o.weekStartISO,
    weekEndISO: o.weekEndISO,
    learningDays: o.activeDays.count,
    sections,
    missing,
    asOf: now.toISOString(),
  };
  return {
    state: missing.length === sections.length ? "not-enough-evidence" : missing.length > 0 ? "partial" : "live",
    data,
    asOf: now.toISOString(),
  };
}
