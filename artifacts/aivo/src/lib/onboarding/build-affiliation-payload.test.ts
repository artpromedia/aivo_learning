/**
 * Shared affiliation-confirmation payload builder — the contract that fixes
 * the iPad "Nothing was changed" defect: an external-school-only
 * confirmation must OMIT district fields (never send districtId: null),
 * and every failure keeps its typed code + sanitized support ref.
 */
import { describe, it, expect } from "vitest";
import {
  buildAffiliationPayload,
  confirmFailureFrom,
  confirmFailureKindFor,
  hasSchoolBinding,
} from "./build-affiliation-payload";

const CANDIDATE = { districtId: "4818300", districtName: "Mansfield ISD" };

function assertNoForbiddenValues(value: unknown, path = "$"): void {
  expect(value, `${path} must not be undefined`).not.toBeUndefined();
  expect(value, `${path} must not be null`).not.toBeNull();
  if (typeof value === "string") {
    expect(value, `${path} must be trimmed`).toBe(value.trim());
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // evidence.pickedRank / evidence.queryKind are the ONLY legal nulls.
      if (k === "pickedRank" || k === "queryKind") continue;
      assertNoForbiddenValues(v, `${path}.${k}`);
    }
  }
}

describe("external-school-only confirmation (the production defect)", () => {
  const payload = buildAffiliationPayload({
    schoolingMode: "in_school",
    schoolBound: true,
    pickedCandidate: null,
    pickedRank: -1,
    candidateCount: 3,
    externalSchoolName: "  Collin Powell Elementary  ",
    externalSchoolType: "public",
    academicYear: "2026-2027",
    gradeLevel: "3",
    classroomHint: "",
    queryKind: "zip",
  });

  it("OMITS districtId/districtName — the keys must not exist, not be null", () => {
    expect("districtId" in payload).toBe(false);
    expect("districtName" in payload).toBe(false);
  });

  it("sends the trimmed external school with its type", () => {
    expect(payload.externalSchool).toEqual({ name: "Collin Powell Elementary", type: "public" });
  });

  it("labels the evidence as parent free entry, not the NCES database", () => {
    expect(payload.evidence).toEqual({
      candidates: 3,
      pickedRank: null,
      queryKind: "zip",
      dataSource: "parent_external_school",
    });
  });

  it("keeps the explicit parent confirmation and academic year", () => {
    expect(payload.confirmed).toBe(true);
    expect(payload.academicYear).toBe("2026-2027");
    expect(payload.gradeLevel).toBe("3");
  });

  it("omits the empty classroomHint and emits no undefined/null/untrimmed values", () => {
    expect("classroomHint" in payload).toBe(false);
    assertNoForbiddenValues(payload);
  });
});

describe("selected-district confirmation (control path)", () => {
  const payload = buildAffiliationPayload({
    schoolingMode: "in_school",
    schoolBound: true,
    pickedCandidate: CANDIDATE,
    pickedRank: 1,
    candidateCount: 3,
    externalSchoolName: "",
    externalSchoolType: "public",
    academicYear: "2026-2027",
    gradeLevel: "5",
    classroomHint: "  Room 12  ",
    queryKind: "zip",
  });

  it("carries the district as strings and the NCES data source", () => {
    expect(payload.districtId).toBe("4818300");
    expect(payload.districtName).toBe("Mansfield ISD");
    expect(payload.evidence?.dataSource).toBe("nces_database");
    expect(payload.evidence?.pickedRank).toBe(1);
  });

  it("omits externalSchool when no name was typed, trims the classroom hint", () => {
    expect("externalSchool" in payload).toBe(false);
    expect(payload.classroomHint).toBe("Room 12");
    assertNoForbiddenValues(payload);
  });

  it("keeps nces_database even when an external school is ALSO typed", () => {
    const both = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: CANDIDATE,
      pickedRank: 0,
      candidateCount: 1,
      externalSchoolName: "Some School",
      queryKind: "zip",
    });
    expect(both.districtId).toBe("4818300");
    expect(both.externalSchool?.name).toBe("Some School");
    expect(both.evidence?.dataSource).toBe("nces_database");
  });

  it("districtName always rides with a picked candidate — a new id can never keep a stale name", () => {
    const nameless = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: { districtId: "4818300", districtName: "  " },
      pickedRank: 0,
      candidateCount: 1,
      queryKind: "zip",
    });
    // Empty string on the wire — the server normalizes "" to null, clearing
    // any previously stored district name instead of pairing it with the
    // newly picked districtId.
    expect(nameless.districtId).toBe("4818300");
    expect(nameless.districtName).toBe("");
  });

  it("treats a candidate with a blank districtId as no candidate", () => {
    const blank = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: { districtId: "  ", districtName: "Ghost" },
      pickedRank: 0,
      candidateCount: 1,
      externalSchoolName: "Real School",
      queryKind: "zip",
    });
    expect("districtId" in blank).toBe(false);
    expect(blank.evidence?.dataSource).toBe("parent_external_school");
  });
});

