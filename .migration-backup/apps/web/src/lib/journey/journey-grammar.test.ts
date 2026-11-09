import { describe, expect, it } from "vitest";
import {
  JOURNEY_ROLES,
  ROLE_ACCENT_CLASS,
  ROLE_CHIP_CLASS,
  ROLE_GLYPH,
  disciplineLabelKey,
  isGuardianRole,
  journeyRoleFor,
} from "./roles";
import {
  JOURNEY_STATUSES,
  ROW_ICON_GLYPH,
  STATUS_CHIP_CLASS,
  STATUS_GLYPH,
  confidenceWordFor,
  liveRegionFor,
  rowIconFor,
  statusForReadinessEntry,
  statusForStage,
  taskSizeFor,
  type ReadinessEntryLike,
} from "./status-grammar";
import {
  INVITE_FAILURE_STATES,
  INVITE_GLYPH,
  INVITE_RECOVERY,
  INVITE_STATES,
  INVITE_STATUS,
  canResend,
  holdsSeat,
  inviteStateFor,
  needsFamilyDecision,
} from "./invite-states";

const entry = (over: Partial<ReadinessEntryLike> = {}): ReadinessEntryLike => ({
  assessmentStatus: "invited",
  syncStatus: "none",
  completionStatus: "pending",
  source: "parent",
  waiverAllowed: true,
  relationshipStatus: "active",
  ...over,
});

describe("journey role identity", () => {
  it("covers all six roles with a glyph and a token-bound chip class", () => {
    for (const role of JOURNEY_ROLES) {
      expect(ROLE_GLYPH[role], role).toBeTruthy();
      expect(ROLE_CHIP_CLASS[role], role).toContain(`journey-role-${role}-bg`);
      expect(ROLE_CHIP_CLASS[role], role).toContain(`journey-role-${role}-fg`);
      expect(ROLE_ACCENT_CLASS[role], role).toContain(`journey-role-${role}-accent`);
    }
  });

  it("files EVERY guardian spelling as a parent, never as a caregiver", () => {
    for (const spelling of [
      "parent",
      "primary_parent",
      "co_parent",
      "coparent",
      "guardian",
      "legal_guardian",
      "step_parent",
      "grandparent",
      "GUARDIAN",
      " Legal_Guardian ",
    ]) {
      expect(journeyRoleFor(spelling), spelling).toBe("parent");
      expect(isGuardianRole(spelling), spelling).toBe(true);
    }
    expect(journeyRoleFor("caregiver")).toBe("caregiver");
    expect(isGuardianRole("caregiver")).toBe(false);
  });

  it("maps clinicians to therapist and school decision-makers to school", () => {
    for (const r of ["speech", "slp", "ot", "behavioral", "counselor", "psychologist"]) {
      expect(journeyRoleFor(r), r).toBe("therapist");
    }
    for (const r of ["school_admin", "district_admin", "sped_admin"]) {
      expect(journeyRoleFor(r), r).toBe("school");
    }
  });

  it("returns null for an unknown role rather than guessing a permission claim", () => {
    expect(journeyRoleFor("bursar")).toBeNull();
    expect(journeyRoleFor(null)).toBeNull();
    expect(journeyRoleFor("")).toBeNull();
  });

  it("normalises therapy disciplines onto catalog leaves", () => {
    expect(disciplineLabelKey("speech-language")).toBe("speech");
    expect(disciplineLabelKey("OT")).toBe("occupational");
    expect(disciplineLabelKey("art therapy")).toBe("other");
    expect(disciplineLabelKey(null)).toBeNull();
  });
});

