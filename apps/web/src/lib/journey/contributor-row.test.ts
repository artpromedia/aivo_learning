/**
 * R3 contributor-row mapper: the five status fields stay separate, and a
 * field with no source renders NO pill (undefined), never a guessed value.
 * Run: pnpm exec vitest run src/lib/journey/contributor-row.test.ts
 */
import { describe, expect, it } from "vitest";
import { mapContributorRow, memberStatusInputs } from "./contributor-row";

describe("mapContributorRow (R3)", () => {
  it("an invited contributor shows access undefined + submission invited + its policy", () => {
    const row = mapContributorRow({ inviteStatus: "pending", required: "required" });
    expect(row.access).toBeUndefined();
    expect(row.submission?.state).toBe("invited");
    expect(row.policy).toBe("required");
    expect(row.review).toBeUndefined();
  });

  it("a member who never got an invite renders no submission pill", () => {
    const row = mapContributorRow({ required: "optional" });
    expect(row.submission).toBeUndefined();
    expect(row.access).toBeUndefined();
    expect(row.policy).toBe("optional");
  });

  it("submitted + review facts surface version and rev when read", () => {
    const row = mapContributorRow({
      inviteStatus: "accepted",
      assessmentStatus: "completed",
      submittedAt: "2026-10-01T10:00:00Z",
      instrumentVersion: "v3",
      reviewState: "under_review",
      reviewRev: 2,
      required: "recommended",
    });
    expect(row.access).toBe("active");
    expect(row.submission).toMatchObject({ state: "submitted", version: "v3", at: "2026-10-01T10:00:00Z" });
    expect(row.review).toEqual({ state: "under_review", rev: 2 });
  });

  it("revoked relationship outranks the submission ladder", () => {
    const row = mapContributorRow({ inviteStatus: "accepted", relationshipStatus: "revoked", required: "required" });
    expect(row.access).toBe("revoked");
    expect(row.submission).toBeUndefined();
  });

  it("a suspended relationship is 'suspended' — never 'withdrawn'", () => {
    const row = mapContributorRow({ inviteStatus: "accepted", relationshipStatus: "suspended" });
    expect(row.access).toBe("suspended");
  });

  it("'withdrawn' only appears when a source says the contributor withdrew", () => {
    expect(mapContributorRow({ selfWithdrawn: true, inviteStatus: "accepted" }).access).toBe("withdrawn");
    expect(mapContributorRow({ inviteStatus: "expired" }).access).not.toBe("withdrawn");
  });

  it("touchedFields are the learner-profile fields the input touched, null when the read has none", () => {
    expect(mapContributorRow({ touchedFields: ["communication", "sensory"] }).touchedFields).toEqual(["communication", "sensory"]);
    expect(mapContributorRow({ inviteStatus: "pending" }).touchedFields).toBeNull();
  });

  it("conflicts are per-field informant value conflicts from real data, null otherwise", () => {
    const conflict = { field: "communication", values: [{ informant: "parent", sharedWithViewer: true, value: "aac" }, { informant: "teacher", sharedWithViewer: false }] };
    expect(mapContributorRow({ informantConflicts: [conflict] }).conflicts).toEqual([conflict]);
    // A live relationship plus a dead invite is a data note, NOT a conflict.
    expect(mapContributorRow({ inviteStatus: "expired", relationshipStatus: "active" }).conflicts).toBeNull();
  });
});

describe("memberStatusInputs", () => {
  it("maps the six canonical member statuses onto the invite matrix", () => {
    expect(mapContributorRow({ ...memberStatusInputs("contributed"), required: "required" }).submission?.state).toBe("submitted");
    expect(mapContributorRow({ ...memberStatusInputs("invited") }).submission?.state).toBe("invited");
    expect(mapContributorRow({ ...memberStatusInputs("revoked") }).access).toBe("revoked");
    expect(mapContributorRow({ ...memberStatusInputs("declined") }).submission?.state).toBe("declined");
    expect(mapContributorRow({ ...memberStatusInputs("expired") }).submission?.state).toBe("expired");
  });
});

describe("WS3 contributor-row three-way states", () => {
  it("null informantConflicts/touchedFields stay null (unavailable), distinct from []", () => {
    const row = mapContributorRow({ inviteStatus: "accepted" });
    expect(row.conflicts).toBeNull();
    expect(row.touchedFields).toBeNull();
  });

  it("[] informantConflicts/touchedFields stay [] (authoritatively none)", () => {
    const row = mapContributorRow({ inviteStatus: "accepted", informantConflicts: [], touchedFields: [] });
    expect(row.conflicts).toEqual([]);
    expect(row.touchedFields).toEqual([]);
  });

  it("non-empty conflicts and versions pass through", () => {
    const versions = [{ version: 2, createdAt: "2026-10-02T00:00:00Z", touchedFields: ["notes"] }];
    const row = mapContributorRow({
      inviteStatus: "accepted",
      informantConflicts: [{ field: "communicationMode", values: [{ informant: "u1", sharedWithViewer: true, value: "speech" }] }],
      touchedFields: ["communicationMode"],
      versions,
    });
    expect(row.conflicts).toHaveLength(1);
    expect(row.touchedFields).toEqual(["communicationMode"]);
    expect(row.versions).toEqual(versions);
  });
});
