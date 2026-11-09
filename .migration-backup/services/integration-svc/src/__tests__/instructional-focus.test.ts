/**
 * Classroom Sync — planQueueEntry priority truth table.
 *
 * The invariants under test:
 *   - unreviewed / rejected / ignored / draft / deleted items NEVER reach a
 *     learner queue (null);
 *   - only authoritative reviews (APPROVED/EDITED) may enter bands 0–200,
 *     and ONLY when the classroomSyncFocus influence gate is on
 *     (focusInfluenceEnabled param, defaulting to the
 *     AIVO_FEATURE_CLASSROOM_SYNC_FOCUS flag) — with the gate off, external
 *     items still materialize but are capped at the CURRICULUM_ACTIVE band;
 *   - SUPPLEMENTAL is allowed but pinned to the CURRICULUM_ACTIVE band —
 *     it can never outrank the published curriculum;
 *   - band ordering is numeric: pinned < due-soon < new-material < curriculum.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PRIORITY_BANDS, planQueueEntry } from "../instructional/focus.js";

const NOW = new Date("2026-08-05T12:00:00.000Z");
const days = (n: number) => new Date(NOW.getTime() + n * 24 * 3600_000);

const FOCUS_FLAG = "AIVO_FEATURE_CLASSROOM_SYNC_FOCUS";
let savedFocusFlag: string | undefined;
beforeEach(() => {
  savedFocusFlag = process.env[FOCUS_FLAG];
  delete process.env[FOCUS_FLAG];
});
afterEach(() => {
  if (savedFocusFlag === undefined) delete process.env[FOCUS_FLAG];
  else process.env[FOCUS_FLAG] = savedFocusFlag;
});

type Item = Parameters<typeof planQueueEntry>[0]["item"];
type Alignment = NonNullable<Parameters<typeof planQueueEntry>[0]["alignment"]>;

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    itemKind: "ASSIGNMENT",
    sourceState: "PUBLISHED",
    deletedAt: null,
    dueAt: null,
    availableAt: null,
    publishedAt: null,
    sourceCreatedAt: null,
    ...overrides,
  };
}

function alignment(overrides: Partial<Alignment> = {}): Alignment {
  return { id: "align-1", reviewStatus: "APPROVED", pinnedAt: null, ...overrides };
}

/** Banding truth table runs with the focus-influence gate ON. */
function plan(itemOverrides: Partial<Item>, alignmentInput: Alignment | null, provenance = {}) {
  return planQueueEntry({
    item: item(itemOverrides),
    alignment: alignmentInput,
    provenance,
    now: NOW,
    focusInfluenceEnabled: true,
  });
}

describe("planQueueEntry — exclusion rules (null = never reaches the learner)", () => {
  it("draft and other non-PUBLISHED items are excluded", () => {
    expect(plan({ sourceState: "DRAFT" }, alignment())).toBeNull();
    expect(plan({ sourceState: "ARCHIVED" }, alignment())).toBeNull();
    expect(plan({ sourceState: "DELETED" }, alignment())).toBeNull();
  });

  it("deleted (tombstoned) items are excluded even when PUBLISHED", () => {
    expect(plan({ deletedAt: new Date("2026-08-01T00:00:00Z") }, alignment())).toBeNull();
  });

  it("B05 probe: an item before its availableAt never enters the queue", () => {
    const future = new Date(NOW.getTime() + 24 * 3600_000);
    expect(plan({ availableAt: future }, alignment())).toBeNull();
    // At/after availability it plans normally.
    const past = new Date(NOW.getTime() - 3600_000);
    expect(plan({ availableAt: past }, alignment())).not.toBeNull();
  });

  it("items with no alignment row are excluded", () => {
    expect(plan({}, null)).toBeNull();
  });

  it("PENDING review never reaches a learner", () => {
    expect(plan({}, alignment({ reviewStatus: "PENDING" }))).toBeNull();
  });

  it("REJECTED and IGNORED never reach a learner — even pinned or due tomorrow", () => {
    expect(plan({ dueAt: days(1) }, alignment({ reviewStatus: "REJECTED", pinnedAt: NOW }))).toBeNull();
    expect(plan({ dueAt: days(1) }, alignment({ reviewStatus: "IGNORED", pinnedAt: NOW }))).toBeNull();
  });
});

