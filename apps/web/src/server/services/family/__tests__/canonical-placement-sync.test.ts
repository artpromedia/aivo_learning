/**
 * The parent roster's read-back of identity-svc's canonical learner record:
 * what is copied onto the local row, what is never copied, and what a
 * learner without a local row is given.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import type { IdentityCall } from "../identity-upstream";

const callIdentity = vi.fn<(...args: unknown[]) => Promise<IdentityCall>>();
vi.mock("../identity-upstream", async (importOriginal) => {
  const real = await importOriginal<typeof import("../identity-upstream")>();
  return { ...real, callIdentity: (...args: unknown[]) => callIdentity(...args) };
});

import {
  CANONICAL_READ_TIMEOUT_MS,
  canonicalGradeSourcesOf,
  familyOnlyPlacement,
  placementPatch,
  readCanonicalPlacements,
  refreshLocalPlacement,
  type CanonicalLearner,
  type LocalPlacementRow,
} from "../canonical-placement-sync";

const row = (over: Partial<LocalPlacementRow> = {}): LocalPlacementRow => ({
  id: "l-1",
  firstName: "Maya",
  lastName: "Okoro",
  grade: "Grade 4",
  dateOfBirth: "2016-03-01",
  gradeSource: "parent_selected",
  gradeSchoolYear: "2026-27",
  gradeRuleVersion: "grade-placement/1",
  gradeNeedsConfirmation: false,
  ...over,
});

describe("placementPatch", () => {
  it("changes nothing when the canonical learner matches", () => {
    expect(
      placementPatch(row(), {
        id: "l-1", name: "Maya Okoro", gradeLevel: "Grade 4", gradeSource: "parent_selected",
        gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2016-03-01",
      }),
    ).toEqual({});
  });

  it("copies a changed date of birth and the grade that came with it", () => {
    expect(
      placementPatch(row(), {
        id: "l-1", name: "Maya Okoro", gradeLevel: "Grade 2", gradeSource: "suggested_confirmed",
        gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2018-06-04",
      }),
    ).toEqual({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
  });

  it("copies a grade the school-year rollover advanced, with the provenance identity-svc kept for it", () => {
    expect(
      placementPatch(row(), {
        id: "l-1", gradeLevel: "Grade 5", gradeSource: "parent_selected", gradeSchoolYear: "2027-28",
        gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: true,
      }),
    ).toEqual({ grade: "Grade 5", gradeSchoolYear: "2027-28", gradeNeedsConfirmation: true });
  });

  it("carries a parent's override through as an override: the grade is never recomputed from the date", () => {
    // Born June 2018 suggests about Grade 2; the parent's Grade 6 stays Grade 6.
    expect(
      placementPatch(row({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" }), {
        id: "l-1", gradeLevel: "Grade 6", gradeSource: "parent_override", gradeSchoolYear: "2026-27",
        gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2018-06-04",
      }),
    ).toEqual({ grade: "Grade 6", gradeSource: "parent_override" });
    // And a local override is not touched by a matching canonical one.
    expect(
      placementPatch(row({ grade: "Grade 6", gradeSource: "parent_override", dateOfBirth: "2018-06-04" }), {
        id: "l-1", gradeLevel: "Grade 6", gradeSource: "parent_override", gradeSchoolYear: "2026-27",
        gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2018-06-04",
      }),
    ).toEqual({});
  });

  it("a changed grade that arrives without provenance does not keep the old grade's provenance", () => {
    // The old source described Grade 4. Left in place it would label Grade 5
    // as the parent's own override, which nobody chose.
    expect(
      placementPatch(row({ gradeSource: "parent_override" }), { id: "l-1", gradeLevel: "Grade 5", gradeSource: null, gradeSchoolYear: null, gradeRuleVersion: null }),
    ).toEqual({ grade: "Grade 5", gradeSource: null, gradeSchoolYear: null, gradeRuleVersion: null });
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "Grade 5", gradeSource: "made_up" })).toEqual({
      grade: "Grade 5", gradeSource: null, gradeSchoolYear: null, gradeRuleVersion: null,
    });
  });

  it("an unchanged grade keeps its local provenance when identity-svc sends none", () => {
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "Grade 4", gradeSource: null, gradeSchoolYear: null, gradeRuleVersion: null })).toEqual({});
    // Same grade in another spelling is the same grade: the spelling is normalized, nothing is cleared.
    expect(placementPatch(row({ grade: "4" }), { id: "l-1", gradeLevel: "Grade 4", gradeSource: null })).toEqual({ grade: "Grade 4" });
  });

  it("copies a renamed learner", () => {
    expect(placementPatch(row(), { id: "l-1", name: "Maya Ada Okoro" })).toEqual({ lastName: "Ada Okoro" });
    expect(placementPatch(row(), { id: "l-1", name: "Mia Okoro" })).toEqual({ firstName: "Mia" });
  });

  it("never empties the last name: a canonical first name only leaves it as it is", () => {
    expect(placementPatch(row(), { id: "l-1", name: "Maya" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", name: "Mia" })).toEqual({ firstName: "Mia" });
    expect(placementPatch(row(), { id: "l-1", name: "   " })).toEqual({});
  });

  it("never clears or guesses: unreadable grade, malformed, impossible, absent or null date", () => {
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "sophomore", gradeSource: "parent_override" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", dateOfBirth: "04/06/2018" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", dateOfBirth: "2018-02-31" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", dateOfBirth: null })).toEqual({});
    expect(placementPatch(row(), { id: "l-1" })).toEqual({});
  });

  it("ignores a grade source outside the known set while the grade is unchanged", () => {
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "Grade 4", gradeSource: "made_up" })).toEqual({});
  });
});

const PARENT = { id: "parent-1", role: "parent", tenantId: "tenant-1" };
const mine = (over: Partial<CanonicalLearner> = {}): CanonicalLearner => ({
  id: "l-1", tenantId: "tenant-1", parentId: "parent-1", name: "Maya Okoro", gradeLevel: "Grade 2", gradeSource: "suggested_confirmed",
  gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false,
  dateOfBirth: "2018-06-04", ageYears: 8, needsDateOfBirth: false,
  ...over,
});
const answered = (json: unknown, status = 200): IdentityCall => ({ kind: "response", status, json, retryAfter: null });

describe("readCanonicalPlacements", () => {
  beforeEach(() => {
    callIdentity.mockReset();
  });

  it("asks identity-svc for the learner list once, with a bounded wait, and keys the answer by id", async () => {
    callIdentity.mockResolvedValue(answered([mine(), mine({ id: "l-2", name: "Bo Okoro" })]));
    const got = await readCanonicalPlacements(PARENT);
    expect(callIdentity).toHaveBeenCalledTimes(1);
    expect(callIdentity).toHaveBeenCalledWith(PARENT, "GET", ["api", "users", "learners"], { timeoutMs: CANONICAL_READ_TIMEOUT_MS });
    expect([...got!.keys()]).toEqual(["l-1", "l-2"]);
  });

  it("reads the list from a { data: [...] } envelope too", async () => {
    callIdentity.mockResolvedValue(answered({ data: [mine()] }));
    expect([...(await readCanonicalPlacements(PARENT))!.keys()]).toEqual(["l-1"]);
  });

  it.each<[string, IdentityCall | Error]>([
    ["unconfigured", { kind: "unconfigured" }],
    ["unreachable or slow", { kind: "unavailable" }],
    ["a refusal", answered({ error: "Not authorized" }, 403)],
    ["a body that is not a list", answered({ learners: "nope" })],
    ["an unreadable body", answered(null)],
    ["an empty list (identity-svc's answer on its own internal error)", answered([])],
    ["a thrown call", new Error("boom")],
  ])("is null, never an empty placement, for %s", async (_label, outcome) => {
    if (outcome instanceof Error) callIdentity.mockRejectedValue(outcome);
    else callIdentity.mockResolvedValue(outcome);
    expect(await readCanonicalPlacements(PARENT)).toBeNull();
  });

  it("uses only the actor's own learners in the actor's tenant", async () => {
    callIdentity.mockResolvedValue(
      answered([
        mine({ id: "own" }),
        mine({ id: "other-tenant", tenantId: "tenant-2" }),
        mine({ id: "other-parent", parentId: "parent-2" }),
        mine({ id: "no-tenant", tenantId: undefined }),
        mine({ id: "no-parent", parentId: null }),
        { tenantId: "tenant-1", parentId: "parent-1" },
        "not-a-record",
        null,
      ]),
    );
    expect([...(await readCanonicalPlacements(PARENT))!.keys()]).toEqual(["own"]);
  });

  it("is null when nothing in the answer is the actor's own", async () => {
    callIdentity.mockResolvedValue(answered([mine({ tenantId: "tenant-2" }), mine({ parentId: "parent-2" })]));
    expect(await readCanonicalPlacements(PARENT)).toBeNull();
  });

  it("does not ask at all for a role whose list is not a family's roster", async () => {
    for (const role of ["teacher", "caregiver", "district_admin", "platform_admin", "learner"]) {
      expect(await readCanonicalPlacements({ ...PARENT, role })).toBeNull();
    }
    expect(callIdentity).not.toHaveBeenCalled();
  });
});

describe("refreshLocalPlacement", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  async function seed(over: Partial<typeof schema.learners.$inferInsert> = {}) {
    const [inserted] = await db
      .insert(schema.learners)
      .values({
        tenantId: "tenant-1", firstName: "Maya", lastName: "Okoro", grade: "Grade 4", guardianIds: ["parent-1"],
        dateOfBirth: "2016-03-01", gradeSource: "parent_selected", gradeSchoolYear: "2026-27",
        gradeRuleVersion: "grade-placement/1", gradeNeedsConfirmation: false,
        ...over,
      })
      .returning();
    return inserted;
  }
  const stored = async (id: string) => (await db.select().from(schema.learners).where(eq(schema.learners.id, id)))[0];
  const placements = (...list: CanonicalLearner[]) => new Map(list.map((c) => [c.id, c]));

  it("writes what differs and returns the rows as they now stand", async () => {
    const local = await seed();
    const [out] = await refreshLocalPlacement(db, PARENT, [local], placements(mine({ id: local.id })), { persist: true });
    expect(out).toMatchObject({ id: local.id, grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
    expect(await stored(local.id)).toMatchObject({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04", lastName: "Okoro" });
  });

  it("keeps the stored last name when the canonical name is a first name only (O32: today's behaviour, kept)", async () => {
    // A last name removed upstream stays in the local mirror; only the first name follows.
    const local = await seed({ firstName: "Maya", lastName: "Okoro" });
    const firstOnly = { id: local.id, tenantId: "tenant-1", parentId: "parent-1", name: "Mia" };
    const [out] = await refreshLocalPlacement(db, PARENT, [local], placements(firstOnly), { persist: true });
    expect(out).toMatchObject({ firstName: "Mia", lastName: "Okoro" });
    expect(await stored(local.id)).toMatchObject({ firstName: "Mia", lastName: "Okoro" });
    // A second read with the same first-name-only answer changes nothing.
    const again = await stored(local.id);
    const [same] = await refreshLocalPlacement(db, PARENT, [again], placements(firstOnly), { persist: true });
    expect(same).toBe(again);
    expect(await stored(local.id)).toMatchObject({ firstName: "Mia", lastName: "Okoro" });
  });

  it("returns the very same rows, unwritten, when there is no canonical answer", async () => {
    const local = await seed();
    const rows = [local];
    expect(await refreshLocalPlacement(db, PARENT, rows, null, { persist: true })).toBe(rows);
    expect(await refreshLocalPlacement(db, PARENT, rows, new Map(), { persist: true })).toBe(rows);
    expect(await stored(local.id)).toMatchObject({ grade: "Grade 4", dateOfBirth: "2016-03-01" });
  });

  it("leaves a row alone when the canonical answer has no record for it", async () => {
    const local = await seed();
    const [out] = await refreshLocalPlacement(db, PARENT, [local], placements(mine({ id: "someone-else" })), { persist: true });
    expect(out).toBe(local);
    expect(await stored(local.id)).toMatchObject({ grade: "Grade 4" });
  });

  it("never writes a row in another tenant, whatever it is handed", async () => {
    const foreign = await seed({ tenantId: "tenant-2" });
    const [out] = await refreshLocalPlacement(db, PARENT, [foreign], placements(mine({ id: foreign.id })), { persist: true });
    expect(out).toBe(foreign);
    expect(await stored(foreign.id)).toMatchObject({ tenantId: "tenant-2", grade: "Grade 4", dateOfBirth: "2016-03-01" });
  });

  it("never writes a row the actor does not guard, whatever it is handed", async () => {
    const theirs = await seed({ guardianIds: ["parent-2"] });
    const [out] = await refreshLocalPlacement(db, PARENT, [theirs], placements(mine({ id: theirs.id })), { persist: true });
    expect(out).toBe(theirs);
    expect(await stored(theirs.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01" });
  });

  it("persist: false writes nothing and lays the canonical values over the returned rows only", async () => {
    const local = await seed();
    const [out] = await refreshLocalPlacement(db, PARENT, [local], placements(mine({ id: local.id })), { persist: false });
    expect(out).toMatchObject({ id: local.id, grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
    expect(await stored(local.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01" });
  });

  it("persist: false keeps the scope rule: a row in another tenant or of another guardian is returned as it was read", async () => {
    const foreign = await seed({ tenantId: "tenant-2" });
    const theirs = await seed({ guardianIds: ["parent-2"] });
    const out = await refreshLocalPlacement(db, PARENT, [foreign, theirs], placements(mine({ id: foreign.id }), mine({ id: theirs.id })), { persist: false });
    expect(out[0]).toBe(foreign);
    expect(out[1]).toBe(theirs);
  });

  it("a failed write leaves that row as it was read and does not throw", async () => {
    const local = await seed();
    const broken = {
      update: () => {
        throw new Error("write refused, params: 2018-06-04");
      },
    } as unknown as Db;
    const [out] = await refreshLocalPlacement(broken, PARENT, [local], placements(mine({ id: local.id })), { persist: true });
    expect(out).toBe(local);
  });
});

describe("familyOnlyPlacement", () => {
  it("gives a learner without a local row the canonical grade, provenance and age", () => {
    expect(familyOnlyPlacement(mine())).toEqual({
      age: 8, gradeBand: "K-2", gradeLevel: "Grade 2", gradeSource: "suggested_confirmed", gradeSchoolYear: "2026-27",
      gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, ageYears: 8, ageBand: "g35",
      needsDateOfBirth: false, requiresParentConsent: true,
    });
  });

  it("keeps a parent's override as it is, next to the real age", () => {
    expect(familyOnlyPlacement(mine({ gradeLevel: "Grade 6", gradeSource: "parent_override" }))).toMatchObject({
      age: 8, ageYears: 8, gradeLevel: "Grade 6", gradeBand: "6-8", gradeSource: "parent_override",
    });
  });

  it("without a date of birth on file: the grade estimate for the age, the date still asked for, consent on", () => {
    expect(familyOnlyPlacement(mine({ gradeLevel: "Grade 9", gradeSource: "parent_selected", dateOfBirth: null, ageYears: null, needsDateOfBirth: true }))).toMatchObject({
      age: 14, ageYears: null, ageBand: null, gradeLevel: "Grade 9", gradeBand: "9-12", needsDateOfBirth: true, requiresParentConsent: true,
    });
  });

  it("an age of 13 or more turns the under-13 consent rule off", () => {
    expect(familyOnlyPlacement(mine({ gradeLevel: "Grade 8", ageYears: 13 }))).toMatchObject({ age: 13, ageBand: "g68", requiresParentConsent: false });
  });

  it("an age without a readable grade states the age and no grade", () => {
    const got = familyOnlyPlacement(mine({ gradeLevel: "sophomore" }));
    expect(got).toMatchObject({ age: 8, ageYears: 8, gradeBand: "" });
    expect(got).not.toHaveProperty("gradeLevel");
    expect(got).not.toHaveProperty("gradeSource");
    expect(got).not.toHaveProperty("placementUnavailable");
  });

  it("says the placement is unavailable, and invents nothing, with no canonical record or an unreadable one", () => {
    const unavailable = { age: 0, gradeBand: "", placementUnavailable: true };
    expect(familyOnlyPlacement(undefined)).toEqual(unavailable);
    expect(familyOnlyPlacement({ id: "l-1" })).toEqual(unavailable);
    expect(familyOnlyPlacement(mine({ gradeLevel: null, ageYears: null }))).toEqual(unavailable);
    expect(familyOnlyPlacement(mine({ gradeLevel: "sophomore", ageYears: "8" }))).toEqual(unavailable);
  });

  it("never carries the date of birth", () => {
    expect(JSON.stringify(familyOnlyPlacement(mine()))).not.toContain("2018-06-04");
  });
});

describe("canonicalGradeSourcesOf", () => {
  const placements = (...list: CanonicalLearner[]) => new Map(list.map((c) => [c.id, c]));

  it("names the recorded source of each canonical learner, with or without a local row", () => {
    const canonical = placements(
      mine({ id: "l-override", gradeSource: "parent_override" }),
      mine({ id: "l-confirmed", gradeSource: "suggested_confirmed" }),
      mine({ id: "l-none", gradeSource: null }),
    );
    expect(canonicalGradeSourcesOf(canonical)).toEqual({
      "l-override": "parent_override",
      "l-confirmed": "suggested_confirmed",
      "l-none": null,
    });
  });

  it("leaves out a record that states no source or one this build does not know: not known is not 'none'", () => {
    const canonical = placements(mine({ id: "l-unknown", gradeSource: "made_up" }), mine({ id: "l-absent", gradeSource: undefined }), mine({ id: "l-ok" }));
    expect(canonicalGradeSourcesOf(canonical)).toEqual({ "l-ok": "suggested_confirmed" });
  });

  it("is null with no canonical answer, and when no record states a readable source", () => {
    expect(canonicalGradeSourcesOf(null)).toBeNull();
    expect(canonicalGradeSourcesOf(placements(mine({ id: "l-unknown", gradeSource: "made_up" })))).toBeNull();
  });
});
