/**
 * Contributor-step invariants (mission 9c): saga call shapes and the
 * never-pre-toggled rule.
 */
import { describe, it, expect } from "vitest";
import {
  buildSagaPayload,
  canContinue,
  emptyInviteForm,
  isValidInviteEmail,
  suggestionFromMember,
} from "./contributor-step";

describe("never-pre-toggled invariant", () => {
  it("the empty invite form starts with required=false and no due date", () => {
    for (const role of ["teacher", "caregiver", "therapist"] as const) {
      const form = emptyInviteForm(role);
      expect(form.required).toBe(false);
      expect(form.dueAt).toBeNull();
      expect(form.email).toBe("");
    }
  });

  it("suggestion cards start unselected and not-required for every role", () => {
    for (const teamRole of ["teacher", "caregiver", "therapist"]) {
      const s = suggestionFromMember({ id: "m1", name: "Sam", teamRole, email: "s@x.io" });
      expect(s).not.toBeNull();
      expect(s!.selected).toBe(false);
      expect(s!.required).toBe(false);
      expect(s!.dueAt).toBeNull();
    }
  });

  it("non-contributor roles produce no suggestion card", () => {
    expect(suggestionFromMember({ id: "m2", name: "Pat", teamRole: "admin" })).toBeNull();
  });
});

describe("saga payload shape (POST baseline-contributors)", () => {
  it("carries an EXPLICIT required flag and trims the email", () => {
    expect(buildSagaPayload({ role: "teacher", email: "  t@school.org ", required: false })).toEqual({
      role: "teacher",
      email: "t@school.org",
      required: false,
    });
    expect(buildSagaPayload({ role: "caregiver", email: "c@x.io", required: true })).toEqual({
      role: "caregiver",
      email: "c@x.io",
      required: true,
    });
  });

  it("omits unset optionals instead of sending null", () => {
    const p = buildSagaPayload({ role: "teacher", email: "t@x.io", required: false, dueAt: null, discipline: null });
    expect("dueAt" in p).toBe(false);
    expect("discipline" in p).toBe(false);
  });

  it("includes dueAt when set, and discipline for therapists only", () => {
    expect(
      buildSagaPayload({ role: "therapist", email: "slp@x.io", required: true, dueAt: "2026-08-15", discipline: "speech" }),
    ).toEqual({ role: "therapist", email: "slp@x.io", required: true, dueAt: "2026-08-15", discipline: "speech" });
    const teacher = buildSagaPayload({ role: "teacher", email: "t@x.io", required: false, discipline: "speech" });
    expect("discipline" in teacher).toBe(false);
  });

  it("coerces required to a strict boolean", () => {
    const p = buildSagaPayload({ role: "teacher", email: "t@x.io", required: undefined as unknown as boolean });
    expect(p.required).toBe(false);
  });
});

describe("continue gating — policy-valid by default", () => {
  it("zero selections + empty invite form = continue enabled ('just you is enough')", () => {
    expect(canContinue({ pendingInviteEmail: "", selectedSuggestions: 0, sending: false })).toBe(true);
  });
  it("selected suggestions do not block continue (they are sent on continue)", () => {
    expect(canContinue({ pendingInviteEmail: "", selectedSuggestions: 3, sending: false })).toBe(true);
  });
  it("a half-typed email blocks continue so it is never silently dropped", () => {
    expect(canContinue({ pendingInviteEmail: "t@sch", selectedSuggestions: 0, sending: false })).toBe(false);
  });
  it("in-flight sends block continue", () => {
    expect(canContinue({ pendingInviteEmail: "", selectedSuggestions: 0, sending: true })).toBe(false);
  });
});

describe("email validation", () => {
  it("accepts plain addresses, rejects blanks/malformed", () => {
    expect(isValidInviteEmail("teacher@school.org")).toBe(true);
    expect(isValidInviteEmail("  teacher@school.org  ")).toBe(true);
    expect(isValidInviteEmail("")).toBe(false);
    expect(isValidInviteEmail("nope")).toBe(false);
    expect(isValidInviteEmail("a b@c.d")).toBe(false);
  });
});