describe("journey status grammar", () => {
  it("has exactly ten states, each with a chip class bound to its token trio", () => {
    expect(JOURNEY_STATUSES).toHaveLength(10);
    for (const status of JOURNEY_STATUSES) {
      expect(STATUS_CHIP_CLASS[status], status).toContain(`journey-status-${status}-bg`);
      expect(STATUS_CHIP_CLASS[status], status).toContain(`journey-status-${status}-fg`);
      expect(STATUS_GLYPH[status], status).toBeTypeOf("string");
    }
    // required/optional are word-only chips; every other state carries a glyph.
    for (const status of JOURNEY_STATUSES) {
      if (status === "required" || status === "optional") continue;
      expect(STATUS_GLYPH[status].length, status).toBeGreaterThan(0);
    }
  });

  it("dashes the two outline chips and nothing else", () => {
    const dashed = JOURNEY_STATUSES.filter((s) => STATUS_CHIP_CLASS[s].includes("border-dashed"));
    expect(dashed).toEqual(["optional", "waived"]);
  });

  it("reserves the assertive live region for real failures only", () => {
    expect(liveRegionFor("failure")).toBe("alert");
    for (const s of JOURNEY_STATUSES.filter((x) => x !== "failure")) {
      expect(liveRegionFor(s), s).toBe("status");
    }
  });

  it("reads canonical completion before anything else", () => {
    expect(statusForReadinessEntry(entry({ completionStatus: "completed", assessmentStatus: "declined" }))).toBe(
      "complete",
    );
    expect(statusForReadinessEntry(entry({ completionStatus: "waived", assessmentStatus: "expired" }))).toBe("waived");
  });

  it("never paints a plain wait red", () => {
    for (const assessmentStatus of ["not_invited", "invited", "accepted", "submitted_sync_pending"]) {
      expect(statusForReadinessEntry(entry({ assessmentStatus })), assessmentStatus).not.toBe("failure");
    }
    expect(statusForReadinessEntry(entry({ assessmentStatus: "submitted_sync_failed" }))).toBe("failure");
  });

  it("turns a declined / suspended / revoked / non-requirement-grade row into a family decision", () => {
    expect(statusForReadinessEntry(entry({ assessmentStatus: "declined" }))).toBe("decision");
    expect(statusForReadinessEntry(entry({ relationshipStatus: "suspended" }))).toBe("decision");
    expect(statusForReadinessEntry(entry({ relationshipStatus: "revoked" }))).toBe("decision");
    expect(statusForReadinessEntry(entry({ completionStatus: "invalid" }))).toBe("decision");
  });

  it("marks an org-policy row blocked, because the family cannot clear it", () => {
    expect(statusForReadinessEntry(entry({ source: "district", assessmentStatus: "not_invited" }))).toBe("blocked");
    expect(statusForReadinessEntry(entry({ source: "parent", assessmentStatus: "not_invited" }))).toBe("waiting");
  });

  it("distinguishes the family's own untouched task (○) from waiting on somebody else (◔)", () => {
    expect(rowIconFor(entry({ assessmentStatus: "not_invited" }), { awaitingSelf: true })).toBe("not_started");
    expect(rowIconFor(entry({ assessmentStatus: "not_invited" }), { awaitingSelf: false })).toBe("waiting");
    expect(rowIconFor(entry({ assessmentStatus: "submitted_sync_pending" }), { awaitingSelf: true })).toBe("waiting");
    expect(ROW_ICON_GLYPH.not_started).toBe("○");
  });

  it("maps the five projection stage statuses onto the grammar", () => {
    expect(statusForStage({ id: "a", status: "complete", blockers: [] })).toBe("complete");
    expect(statusForStage({ id: "a", status: "active", blockers: [] })).toBe("progress");
    expect(statusForStage({ id: "a", status: "blocked", blockers: ["x"] })).toBe("blocked");
    expect(statusForStage({ id: "a", status: "optional", blockers: [] })).toBe("optional");
    expect(statusForStage({ id: "a", status: "pending", blockers: [] })).toBe("waiting");
  });

  it("expresses effort as a size and refuses to guess one", () => {
    expect(taskSizeFor(8)).toBe("short");
    expect(taskSizeFor(35)).toBe("longer");
    expect(taskSizeFor(null)).toBeNull();
    expect(taskSizeFor(0)).toBeNull();
  });

  it("expresses confidence as words, never a number", () => {
    expect(confidenceWordFor(0.9)).toBe("high");
    expect(confidenceWordFor(0.6)).toBe("early_signal");
    expect(confidenceWordFor(0.2)).toBe("needs_more_evidence");
    expect(confidenceWordFor(null)).toBeNull();
  });
});