describe("non-school-bound modes", () => {
  it("never sends school identity — but the academic year (any mode has one) rides", () => {
    for (const schoolingMode of ["homeschool", "not_in_school", "unknown"]) {
      const payload = buildAffiliationPayload({
        schoolingMode,
        schoolBound: false,
        pickedCandidate: CANDIDATE,
        externalSchoolName: "Should Be Ignored",
        academicYear: "2026-2027",
      });
      expect(payload).toEqual({ schoolingMode, confirmed: true, academicYear: "2026-2027" });
      expect("districtId" in payload).toBe(false);
      expect("externalSchool" in payload).toBe(false);
      expect("classroomHint" in payload).toBe(false);
    }
  });
});

describe("education-context fields (CTX 'Update learning context' editor)", () => {
  it("framework / rhythm / effectiveFrom / hybrid subject map ride on any mode", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "homeschool",
      schoolBound: false,
      curriculumFramework: "charlotte_mason",
      scheduleRhythm: "year_round",
      effectiveFrom: "2026-09-01",
      academicYear: "2026-2027",
    });
    expect(payload).toEqual({
      schoolingMode: "homeschool",
      confirmed: true,
      academicYear: "2026-2027",
      curriculumFramework: "charlotte_mason",
      scheduleRhythm: "year_round",
      effectiveFrom: "2026-09-01",
    });

    const hybrid = buildAffiliationPayload({
      schoolingMode: "hybrid",
      schoolBound: true,
      pickedCandidate: CANDIDATE,
      pickedRank: 0,
      candidateCount: 1,
      queryKind: "zip",
      subjectSourcePolicies: { math: "school", reading: "home" },
      scheduleRhythm: "semesters",
    });
    expect(hybrid.subjectSourcePolicies).toEqual({ math: "school", reading: "home" });
    expect(hybrid.scheduleRhythm).toBe("semesters");
  });

  it('"" is an EXPLICIT clear; undefined leaves stored values alone', () => {
    const cleared = buildAffiliationPayload({
      schoolingMode: "homeschool",
      schoolBound: false,
      curriculumFramework: "",
      scheduleRhythm: "",
    });
    // Present-and-empty rides through (the identity command maps "" → null).
    expect(cleared.curriculumFramework).toBe("");
    expect(cleared.scheduleRhythm).toBe("");

    const untouched = buildAffiliationPayload({
      schoolingMode: "homeschool",
      schoolBound: false,
    });
    expect("curriculumFramework" in untouched).toBe(false);
    expect("scheduleRhythm" in untouched).toBe(false);
    expect("effectiveFrom" in untouched).toBe(false);
    expect("subjectSourcePolicies" in untouched).toBe(false);
  });
});

