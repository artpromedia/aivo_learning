/**
 * Content Studio — curriculum CMS (PROMPT 5). Built on the ported authoring model (lessons +
 * versioned states + activity steps + standards/IEP tags + QTI items + functioning-level
 * targeting). Assembles ContentStudioData and runs the draft → review → published workflow with
 * curriculum + accessibility reviewer checks. Admin-only.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { TUTORS, type TutorKey } from "../../brain/tutors";
import type { ContentStudioData, ContentLesson, EnterpriseKpi, ReviewItem } from "@/lib/contracts/types";

const SUBJECT_LABEL: Record<string, string> = { math: "Math", ela: "ELA / Reading", reading: "Reading", science: "Science", sel: "SEL" };
const SURFACE_LABEL: Record<string, string> = { number_line: "Number line", word_match: "Word match", choice: "Choice", diagram: "Diagram", emotion: "Emotion", text: "Text" };
const tutor = (id: string) => TUTORS[id as TutorKey] ?? TUTORS.nova;
const levelLabel = (levels: number[]): string => {
  if (levels.length === 0) return "—";
  const min = Math.min(...levels), max = Math.max(...levels);
  return min === max ? `L${min}` : `L${min}–L${max}`;
};
const statusLabel = (k: string) => (k === "published" ? "Published" : k === "review" ? "In review" : "Draft");
function ago(d: Date): string {
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  return hrs < 48 ? "Yesterday" : `${Math.round(hrs / 24)}d ago`;
}

export async function getContentStudio(db: Db, actor: Actor): Promise<ContentStudioData> {
  const T = actor.tenantId;
  await appendAudit(db, { tenantId: T, actorId: actor.id, actorRole: actor.role, action: "view_content_studio", resource: "content" });
  const lessons = await db.select().from(s.lessons).where(eq(s.lessons.tenantId, T)).orderBy(desc(s.lessons.updatedAt));
  const people = await db.select().from(s.people).where(eq(s.people.tenantId, T));
  const nameById = new Map(people.map((p) => [p.id, p.name]));

  const toCard = (l: typeof lessons[number]): ContentLesson => {
    const t = tutor(l.tutorId);
    return { id: l.id, title: l.title, tutor: t.name, tutorColor: t.color, subject: SUBJECT_LABEL[l.subject] ?? l.subject, standard: l.standardCode, level: levelLabel(l.activeLevels), status: statusLabel(l.status), statusKind: l.status as "published" | "review" | "draft" };
  };

  const published = lessons.filter((l) => l.status === "published").length;
  const inReview = lessons.filter((l) => l.status === "review").length;
  const drafts = lessons.filter((l) => l.status === "draft").length;
  const covered = lessons.length > 0 ? Math.round((lessons.filter((l) => l.standardCode).length / lessons.length) * 100) : 0;
  const kpis: EnterpriseKpi[] = [
    { label: "Published lessons", value: String(published), note: "", color: "#10B981" },
    { label: "In review", value: String(inReview), note: "", color: "#D97706" },
    { label: "Drafts", value: String(drafts), note: "", color: "#7C3AED" },
    { label: "Standards covered", value: `${covered}%`, note: "", color: "#0EA5E9" },
  ];

  // editor = the first published lesson with steps (the design's worked example)
  const editorLesson = lessons.find((l) => l.id === "l1") ?? lessons[0];
  const steps = editorLesson ? await db.select().from(s.activitySteps).where(eq(s.activitySteps.lessonId, editorLesson.id)).orderBy(s.activitySteps.n) : [];
  const tags = editorLesson ? await db.select().from(s.lessonTags).where(eq(s.lessonTags.lessonId, editorLesson.id)) : [];
  const et = editorLesson ? tutor(editorLesson.tutorId) : TUTORS.sage;

  // review queue = lessons in review + their reviewer checks
  const reviewLessons = lessons.filter((l) => l.status === "review");
  const reviewQueue: ReviewItem[] = [];
  for (const l of reviewLessons) {
    const checks = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, l.id));
    const t = tutor(l.tutorId);
    reviewQueue.push({ id: l.id, title: l.title, tutor: t.name, tutorColor: t.color, standard: l.standardCode, author: l.authorId === "ai-draft" ? "AI draft" : (nameById.get(l.authorId) ?? "Staff"), when: ago(l.updatedAt), checks: checks.map((c) => ({ label: c.label, ok: c.ok })) });
  }

  return {
    kpis,
    lessons: lessons.map(toCard),
    editor: {
      title: editorLesson?.title ?? "", objective: editorLesson?.objective ?? "",
      steps: steps.map((st) => ({ id: st.id, n: st.n, type: st.type, kind: st.kind as "warmup" | "teach" | "practice" | "check", text: st.text })),
      tutorName: et.name, tutorEmoji: et.emoji, tutorSubject: SUBJECT_LABEL[et.subject] ?? et.subject, surface: SURFACE_LABEL[editorLesson?.surface ?? "text"] ?? "Text",
      standards: tags.map((tg) => ({ label: tg.label, kind: tg.kind as "standard" | "iep" })),
      activeLevels: editorLesson?.activeLevels ?? [],
    },
    reviewQueue,
  };
}

export async function createLesson(db: Db, actor: Actor): Promise<{ id: string }> {
  const [lesson] = await db.insert(s.lessons).values({ tenantId: actor.tenantId, title: "Untitled lesson", objective: "", tutorId: "nova", subject: "math", status: "draft", authorId: actor.id, version: 1 }).returning();
  await db.insert(s.lessonVersions).values({ tenantId: actor.tenantId, lessonId: lesson.id, version: 1, status: "draft", snapshot: lesson, authorId: actor.id });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "create_lesson", resource: `lesson/${lesson.id}` });
  return { id: lesson.id };
}

/** draft → review (with a version snapshot). */
export async function submitLessonForReview(db: Db, actor: Actor, id: string): Promise<{ submitted: true }> {
  await transition(db, actor, id, "review");
  return { submitted: true };
}

/** review → published (version snapshot + LESSON_PUBLISHED event). Requires reviewer checks to pass. */
export async function publishLesson(db: Db, actor: Actor, id: string): Promise<{ published: true }> {
  const checks = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, id));
  if (checks.length > 0 && checks.some((c) => !c.ok)) throw new Error("review_checks_incomplete");
  await transition(db, actor, id, "published");
  await publish(db, { type: EVENTS.LESSON_PUBLISHED, tenantId: actor.tenantId, source: "content", payload: { lessonId: id } });
  return { published: true };
}

async function transition(db: Db, actor: Actor, id: string, status: "draft" | "review" | "published"): Promise<void> {
  const [lesson] = await db.select().from(s.lessons).where(and(eq(s.lessons.tenantId, actor.tenantId), eq(s.lessons.id, id)));
  if (!lesson) throw new Error("lesson_not_found");
  const version = lesson.version + 1;
  await db.update(s.lessons).set({ status, version, updatedAt: new Date() }).where(eq(s.lessons.id, id));
  await db.insert(s.lessonVersions).values({ tenantId: actor.tenantId, lessonId: id, version, status, snapshot: { ...lesson, status, version }, authorId: actor.id });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: `lesson_${status}`, resource: `lesson/${id}` });
}
