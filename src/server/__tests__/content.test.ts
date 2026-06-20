import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getContentStudio, createLesson, submitLessonForReview, publishLesson } from "../services/content/service";

const admin: Actor = { id: "dist-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getContentStudio", () => {
  it("assembles lessons, the editor, the review queue, and computed KPIs", async () => {
    const d = await getContentStudio(db, admin);
    expect(d.lessons.length).toBe(6);
    expect(d.kpis[0].label).toBe("Published lessons");
    expect(Number(d.kpis[0].value)).toBe(3); // 3 published in the seed
    expect(d.editor.steps.length).toBe(4);
    expect(d.editor.tutorName).toBe("Sage");
    expect(d.editor.standards.some((x) => x.kind === "iep")).toBe(true);
    expect(d.reviewQueue.length).toBe(2);    // 2 lessons in review
    expect(d.reviewQueue[0].checks.length).toBeGreaterThan(0);
    // level label derives from activeLevels
    expect(d.lessons.find((l) => l.id === "l1")!.level).toBe("L1–L4");
  });
});

describe("authoring workflow (draft → review → published)", () => {
  it("creates a draft, versions it, and transitions through publish", async () => {
    const { id } = await createLesson(db, admin);
    const v1 = await db.select().from(s.lessonVersions).where(eq(s.lessonVersions.lessonId, id));
    expect(v1.length).toBe(1);

    await submitLessonForReview(db, admin, id);
    let [lesson] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(lesson.status).toBe("review");

    await publishLesson(db, admin, id);
    [lesson] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(lesson.status).toBe("published");
    const versions = await db.select().from(s.lessonVersions).where(eq(s.lessonVersions.lessonId, id));
    expect(versions.length).toBe(3); // draft, review, published snapshots
    const ev = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "lesson.published"));
    expect(ev.length).toBeGreaterThan(0);
  });

  it("blocks publish when a reviewer check is failing", async () => {
    // l3 has an "A11y pending" check that is not ok
    await expect(publishLesson(db, admin, "l3")).rejects.toThrow(/review_checks_incomplete/);
  });
});
