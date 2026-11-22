import { describe, expect, it } from "vitest";
import { selectEffectiveIepVersion, type EffectivePlanInput, type EffectiveVersionInput } from "../iep-effective-version.js";

const plan = (id: string, over: Partial<EffectivePlanInput> = {}): EffectivePlanInput => ({
  id,
  lifecycleState: "active",
  activeVersionId: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  ...over,
});

const version = (id: string, planId: string, over: Partial<EffectiveVersionInput> = {}): EffectiveVersionInput => ({
  id,
  planId,
  versionNumber: 1,
  state: "active",
  contentHash: `hash-${id}`,
  effectiveStart: "2026-01-01",
  effectiveEnd: "2026-12-31",
  activatedAt: new Date("2026-01-01T12:00:00Z"),
  supersededAt: null,
  ...over,
});

const TODAY = new Date("2026-11-21T15:00:00Z");

describe("selectEffectiveIepVersion", () => {
  it("returns no_plan for an empty history", () => {
    const s = selectEffectiveIepVersion([], [], TODAY);
    expect(s.status).toBe("no_plan");
    expect(s.version).toBeNull();
  });

  it("IEP-01: a newer draft plan head never displaces the plan in force", () => {
    const p1 = plan("p1", { activeVersionId: "v1", createdAt: new Date("2026-01-01T00:00:00Z") });
    const p2 = plan("p2", { lifecycleState: "draft", activeVersionId: null, createdAt: new Date("2026-11-01T00:00:00Z") });
    const s = selectEffectiveIepVersion([p2, p1], [version("v1", "p1")], TODAY);
    expect(s.status).toBe("in_force");
    expect(s.plan?.id).toBe("p1");
    expect(s.version?.id).toBe("v1");
    // Plan-level context still knows about the newer draft head.
    expect(s.newestPlan?.id).toBe("p2");
  });

  it("IEP-09: V2 activated with a future start keeps V1 in force and reports V2 as scheduled", () => {
    const p1 = plan("p1", { activeVersionId: "v2" });
    const v1 = version("v1", "p1", { state: "superseded", supersededAt: new Date("2026-11-20T00:00:00Z") });
    const v2 = version("v2", "p1", {
      versionNumber: 2,
      effectiveStart: "2026-12-01",
      effectiveEnd: "2027-11-30",
      activatedAt: new Date("2026-11-20T00:00:00Z"),
    });
    const before = selectEffectiveIepVersion([p1], [v1, v2], TODAY);
    expect(before.status).toBe("in_force");
    expect(before.version?.id).toBe("v1");
    expect(before.scheduled?.version.id).toBe("v2");

    const after = selectEffectiveIepVersion([p1], [v1, v2], new Date("2026-12-01T09:00:00Z"));
    expect(after.version?.id).toBe("v2");
    expect(after.scheduled).toBeNull();
  });

  it("an initial IEP with a future start is scheduled_only, nothing in force", () => {
    const p1 = plan("p1", { activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1", { effectiveStart: "2027-01-05" })], TODAY);
    expect(s.status).toBe("scheduled_only");
    expect(s.version).toBeNull();
    expect(s.scheduled?.version.id).toBe("v1");
  });

  it("an archived plan never governs even with an active pointer", () => {
    const p1 = plan("p1", { lifecycleState: "archived", activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1")], TODAY);
    expect(s.status).toBe("none_in_force");
    expect(s.version).toBeNull();
  });

  it("a legacy pointer to a version never moved out of draft still resolves (old activation paths)", () => {
    const p1 = plan("p1", { activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1", { state: "draft", activatedAt: null })], TODAY);
    expect(s.status).toBe("in_force");
    expect(s.version?.id).toBe("v1");
  });

  it("an active version on a plan with an empty pointer resolves (pointer_mismatch class)", () => {
    const p1 = plan("p1", { activeVersionId: null });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1")], TODAY);
    expect(s.version?.id).toBe("v1");
  });

  it("a pointer at a superseded version is not a head", () => {
    const p1 = plan("p1", { activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1", { state: "superseded" })], TODAY);
    expect(s.status).toBe("none_in_force");
  });

  it("an expired head is reported as lapsed, not current", () => {
    const p1 = plan("p1", { activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1", { effectiveEnd: "2026-06-30" })], TODAY);
    expect(s.status).toBe("lapsed");
    expect(s.version?.id).toBe("v1");
  });

  it("two concurrent heads resolve to the most recently activated and are counted", () => {
    const p1 = plan("p1", { activeVersionId: "v1" });
    const p2 = plan("p2", { activeVersionId: "v9", createdAt: new Date("2025-01-01T00:00:00Z") });
    const s = selectEffectiveIepVersion(
      [p1, p2],
      [
        version("v1", "p1", { activatedAt: new Date("2026-02-01T00:00:00Z") }),
        version("v9", "p2", { activatedAt: new Date("2026-03-01T00:00:00Z") }),
      ],
      TODAY,
    );
    expect(s.version?.id).toBe("v9");
    expect(s.concurrentHeads).toBe(2);
  });

  it("a superseded plan (transferred/replaced) does not govern", () => {
    const p1 = plan("p1", { lifecycleState: "superseded", activeVersionId: "v1" });
    const s = selectEffectiveIepVersion([p1], [version("v1", "p1")], TODAY);
    expect(s.status).toBe("none_in_force");
  });
});
