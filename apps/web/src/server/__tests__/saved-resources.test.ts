/**
 * Guardian resource library — durable saved-resources persistence (the mobile
 * "Saved" rail is real per-user state, never a fixture) + migration proof
 * (0038_saved_resources applies via createTestDb's migrator).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { savedResources } from "../db/schema";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const USER = "parent-1";
const TENANT = "tenant-1";

async function saveToggle(userId: string, resourceKey: string, saved: boolean, meta: { title?: string; category?: string } = {}) {
  // Mirrors the /api/parent/resources/saved route's write path.
  if (saved) {
    await db
      .insert(savedResources)
      .values({
        id: `svres-${userId}-${resourceKey}`,
        tenantId: TENANT,
        userId,
        resourceKey,
        title: meta.title ?? "",
        category: meta.category ?? "",
      })
      .onConflictDoNothing();
  } else {
    await db.delete(savedResources).where(and(eq(savedResources.userId, userId), eq(savedResources.resourceKey, resourceKey)));
  }
  return db
    .select({ resourceKey: savedResources.resourceKey, title: savedResources.title, category: savedResources.category })
    .from(savedResources)
    .where(eq(savedResources.userId, userId));
}

describe("saved resources persistence", () => {
  it("starts empty — no fabricated saved rows", async () => {
    const rows = await db.select().from(savedResources).where(eq(savedResources.userId, USER));
    expect(rows).toHaveLength(0);
  });

  it("save → appears; second save is idempotent; unsave → durable removal", async () => {
    let saved = await saveToggle(USER, "iepChecklist", true, { title: "IEP checklist", category: "iepSupport" });
    expect(saved).toEqual([{ resourceKey: "iepChecklist", title: "IEP checklist", category: "iepSupport" }]);

    saved = await saveToggle(USER, "iepChecklist", true, { title: "IEP checklist", category: "iepSupport" });
    expect(saved).toHaveLength(1); // unique(user, key) — no duplicates

    saved = await saveToggle(USER, "visualSchedule", true, { title: "Visual schedule", category: "homeStrategies" });
    expect(saved.map((s) => s.resourceKey).sort()).toEqual(["iepChecklist", "visualSchedule"]);

    saved = await saveToggle(USER, "iepChecklist", false);
    expect(saved).toEqual([{ resourceKey: "visualSchedule", title: "Visual schedule", category: "homeStrategies" }]);
  });

  it("saved rows are per-user — another user's list is unaffected", async () => {
    const other = await saveToggle("parent-2", "readingRoutines", true, { title: "Reading routines", category: "learningTips" });
    expect(other).toHaveLength(1);
    const mine = await db.select().from(savedResources).where(eq(savedResources.userId, USER));
    expect(mine.map((r) => r.resourceKey)).toEqual(["visualSchedule"]);
  });
});
