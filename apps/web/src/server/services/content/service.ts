/**
 * Content Studio — curriculum CMS (PROMPT 5).
 *
 * Built on the existing content schema (lessons / activity_steps / lesson_tags / qti_items /
 * lesson_review_checks) — no parallel content model. Assembles ContentStudioData (computed KPIs,
 * lesson library, the editor for a lesson, and the review queue), and runs the versioned
 * draft → review → published workflow gated by curriculum + accessibility reviewer checks. Lesson
 * tutor/surface/levels come from the brain's tutor registry + level transforms. Admin-gated; every
 * transition snapshots the version, emits LESSON_PUBLISHED, and audits.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { TUTORS, type TutorKey } from "../../brain/tutors";
import type { ContentStudioData, ContentLesson, ContentEditor, ReviewItem, EnterpriseKpi, ContentStatusKind } from "@/lib/contracts/types";

const STATUS_LABEL: Record<string, string> = { published: "Published", review: "In review", draft: "Draft" };
const tutorDef = (id: string) => TUTORS[id as TutorKey] ?? TUTORS.nova;
const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Format an active-levels array (subset of 1..5) as a compact label: "L1–L4" / "L1" / "L1, L3". */
function levelLabel(levels: number[]): string {
  const ls = [...levels].sort((a, b) => a - b);
  if (ls.length === 0) return "—";
  if (ls.length === 1) return `L${ls[0]}`;
  const contiguous = ls.every((v, i) => i === 0 || v === ls[i - 1] + 1);
  return contiguous ? `L${ls[0]}–L${ls[ls.length - 1]}` : ls.map((l) => `L${l}`).join(", ");
}

function relTime(d: Date): string {
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  return `${Math.round(hrs / 24)} day${Math.round(hrs / 24) === 1 ? "" : "s"} ago`;
}

function toContentLesson(l: s.LessonRow): ContentLesson {
  const t = tutorDef(l.tutorId);
  return {
    id: l.id, title: l.title, tutor: t.name, tutorColor: t.color, subject: l.subject,
    standard: l.standardCode, level: levelLabel(l.activeLevels), status: STATUS_LABEL[l.status] ?? l.status,
    statusKind: (l.status as ContentStatusKind),
  };
}

export async function getContentStudio(db: Db, actor: Actor): Promise<ContentStudioData> {
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_content", resource: "content" });
  const lessons = await db.select().from(s.lessons).where(eq(s.lessons.tenantId, actor.tenantId)).orderBy(asc(s.lessons.createdAt), asc(s.lessons.id));
  const people = await db.select().from(s.people).where(eq(s.people.tenantId, actor.tenantId));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  // ---- KPIs (computed from the real lesson table) ----
  const published = lessons.filter((l) => l.status === "published").length;
  const inReview = lessons.filter((l) => l.status === "review").length;
  const drafts = lessons.filter((l) => l.status === "draft").length;
  const tagged = lessons.filter((l) => l.standardCode.trim().length > 0).length;
  const coverage = lessons.length > 0 ? Math.round((tagged / lessons.length) * 100) : 0;
  const kpis: EnterpriseKpi[] = [
    { label: "Published lessons", value: published.toLocaleString("en-US"), note: "live", color: "#10B981" },
    { label: "In review", value: String(inReview), note: "awaiting", color: "#D97706" },
    { label: "Drafts", value: String(drafts), note: "in progress", color: "#7C3AED" },
    { label: "Standards covered", value: `${coverage}%`, note: "lessons tagged", color: "#0EA5E9" },
  ];

  // ---- editor: default to the first lesson (the surface opens on it) ----
  const editorLesson = lessons[0];
  let editor: ContentEditor;
  if (editorLesson) {
    const steps = await db.select().from(s.activitySteps).where(eq(s.activitySteps.lessonId, editorLesson.id)).orderBy(asc(s.activitySteps.n));
    const tags = await db.select().from(s.lessonTags).where(eq(s.lessonTags.lessonId, editorLesson.id));
    const t = tutorDef(editorLesson.tutorId);
    editor = {
      title: editorLesson.title, objective: editorLesson.objective,
      steps: steps.map((st) => ({ id: st.id, n: st.n, type: st.type, kind: st.kind as "warmup" | "teach" | "practice" | "check", text: st.text })),
      tutorName: t.name, tutorEmoji: t.emoji, tutorSubject: `${t.subject.toUpperCase()} / ${editorLesson.subject}`, surface: titleCase(editorLesson.surface),
      standards: tags.map((g) => ({ label: g.label, kind: g.kind as "standard" | "iep" })),
      activeLevels: editorLesson.activeLevels,
    };
  } else {
    editor = { title: "", objective: "", steps: [], tutorName: "", tutorEmoji: "", tutorSubject: "", surface: "", standards: [], activeLevels: [] };
  }

  // ---- review queue: lessons in review + their reviewer checks ----
  const reviewLessons = lessons.filter((l) => l.status === "review");
  const reviewQueue: ReviewItem[] = [];
  for (const l of reviewLessons) {
    const checks = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, l.id));
    const t = tutorDef(l.tutorId);
    reviewQueue.push({
      id: l.id, title: l.title, tutor: t.name, tutorColor: t.color, standard: l.standardCode,
      author: l.authorId === "ai-draft" ? "AI draft" : (nameOf.get(l.authorId) ?? (l.authorId || "—")),
      when: relTime(l.createdAt),
      checks: checks.map((c) => ({ label: c.label, ok: c.ok })),
    });
  }

  return { kpis, lessons: lessons.map(toContentLesson), editor, reviewQueue };
}

