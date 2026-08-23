/**
 * finalizeFailureFrom — the ONE finalize-failure classification both runners
 * use (red-team AIVO P0 §E). Pins that every server failure class maps to its
 * own typed kind (never one generic boolean), that the server's sanitized
 * AIVO-BL ref wins over the transport's AIVO-SVC ref, and that anything
 * unclassified degrades to the SAFE state (retryable transaction — finalize
 * is idempotent).
 */
import { describe, expect, it } from "vitest";
import { finalizeFailureFrom, type FinalizeFailure } from "../baseline-new";

describe("finalizeFailureFrom", () => {
  it("classifies the typed 409 prerequisites gate with its readiness payload", () => {
    const readiness = { canFinalize: false, blockers: [{ code: "parent_assessment_required" }] };
    const f = finalizeFailureFrom({
      code: "baseline_prerequisites_incomplete",
      ref: "AIVO-SVC-409",
      details: { code: "baseline_prerequisites_incomplete", readiness },
    });
    expect(f).toEqual({ kind: "prerequisites", readiness, ref: "AIVO-SVC-409" });
  });

  it("prefers the server's AIVO-BL support ref over the transport ref", () => {
    const f = finalizeFailureFrom({
      code: "finalize_failed",
      ref: "AIVO-SVC-500",
      details: { error: "finalize_failed", retryable: true, ref: "AIVO-BL-ABC123DEF0" },
    });
    expect(f).toEqual({ kind: "transaction", retryable: true, ref: "AIVO-BL-ABC123DEF0" });
  });

  it.each<[string, FinalizeFailure["kind"]]>([
    ["bank_integrity_error", "bankIntegrity"],
    ["baseline_grade_unresolvable", "gradeUnresolvable"],
    ["SVC_401", "sessionExpired"],
    ["SVC_403", "notAuthorized"],
    ["SVC_404", "sessionMissing"],
    ["SVC_500", "transaction"],
    ["SVC_502", "unavailable"],
    ["SVC_503", "unavailable"],
    ["SERVICE_UNREACHABLE", "unavailable"],
    ["SERVICE_UNCONFIGURED", "unavailable"],
    ["ADAPTIVE_BASELINE_UNAVAILABLE", "unavailable"],
    ["finalize_failed", "transaction"],
  ])("%s → %s", (code, kind) => {
    expect(finalizeFailureFrom({ code, ref: "AIVO-SVC-000" }).kind).toBe(kind);
  });

  it("degrades an unknown/absent error to the safe retryable-transaction state", () => {
    expect(finalizeFailureFrom(undefined)).toEqual({ kind: "transaction", retryable: true, ref: null });
    expect(finalizeFailureFrom({ code: "SVC_418" }).kind).toBe("transaction");
  });
});
