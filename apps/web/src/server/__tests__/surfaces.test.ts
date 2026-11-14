import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { describeSurface, getSurfaces, captureSurface, type CanonicalTaskFetch } from "../services/surfaces/service";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const liamSelf: Actor = { id: "liam", role: "learner", tenantId: T };
const otherLearner: Actor = { id: "zoe", role: "learner", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

/** A canonical learning-svc answer for the 3-5 fraction task (public projection, no key). */
const canonicalReady: CanonicalTaskFetch = async () => ({
  kind: "ok",
  body: {
    contractVersion: "math-surface/1",
    task: {
      taskId: "math.35.fraction-line", version: 1, band: "3-5", title: "Fractions on the number line",
      problem: "What is 2/3 − 1/6?", ticks: ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"],
      line: { min: 0, max: 1, step: "1/6" }, responseModes: ["tick", "expression"], acceptedForms: ["fraction", "decimal", "mixed"], hint: "Tap or type.",
    },
    taskVersion: 1,
    attemptId: "11111111-2222-4333-8444-555555555555",
    instructionalLevel: { subject: "math", band: "3", source: "measured_subject_placement", presentationGrade: "9", presentationRegister: "secondary", governance: "governed", measurementState: "measured" },
  },
});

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

describe("getSurfaces (B12 — canonical task or an explicit unavailable state)", () => {
  it("returns the canonical task + attempt + instructional level when learning-svc answers (no key anywhere)", async () => {
    const result = await getSurfaces(db, teacher, "liam", { fetchTask: canonicalReady });
    expect(result).toBeTruthy();
    if (!result || result.state !== "ready") throw new Error("expected a ready surface");
    const d = result;
    expect(d.problem).toMatch(/2\/3/);
    expect(d.ticks).toContain("1/2");
    expect(d.task.taskId).toBe("math.35.fraction-line");
    expect(d.taskVersion).toBe(1);
    expect(d.attemptId).toBe("11111111-2222-4333-8444-555555555555");
    expect(d.instructionalLevel.band).toBe("3");
    expect(d.instructionalLevel.source).toBe("measured_subject_placement");
    expect(d.inputMethods.length).toBe(5);
    expect(JSON.stringify(d)).not.toMatch(/answerLabel|"key"|"answer"/);
  });

  it("is `unavailable` (not a locally resolved task) when learning-svc is unconfigured or unreachable", async () => {
    const unconfigured = await getSurfaces(db, teacher, "liam", { fetchTask: async () => ({ kind: "unconfigured" }) });
    expect(unconfigured).toEqual(expect.objectContaining({ state: "unavailable", reason: "learning_svc_unconfigured", retryable: false }));
    const down = await getSurfaces(db, teacher, "liam", { fetchTask: async () => ({ kind: "unreachable" }) });
    expect(down).toEqual(expect.objectContaining({ state: "unavailable", reason: "learning_svc_unavailable", retryable: true }));
    // No problem / ticks / key is ever invented locally.
    expect(JSON.stringify(unconfigured)).not.toMatch(/problem|ticks|answer/);
    expect(JSON.stringify(down)).not.toMatch(/problem|ticks|answer/);
    // The input-parity bar is still described so the other surfaces render.
    expect((down as { inputMethods: unknown[] }).inputMethods.length).toBe(5);
  });

  it("maps the canonical typed refusals to unavailable reasons and refuses a payload that carries a key", async () => {
    const unresolved = await getSurfaces(db, teacher, "liam", { fetchTask: async () => ({ kind: "refused", status: 409, code: "instructional_level_unresolved" }) });
    expect(unresolved).toEqual(expect.objectContaining({ state: "unavailable", reason: "instructional_level_unresolved", retryable: false }));
    const withdrawn = await getSurfaces(db, teacher, "liam", { fetchTask: async () => ({ kind: "refused", status: 409, code: "profile_authority_withdrawn" }) });
    expect(withdrawn).toEqual(expect.objectContaining({ state: "unavailable", reason: "profile_authority_withdrawn" }));
    const leaky: CanonicalTaskFetch = async () => {
      const ok = await canonicalReady("liam");
      return ok.kind === "ok" ? { kind: "ok", body: { ...ok.body, answerLabel: "1/2" } } : ok;
    };
    const refused = await getSurfaces(db, teacher, "liam", { fetchTask: leaky });
    expect(refused!.state).toBe("unavailable");
  });
});

describe("captureSurface", () => {
  it("does NOT score math locally: a math capture is an explicit unavailable state with no verdict", async () => {
    const res = await captureSurface(db, teacher, "liam", { surface: "math", payload: { tickLabel: "1/2" } });
    expect(res).toEqual(expect.objectContaining({ surface: "math", correct: -1, state: "unavailable", reason: "learning_svc_unavailable" }));
    const typed = await captureSurface(db, teacher, "liam", { surface: "math", payload: { expr: "1/2" } });
    expect(typed!.correct).toBe(-1);
    // Nothing is persisted as a scored submission.
    expect((await db.select().from(s.surfaceSubmissions).where(eq(s.surfaceSubmissions.learnerId, "liam"))).length).toBe(0);
  });

  it("ink + scratchpad are captured but not graded (correct = -1) and audited", async () => {
    const ink = await captureSurface(db, teacher, "liam", { surface: "ink", payload: { strokes: 4 } });
    expect(ink!.correct).toBe(-1);
    expect(ink!.state).toBe("captured");
    expect(ink!.description).toBe("Drew 4 strokes.");
    const pad = await captureSurface(db, teacher, "liam", { surface: "scratchpad", payload: { chars: 20 } });
    expect(pad!.correct).toBe(-1);
    expect((await db.select().from(s.surfaceSubmissions).where(eq(s.surfaceSubmissions.learnerId, "liam"))).length).toBe(2);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "surface_submission")))).length).toBe(2);
  });
});

describe("scope", () => {
  it("a learner reaches only their own surfaces; cross-learner + cross-tenant denied", async () => {
    expect(await getSurfaces(db, liamSelf, "liam", { fetchTask: canonicalReady })).toBeTruthy();
    expect(await getSurfaces(db, otherLearner, "liam", { fetchTask: canonicalReady })).toBeNull();
    expect(await captureSurface(db, otherTenant, "liam", { surface: "ink", payload: { strokes: 1 } })).toBeNull();
  });
});