describe("editing an existing affiliation (hub 'Change school or location')", () => {
  it("erasing the prefilled school name sends an EXPLICIT externalSchool: null clear", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: CANDIDATE,
      pickedRank: 0,
      candidateCount: 1,
      externalSchoolName: "   ",
      initialExternalSchoolName: "Old Prefilled School",
      academicYear: "2026-2027",
      queryKind: "zip",
    });
    // Omission would silently KEEP the old school (PATCH merge semantics) —
    // the erased prefill must ride as an explicit null.
    expect("externalSchool" in payload).toBe(true);
    expect(payload.externalSchool).toBeNull();
    expect(payload.districtId).toBe("4818300");
  });

  it("an unchanged prefilled name still rides as the trimmed object, never a clear", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: null,
      externalSchoolName: "Old Prefilled School",
      initialExternalSchoolName: "Old Prefilled School",
      queryKind: "zip",
    });
    expect(payload.externalSchool).toEqual({ name: "Old Prefilled School" });
  });

  it("replacing a bound district with a NEW external-only school clears the district explicitly", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: null,
      pickedRank: -1,
      candidateCount: 0,
      externalSchoolName: "Collin Powell Elementary",
      externalSchoolType: "public",
      initialDistrictId: "4816230",
      initialExternalSchoolName: null,
      academicYear: "2026-2027",
      queryKind: null,
    });
    // Omission would silently KEEP the wrong district (header, curriculum
    // resolver, and audit trail would all stay on it) — the replace intent
    // must ride as explicit nulls, which the server treats as clear.
    expect(payload.districtId).toBeNull();
    expect(payload.districtName).toBeNull();
    expect(payload.externalSchool).toEqual({ name: "Collin Powell Elementary", type: "public" });
    expect(payload.evidence?.dataSource).toBe("parent_external_school");
  });

  it("an UNCHANGED prefilled school name is a partial update — the district is kept", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: null,
      externalSchoolName: "Prefilled School",
      initialDistrictId: "4816230",
      initialExternalSchoolName: "Prefilled School",
      gradeLevel: "4",
      queryKind: null,
    });
    expect("districtId" in payload).toBe(false);
    expect("districtName" in payload).toBe(false);
    expect(payload.gradeLevel).toBe("4");
  });

  it("onboarding (no initial) keeps the omission contract for a blank name", () => {
    const payload = buildAffiliationPayload({
      schoolingMode: "in_school",
      schoolBound: true,
      pickedCandidate: CANDIDATE,
      externalSchoolName: "",
      queryKind: "zip",
    });
    expect("externalSchool" in payload).toBe(false);
  });
});

describe("hasSchoolBinding (confirm CTA gate)", () => {
  it("true for a picked candidate, a typed school, or both", () => {
    expect(hasSchoolBinding({ pickedCandidate: CANDIDATE })).toBe(true);
    expect(hasSchoolBinding({ externalSchoolName: "Collin Powell Elementary" })).toBe(true);
    expect(hasSchoolBinding({ pickedCandidate: CANDIDATE, externalSchoolName: "X" })).toBe(true);
  });

  it("false for nothing, whitespace-only names, and blank candidate ids", () => {
    expect(hasSchoolBinding({})).toBe(false);
    expect(hasSchoolBinding({ pickedCandidate: null, externalSchoolName: "   " })).toBe(false);
    expect(hasSchoolBinding({ pickedCandidate: { districtId: " ", districtName: "x" } })).toBe(false);
  });

  it("an existing district binding (hub modal initial) keeps partial updates confirmable", () => {
    // The server's invariant is evaluated on the MERGED state, so a
    // grade/year-only PATCH on an already-bound learner is legal — the CTA
    // gate must agree.
    expect(hasSchoolBinding({ initialDistrictId: "4818300" })).toBe(true);
    expect(hasSchoolBinding({ initialDistrictId: "  " })).toBe(false);
    expect(hasSchoolBinding({ initialDistrictId: null })).toBe(false);
  });
});

describe("typed confirmation failures", () => {
  it("maps each service code to its recovery kind", () => {
    expect(confirmFailureKindFor("SVC_400")).toBe("validation");
    expect(confirmFailureKindFor("SVC_422")).toBe("validation");
    expect(confirmFailureKindFor("SVC_401")).toBe("sessionExpired");
    expect(confirmFailureKindFor("SVC_403")).toBe("notLinked");
    expect(confirmFailureKindFor("SVC_404")).toBe("notFound");
    expect(confirmFailureKindFor("SVC_409")).toBe("stateChanged");
    expect(confirmFailureKindFor("STATE_CHANGED")).toBe("stateChanged");
    expect(confirmFailureKindFor("SVC_502")).toBe("unavailable");
    expect(confirmFailureKindFor("SVC_503")).toBe("unavailable");
    expect(confirmFailureKindFor("SERVICE_UNREACHABLE")).toBe("unavailable");
    expect(confirmFailureKindFor("IDENTITY_SERVICE_UNAVAILABLE")).toBe("unavailable");
    expect(confirmFailureKindFor("SOMETHING_ELSE")).toBe("generic");
    expect(confirmFailureKindFor(undefined)).toBe("generic");
  });

  it("retains the sanitized support ref and never invents one", () => {
    expect(confirmFailureFrom({ code: "SVC_400", ref: "AIVO-SVC-400" })).toEqual({
      kind: "validation",
      ref: "AIVO-SVC-400",
    });
    expect(confirmFailureFrom(null)).toEqual({ kind: "generic", ref: null });
  });
});