describe("planQueueEntry — priority bands (focus influence ON)", () => {
  it("APPROVED + pinned → TEACHER_PINNED in the 0-band", () => {
    const p = plan({}, alignment({ pinnedAt: new Date("2026-08-04T00:00:00Z") }));
    expect(p).not.toBeNull();
    expect(p!.priorityReason).toBe("TEACHER_PINNED");
    expect(p!.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.TEACHER_PINNED);
    expect(p!.priority).toBeLessThan(PRIORITY_BANDS.DUE_SOON);
    expect(p!.alignmentId).toBe("align-1");
  });

  it("EDITED counts as authoritative for pinning too", () => {
    const p = plan({}, alignment({ reviewStatus: "EDITED", pinnedAt: NOW }));
    expect(p!.priorityReason).toBe("TEACHER_PINNED");
  });

  it("APPROVED assignment due in 3 days → DUE_SOON band, closer due = higher rank", () => {
    const p = plan({ dueAt: days(3), publishedAt: days(-1) }, alignment());
    expect(p!.priorityReason).toBe("DUE_SOON");
    expect(p!.priority).toBe(PRIORITY_BANDS.DUE_SOON + 3);
    expect(p!.dueAt).toEqual(days(3));

    const sooner = plan({ dueAt: days(1) }, alignment());
    expect(sooner!.priority).toBeLessThan(p!.priority);
  });

  it("an assignment due within the last 24h still counts as DUE_SOON (grace window)", () => {
    const p = plan({ dueAt: new Date(NOW.getTime() - 12 * 3600_000) }, alignment());
    expect(p!.priorityReason).toBe("DUE_SOON");
    expect(p!.priority).toBe(PRIORITY_BANDS.DUE_SOON);
  });

  it("an assignment overdue by more than a day is NOT due-soon", () => {
    const p = plan({ dueAt: days(-3), publishedAt: days(-30) }, alignment());
    expect(p!.priorityReason).toBe("CURRICULUM_ACTIVE");
  });

  it("an assignment due beyond the 7-day window is NOT due-soon", () => {
    const p = plan({ dueAt: days(10), publishedAt: days(-30) }, alignment());
    expect(p!.priorityReason).toBe("CURRICULUM_ACTIVE");
  });

  it("APPROVED material published 5 days ago → NEW_MATERIAL band", () => {
    const p = plan({ itemKind: "MATERIAL", publishedAt: days(-5) }, alignment());
    expect(p!.priorityReason).toBe("NEW_MATERIAL");
    expect(p!.sourceType).toBe("EXTERNAL_MATERIAL");
    expect(p!.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.NEW_MATERIAL);
    expect(p!.priority).toBeLessThan(PRIORITY_BANDS.CURRICULUM_ACTIVE);
  });

  it("materials are never DUE_SOON — a dated material stays in its published-recency band", () => {
    const p = plan({ itemKind: "MATERIAL", dueAt: days(3), publishedAt: days(-5) }, alignment());
    expect(p!.priorityReason).toBe("NEW_MATERIAL");
  });

  it("falls back to sourceCreatedAt for the new-material window when publishedAt is absent", () => {
    const p = plan({ itemKind: "MATERIAL", sourceCreatedAt: days(-2) }, alignment());
    expect(p!.priorityReason).toBe("NEW_MATERIAL");
  });

  it("APPROVED but old (published beyond 14 days, no due date) → CURRICULUM_ACTIVE", () => {
    const p = plan({ publishedAt: days(-30) }, alignment());
    expect(p!.priorityReason).toBe("CURRICULUM_ACTIVE");
    expect(p!.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.CURRICULUM_ACTIVE);
    expect(p!.provenance.supplemental).toBe(false);
  });

  it("SUPPLEMENTAL enters ONLY the curriculum band with supplemental provenance — even pinned and due tomorrow", () => {
    const p = plan(
      { dueAt: days(1), publishedAt: days(-1) },
      alignment({ reviewStatus: "SUPPLEMENTAL", pinnedAt: NOW }),
      { provider: "google_classroom" },
    );
    expect(p).not.toBeNull();
    expect(p!.priorityReason).toBe("CURRICULUM_ACTIVE");
    expect(p!.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.CURRICULUM_ACTIVE);
    expect(p!.provenance).toMatchObject({
      provider: "google_classroom",
      supplemental: true,
      reviewStatus: "SUPPLEMENTAL",
    });
  });

  it("QUIZ/QUESTION count as assignments; ANNOUNCEMENT maps to material", () => {
    expect(plan({ itemKind: "QUIZ", dueAt: days(2) }, alignment())!.sourceType).toBe("EXTERNAL_ASSIGNMENT");
    expect(plan({ itemKind: "QUIZ", dueAt: days(2) }, alignment())!.priorityReason).toBe("DUE_SOON");
    const ann = plan({ itemKind: "ANNOUNCEMENT", publishedAt: days(-1) }, alignment());
    expect(ann!.sourceType).toBe("EXTERNAL_MATERIAL");
  });
});

