/**
 * D10 (owner accepted the recommended default on 2026-11-15): co-parent seats
 * on family-svc's parent roster are mirrored into the web store limited to
 * their own permission profile, and never as full guardians.
 *
 *   • applyGuardianRoster writes owner (and pre-D10, unmarked) entries into
 *     guardianIds as before, and never a co-parent entry, whatever its
 *     profile — including a profile that grants nothing;
 *   • mirroredCoParentPermissions holds each seat's own profile, and a later
 *     roster without the seat drops it;
 *   • the client mapper (adaptLearners) and the canonical guardianship check
 *     leave co-parent entries out, since both present a guardian.
 *
 * The web store is a recording fake; every id is synthetic.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../db/client";
import {
  applyGuardianRoster,
  mirroredCoParentPermissions,
  resetGuardianScopeSyncTtl,
} from "../services/family/guardian-scope-sync";
import { adaptLearners, isGuardianRosterEntry } from "@/lib/api/wire/family";

const ACTOR = { id: "d10-parent", tenantId: "d10-tenant" };

function fakeDb() {
  const inserted: string[] = [];
  const db = {
    insert: () => ({
      values: (v: { id: string }) => ({
        onConflictDoNothing: async () => {
          inserted.push(v.id);
        },
      }),
    }),
    select: () => ({ from: () => ({ where: async () => [{ id: "x", guardianIds: [ACTOR.id] }] }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
  return { db: db as unknown as Db, inserted };
}

beforeEach(() => resetGuardianScopeSyncTtl());

describe("applyGuardianRoster with co-parent seats (D10)", () => {
  it("mirrors owner and unmarked entries as guardians, and each co-parent seat only as its profile", async () => {
    const { db, inserted } = fakeDb();
    await applyGuardianRoster(db, ACTOR, [
      { id: "own", name: "Own Kid", relationship: "owner" },
      { id: "legacy", name: "Legacy Kid" },
      { id: "viewer", name: "Viewer Kid", relationship: "co_parent", permissions: ["view_progress"] },
      { id: "reports", name: "Reports Kid", relationship: "co_parent", permissions: ["view_reports", "view_progress", "view_reports"] },
      { id: "nothing", name: "Nothing Kid", relationship: "co_parent", permissions: [] },
      { id: "junk", name: "Junk Kid", relationship: "co_parent", permissions: "view_progress" },
      { id: "stranger", name: "Unknown Kid", relationship: "caregiver" },
    ]);
    expect(inserted).toEqual(["own", "legacy"]);
    expect(mirroredCoParentPermissions(ACTOR.id, "viewer")).toEqual(["view_progress"]);
    expect(mirroredCoParentPermissions(ACTOR.id, "reports")).toEqual(["view_progress", "view_reports"]);
    expect(mirroredCoParentPermissions(ACTOR.id, "nothing")).toEqual([]);
    expect(mirroredCoParentPermissions(ACTOR.id, "junk")).toEqual([]);
    expect(mirroredCoParentPermissions(ACTOR.id, "stranger")).toBeNull();
    expect(mirroredCoParentPermissions(ACTOR.id, "own")).toBeNull();
  });

  it("a later roster without the seat drops its mirrored profile", async () => {
    const { db } = fakeDb();
    await applyGuardianRoster(db, ACTOR, [{ id: "viewer", name: "V", relationship: "co_parent", permissions: ["view_progress"] }]);
    expect(mirroredCoParentPermissions(ACTOR.id, "viewer")).toEqual(["view_progress"]);
    await applyGuardianRoster(db, ACTOR, [{ id: "own", name: "O", relationship: "owner" }]);
    expect(mirroredCoParentPermissions(ACTOR.id, "viewer")).toBeNull();
  });
});

describe("guardian presenters leave co-parent seats out (D10)", () => {
  it("isGuardianRosterEntry: owner and unmarked only", () => {
    expect(isGuardianRosterEntry({ relationship: "owner" })).toBe(true);
    expect(isGuardianRosterEntry({})).toBe(true);
    expect(isGuardianRosterEntry({ relationship: "co_parent" })).toBe(false);
    expect(isGuardianRosterEntry({ relationship: "guardian" })).toBe(false);
    expect(isGuardianRosterEntry(null)).toBe(false);
  });

  it("adaptLearners lists owner entries with the parent as guardian, never a co-parent seat", () => {
    const out = adaptLearners(
      {
        activities: [],
        learners: [
          { id: "own", name: "Own Kid (K-5)", relationship: "owner" },
          { id: "seat", name: "Seat Kid", relationship: "co_parent", permissions: ["view_progress"] },
          { id: "legacy", name: "Legacy Kid" },
        ],
      },
      ACTOR.id,
    );
    expect(out.map((l) => l.id)).toEqual(["own", "legacy"]);
    expect(out.every((l) => l.guardianIds.includes(ACTOR.id))).toBe(true);
  });
});
