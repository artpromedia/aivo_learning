import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { describeSurface, getSurfaces, captureSurface } from "../services/surfaces/service";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const liamSelf: Actor = { id: "liam", role: "learner", tenantId: T };
const otherLearner: Actor = { id: "zoe", role: "learner", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("describeSurface (a11y, pure)", () => {
  it("describes each surface for a screen reader", () => {
    expect(describeSurface("ink", { strokes: 2 })).toBe("Drew 2 strokes.");
    expect(describeSurface("ink", { strokes: 1 })).toBe("Drew 1 stroke.");
    expect(describeSurface("geometry", { vertices: 3, area: 14 })).toBe("Shape with 3 vertices, area 14 cm².");
    expect(describeSurface("math", { tickLabel: "1/2" })).toBe("Selected 1/2 on the number line.");
    expect(describeSurface("math", { expr: "1/2" })).toBe("Entered 1/2.");
    expect(describeSurface("scratchpad", {})).toMatch(/not scored/i);
  });
});

describe("getSurfaces", () => {
  it("returns the public task payload (identity, problem, ticks, 5 input methods) without the answer key", async () => {
    const d = await getSurfaces(db, teacher, "liam");
    expect(d!.problem).toMatch(/2\/3/);
    expect(d!.ticks).toContain("1/2");
    expect(d!.taskId).toBe("math-nl-g35-fraction-subtract");
    expect(d!.taskVersion).toBe(1);
    expect(d).not.toHaveProperty("answerLabel");
    expect(d).not.toHaveProperty("answer");
    expect(JSON.stringify(d)).not.toMatch(/"answer/i);
    expect(d!.inputMethods.length).toBe(5);
  });

  it("client payload cannot change the key: extra answer fields are ignored and a stale task identity is refused", async () => {
    const d = await getSurfaces(db, teacher, "liam");
    const forged = await captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "1/3", answer: "1/3", answerLabel: "1/3", taskId: d!.taskId } as never });
    expect(forged!.correct).toBe(0);
    await expect(captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "7", taskId: "math-nl-k2-add-within-10" } })).rejects.toThrow("surface_task_changed");
    await expect(captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "1/2", taskId: d!.taskId, taskVersion: 99 } })).rejects.toThrow("surface_task_changed");
    const matched = await captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "1/2", taskId: d!.taskId, taskVersion: d!.taskVersion } });
    expect(matched!.correct).toBe(1);
  });
});

describe("captureSurface", () => {
  it("grades the number-line answer + stores submission + audits", async () => {
    const right = await captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "1/2" } });
    expect(right!.correct).toBe(1);
    const wrong = await captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "2/3" } });
    expect(wrong!.correct).toBe(0);
    const typed = await captureSurface(db, teacher, "liam", { surface: "math", payload: { expr: "1/2" } });
    expect(typed!.correct).toBe(1);
    expect((await db.select().from(s.surfaceSubmissions).where(eq(s.surfaceSubmissions.learnerId, "liam"))).length).toBe(3);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "surface_submission")))).length).toBe(3);
  });

  it("ink + scratchpad are captured but not graded (correct = -1)", async () => {
    const ink = await captureSurface(db, teacher, "liam", { surface: "ink", payload: { strokes: 4 } });
    expect(ink!.correct).toBe(-1);
    expect(ink!.description).toBe("Drew 4 strokes.");
    const pad = await captureSurface(db, teacher, "liam", { surface: "scratchpad", payload: { chars: 20 } });
    expect(pad!.correct).toBe(-1);
  });
});

describe("scope", () => {
  it("a learner reaches only their own surfaces; cross-learner + cross-tenant denied", async () => {
    expect(await getSurfaces(db, liamSelf, "liam")).toBeTruthy();
    expect(await getSurfaces(db, otherLearner, "liam")).toBeNull();
    expect(await captureSurface(db, otherTenant, "liam", { surface: "ink", payload: { strokes: 1 } })).toBeNull();
  });
});