describe("planQueueEntry — the classroomSyncFocus influence gate", () => {
  it("gate OFF: approved pinned/due-soon items still materialize but are capped at CURRICULUM_ACTIVE", () => {
    const p = planQueueEntry({
      item: item({ dueAt: days(2), publishedAt: days(-1) }),
      alignment: alignment({ pinnedAt: NOW }),
      provenance: {},
      now: NOW,
      focusInfluenceEnabled: false,
    });
    expect(p).not.toBeNull();
    expect(p!.priorityReason).toBe("CURRICULUM_ACTIVE");
    expect(p!.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.CURRICULUM_ACTIVE);
    // Provenance keeps the honest review truth: approved, not supplemental.
    expect(p!.provenance).toMatchObject({ focusInfluence: false, supplemental: false, reviewStatus: "APPROVED" });
  });

  it("gate OFF never resurrects excluded items (PENDING stays null)", () => {
    const p = planQueueEntry({
      item: item({}),
      alignment: alignment({ reviewStatus: "PENDING" }),
      provenance: {},
      now: NOW,
      focusInfluenceEnabled: false,
    });
    expect(p).toBeNull();
  });

  it("defaults to the AIVO_FEATURE_CLASSROOM_SYNC_FOCUS env flag when the param is omitted", () => {
    const input = () => ({
      item: item({ dueAt: days(2) }),
      alignment: alignment(),
      provenance: {},
      now: NOW,
    });
    // Flag unset (beforeEach cleared it) → capped.
    expect(planQueueEntry(input())!.priorityReason).toBe("CURRICULUM_ACTIVE");
    expect(planQueueEntry(input())!.provenance.focusInfluence).toBe(false);
    // Flag on → full banding.
    process.env[FOCUS_FLAG] = "true";
    expect(planQueueEntry(input())!.priorityReason).toBe("DUE_SOON");
    expect(planQueueEntry(input())!.provenance.focusInfluence).toBe(true);
  });
});

describe("priority ordering across bands", () => {
  it("pinned < due-soon < new-material < curriculum, numerically", () => {
    const pinned = plan({ publishedAt: days(-1) }, alignment({ pinnedAt: NOW }))!;
    const dueSoon = plan({ dueAt: days(3), publishedAt: days(-1) }, alignment())!;
    const newMaterial = plan({ itemKind: "MATERIAL", publishedAt: days(-5) }, alignment())!;
    const curriculum = plan({ publishedAt: days(-60) }, alignment())!;
    expect(pinned.priority).toBeLessThan(dueSoon.priority);
    expect(dueSoon.priority).toBeLessThan(newMaterial.priority);
    expect(newMaterial.priority).toBeLessThan(curriculum.priority);
  });

  it("PRIORITY_BANDS exports the documented ladder", () => {
    expect(PRIORITY_BANDS).toEqual({
      TEACHER_PINNED: 0,
      DUE_SOON: 100,
      NEW_MATERIAL: 200,
      CURRICULUM_ACTIVE: 300,
      FALLBACK: 900,
    });
  });
});
