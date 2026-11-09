import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getContentStudio, createLesson, submitLessonForReview, setReviewCheck, publishLesson } from "../services/content/service";
import { _resetSubscribers, subscribe } from "../events/bus";
import { EVENTS } from "../events/types";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getContentStudio (computed library)", () => {
  it("computes KPIs, lessons, the editor, and the review queue from real tables", async () => {
    const c = await getContentStudio(db, admin);
    expect(c.kpis.find((k) => k.label === "Published lessons")!.value).toBe("3"); // l1,l2,l5
    expect(c.kpis.find((k) => k.label === "Drafts")!.value).toBe("1");           // l4
    expect(c.lessons.length).toBe(6);
    // tutor resolved from the brain tutor registry
    expect(c.lessons.find((l) => l.id === "l1")!.tutor).toBe("Sage");
    expect(c.lessons.find((l) => l.id === "l1")!.level).toBe("L1–L4");
    // editor opens on the first lesson with its ordered steps + tags
    expect(c.editor.steps.length).toBe(4);
    expect(c.editor.steps[0].kind).toBe("warmup");
    expect(c.editor.standards.some((x) => x.kind === "iep")).toBe(true);
    // review queue = lessons in review, with reviewer checks + resolved author
    expect(c.reviewQueue.length).toBe(2);
    expect(c.reviewQueue.some((r) => r.author === "AI draft")).toBe(true);
  });
});

describe("draft → review → published workflow (gated)", () => {
  it("creates a draft, versions it, and seeds reviewer checks on submit", async () => {
    const { id } = await createLesson(db, admin, { title: "Skip counting by 5s", subject: "Math", tutorId: "nova", standardCode: "2.NBT.A.2", activeLevels: [3, 4] });
    let [l] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(l.status).toBe("draft");
    await submitLessonForReview(db, admin, id);
    [l] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(l.status).toBe("review");
    const checks = await db.select().from(s.lessonReviewChecks).where(eq(s.lessonReviewChecks.lessonId, id));
    expect(checks.find((c) => c.reviewer === "curriculum")!.ok).toBe(true);   // standard tagged → auto-pass
    expect(checks.find((c) => c.reviewer === "accessibility")!.ok).toBe(false); // pending
  });

  it("BLOCKS publish until accessibility passes, then publishes + emits LESSON_PUBLISHED", async () => {
    _resetSubscribers();
    let published = 0;
    subscribe(EVENTS.LESSON_PUBLISHED, () => { published += 1; });
    const { id } = await createLesson(db, admin, { title: "Sight words: set 3", subject: "Reading", tutorId: "sage", standardCode: "RF.1.3", activeLevels: [1, 2] });
    await submitLessonForReview(db, admin, id);

    const blocked = await publishLesson(db, admin, id);
    expect(blocked.published).toBe(false);             // a11y check still pending
    expect(blocked.blocked).toBeTruthy();

    await setReviewCheck(db, admin, id, "accessibility", true);
    const ok = await publishLesson(db, admin, id);
    expect(ok.published).toBe(true);
    expect(published).toBe(1);

    const [l] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(l.status).toBe("published");
    expect(l.version).toBe(2); // bumped on publish
    const versions = await db.select().from(s.lessonVersions).where(eq(s.lessonVersions.lessonId, id));
    expect(versions.map((v) => v.status)).toContain("published"); // immutable snapshots
  });
});