export interface NewLesson { title: string; objective?: string; tutorId?: string; subject?: string; standardCode?: string; surface?: string; activeLevels?: number[]; }

/** Create a draft lesson + its first immutable version snapshot. Returns the new id. */
export async function createLesson(db: Db, actor: Actor, input: NewLesson): Promise<{ id: string }> {
  const [row] = await db.insert(s.lessons).values({
    tenantId: actor.tenantId, title: input.title, objective: input.objective ?? "",
    tutorId: input.tutorId ?? "nova", subject: input.subject ?? "math", standardCode: input.standardCode ?? "",
    surface: input.surface ?? "number_line", activeLevels: input.activeLevels ?? [3, 4, 5], status: "draft", authorId: actor.id, version: 1,
  }).returning();
  await db.insert(s.lessonVersions).values({ tenantId: actor.tenantId, lessonId: row.id, version: 1, status: "draft", snapshot: row, authorId: actor.id });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "create_lesson", resource: `content/lesson/${row.id}` });
  return { id: row.id };
}

/** Transition draft → review and seed the reviewer checks (curriculum auto-passes if tagged). */
export async function submitLessonForReview(db: Db, actor: Actor, id: string): Promise<{ submitted: true }> {
  const [lesson] = await db.select().from(s.lessons).where(and(eq(s.lessons.tenantId, actor.tenantId), eq(s.lessons.id, id)));
  if (!lesson) throw new Error("lesson_not_found");
  await db.update(s.lessons).set({ status: "review", updatedAt: new Date() }).where(eq(s.lessons.id, id));
  await db.insert(s.lessonVersions).values({ tenantId: actor.tenantId, lessonId: id, version: lesson.version, status: "review", snapshot: lesson, authorId: actor.id });
  // seed reviewer checks if none exist yet
  const existing = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, id));
  if (existing.length === 0) {
    await db.insert(s.lessonReviewChecks).values([
      { tenantId: actor.tenantId, lessonId: id, label: "Standards", ok: lesson.standardCode.trim().length > 0, reviewer: "curriculum" },
      { tenantId: actor.tenantId, lessonId: id, label: "A11y pending", ok: false, reviewer: "accessibility" },
    ]);
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "submit_lesson_review", resource: `content/lesson/${id}` });
  return { submitted: true };
}

/** Reviewer signs off a check (curriculum | accessibility). When both pass, the lesson can publish. */
export async function setReviewCheck(db: Db, actor: Actor, id: string, reviewer: string, ok: boolean): Promise<{ saved: true }> {
  await db.update(s.lessonReviewChecks).set({ ok })
    .where(and(eq(s.lessonReviewChecks.tenantId, actor.tenantId), eq(s.lessonReviewChecks.lessonId, id), eq(s.lessonReviewChecks.reviewer, reviewer)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "review_check", resource: `content/lesson/${id}/${reviewer}`, outcome: ok ? "OK" : "Blocked" });
  return { saved: true };
}

/**
 * Publish a lesson — GATED: every reviewer check (curriculum + accessibility) must pass. On success
 * the version bumps, a published snapshot is recorded, LESSON_PUBLISHED fires, and it's audited.
 * Returns blocked (not published) with the failing checks when the gate isn't met.
 */
export async function publishLesson(db: Db, actor: Actor, id: string): Promise<{ published: boolean; blocked?: string }> {
  const [lesson] = await db.select().from(s.lessons).where(and(eq(s.lessons.tenantId, actor.tenantId), eq(s.lessons.id, id)));
  if (!lesson) throw new Error("lesson_not_found");
  const checks = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, id));
  const hasCurriculum = checks.some((c) => c.reviewer === "curriculum");
  const hasA11y = checks.some((c) => c.reviewer === "accessibility");
  const failing = checks.filter((c) => !c.ok).map((c) => c.label);
  if (!hasCurriculum || !hasA11y || failing.length > 0) {
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "publish_blocked", resource: `content/lesson/${id}`, outcome: "Blocked", details: { failing } });
    return { published: false, blocked: failing.length ? `Failing checks: ${failing.join(", ")}` : "Missing curriculum + accessibility review" };
  }
  const nextVersion = lesson.version + 1;
  await db.update(s.lessons).set({ status: "published", version: nextVersion, updatedAt: new Date() }).where(eq(s.lessons.id, id));
  await db.insert(s.lessonVersions).values({ tenantId: actor.tenantId, lessonId: id, version: nextVersion, status: "published", snapshot: { ...lesson, version: nextVersion, status: "published" }, authorId: actor.id });
  await publish(db, { type: EVENTS.LESSON_PUBLISHED, tenantId: actor.tenantId, subjectId: id, source: "content", payload: { lessonId: id, version: nextVersion, standardCode: lesson.standardCode } });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "publish_lesson", resource: `content/lesson/${id}` });
  return { published: true };
}