describe("invite state matrix", () => {
  it("is exactly the fifteen designed states, each with a glyph and a grammar colour", () => {
    expect(INVITE_STATES).toHaveLength(15);
    for (const state of INVITE_STATES) {
      expect(INVITE_GLYPH[state], state).toBeTruthy();
      expect(JOURNEY_STATUSES).toContain(INVITE_STATUS[state]);
      expect(INVITE_RECOVERY[state], state).toBeDefined();
    }
  });

  it("gives every failure state at least one named recovery", () => {
    for (const state of INVITE_FAILURE_STATES) {
      expect(INVITE_RECOVERY[state].length, state).toBeGreaterThan(0);
    }
  });

  it("resolves the pre-send blocks ahead of any stale row", () => {
    expect(inviteStateFor({ duplicatePrincipal: true, inviteStatus: "PENDING" })).toBe("duplicate");
    expect(inviteStateFor({ seatExhausted: true, inviteStatus: "PENDING" })).toBe("seat_limit");
  });

  it("lets an access decision outrank the assessment ladder", () => {
    expect(
      inviteStateFor({ inviteStatus: "ACCEPTED", relationshipStatus: "suspended", assessmentStatus: "in_progress" }),
    ).toBe("suspended");
    expect(inviteStateFor({ inviteStatus: "ACCEPTED", relationshipStatus: "revoked" })).toBe("revoked");
  });

  it("walks the accepted contributor up the canonical ladder", () => {
    const base = { inviteStatus: "ACCEPTED", relationshipStatus: "active" } as const;
    expect(inviteStateFor({ ...base, assessmentStatus: "accepted" })).toBe("accepted_not_started");
    expect(inviteStateFor({ ...base, assessmentStatus: "in_progress" })).toBe("in_progress");
    expect(inviteStateFor({ ...base, assessmentStatus: "submitted_sync_pending" })).toBe("submitted_confirming");
    expect(inviteStateFor({ ...base, assessmentStatus: "completed" })).toBe("submitted_confirming");
    expect(inviteStateFor({ ...base, assessmentStatus: "completed", syncStatus: "canonical_complete" })).toBe(
      "complete",
    );
    expect(inviteStateFor({ ...base, completionStatus: "completed" })).toBe("complete");
  });

  it("never claims Complete from a submitted-but-unconfirmed answer", () => {
    const state = inviteStateFor({
      inviteStatus: "ACCEPTED",
      relationshipStatus: "active",
      assessmentStatus: "completed",
      syncStatus: "canonical_pending",
    });
    expect(state).toBe("submitted_confirming");
    expect(INVITE_STATUS[state]).toBe("waiting");
  });

  it("separates the delivery overlay from the invite status", () => {
    expect(inviteStateFor({ inviteStatus: "PENDING", emailDelivery: "failed" })).toBe("delivery_failed");
    expect(inviteStateFor({ inviteStatus: "PENDING", emailDelivery: "queued" })).toBe("sending");
    // family-svc's own outbox spells the in-flight state "pending".
    expect(inviteStateFor({ inviteStatus: "PENDING", emailDelivery: "pending" })).toBe("sending");
    expect(inviteStateFor({ inviteStatus: "PENDING", emailDelivery: "sending" })).toBe("sending");
    expect(inviteStateFor({ inviteStatus: "PENDING", emailDelivery: "delivered" })).toBe("sent");
    // A delivery overlay must never downgrade an already-accepted invite.
    expect(inviteStateFor({ inviteStatus: "ACCEPTED", relationshipStatus: "active", emailDelivery: "failed" })).toBe(
      "accepted_not_started",
    );
  });

  it("falls back to not_invited only when there is genuinely no row", () => {
    expect(inviteStateFor({})).toBe("not_invited");
    expect(inviteStateFor({ assessmentStatus: "not_invited" })).toBe("not_invited");
    expect(inviteStateFor({ assessmentStatus: "invited" })).toBe("sent");
  });

  it("frees a seat only for the three statuses family-svc frees", () => {
    for (const state of ["revoked", "declined", "expired", "not_invited"] as const) {
      expect(holdsSeat(state), state).toBe(false);
    }
    for (const state of ["sent", "sending", "accepted", "in_progress", "complete", "suspended"] as const) {
      expect(holdsSeat(state), state).toBe(true);
    }
  });

  it("offers resend exactly where the server allows it", () => {
    expect(canResend("sent")).toBe(true);
    expect(canResend("declined")).toBe(true);
    expect(canResend("delivery_failed")).toBe(true);
    expect(canResend("expired")).toBe(false);
    expect(canResend("complete")).toBe(false);
  });

  it("auto-flags a required row that will never arrive on its own", () => {
    for (const state of ["declined", "expired", "revoked", "suspended"] as const) {
      expect(needsFamilyDecision(state, true), state).toBe(true);
      expect(needsFamilyDecision(state, false), state).toBe(false);
    }
    expect(needsFamilyDecision("in_progress", true)).toBe(false);
  });
});
