import { describe, it, expect } from "vitest";
import {
  ACTIVATION_V2_RANGE_CODES,
  EXACT_GRADES,
  LEGACY_BAND_CODES,
  ageBandForAge,
  ageYearsOn,
  classifyGradeInput,
  isUnder13,
  nextSchoolYearGrade,
  parseCalendarDate,
  parseDateOfBirth,
  resolveGradeForCreate,
  schoolYearFor,
  suggestGrade,
  toStoredGradeLevel,
} from "../index.js";

// The school year 2026-27 under the default rule (age 5 on 1 September).
const TODAY = "2026-11-05";
const opts = { today: TODAY };
const d = (s: string) => {
  const p = parseCalendarDate(s);
  if (!p.ok) throw new Error(s);
  return p.date;
};

describe("date of birth validation", () => {
  it("accepts a real past date in the age range and normalizes it", () => {
    expect(parseDateOfBirth("2018-06-15", opts)).toEqual({ ok: true, dateOfBirth: "2018-06-15", ageYears: 8 });
  });

  it("names the problem: format, not a date, future, too young, too old", () => {
    expect(parseDateOfBirth("06/15/2018", opts)).toEqual({ ok: false, detail: "format" });
    expect(parseDateOfBirth(20180615, opts)).toEqual({ ok: false, detail: "format" });
    expect(parseDateOfBirth("2018-02-30", opts)).toEqual({ ok: false, detail: "not_a_date" });
    expect(parseDateOfBirth("2019-02-29", opts)).toEqual({ ok: false, detail: "not_a_date" });
    expect(parseDateOfBirth("2026-11-06", opts)).toEqual({ ok: false, detail: "in_future" });
    expect(parseDateOfBirth("2025-01-01", opts)).toEqual({ ok: false, detail: "too_young" });
    expect(parseDateOfBirth("2003-01-01", opts)).toEqual({ ok: false, detail: "too_old" });
  });

  it("accepts the age bounds inclusively (2 and 22)", () => {
    expect(parseDateOfBirth("2024-11-05", opts).ok).toBe(true);
    expect(parseDateOfBirth("2004-11-06", opts).ok).toBe(true);
  });
});

describe("age and leap days", () => {
  it("counts completed years", () => {
    expect(ageYearsOn(d("2018-06-15"), d("2026-06-14"))).toBe(7);
    expect(ageYearsOn(d("2018-06-15"), d("2026-06-15"))).toBe(8);
  });

  it("a 29 February child turns older on 1 March in common years", () => {
    expect(ageYearsOn(d("2020-02-29"), d("2025-02-28"))).toBe(4);
    expect(ageYearsOn(d("2020-02-29"), d("2025-03-01"))).toBe(5);
    expect(ageYearsOn(d("2020-02-29"), d("2028-02-29"))).toBe(8);
  });
});

describe("school year", () => {
  it("starts on 1 August by default", () => {
    expect(schoolYearFor("2026-07-31")).toEqual({ startYear: 2025, label: "2025-26" });
    expect(schoolYearFor("2026-08-01")).toEqual({ startYear: 2026, label: "2026-27" });
  });
});

describe("grade suggestion (default rule: age 5 on 1 September)", () => {
  const grade = (dob: string) => {
    const r = suggestGrade({ dateOfBirth: dob }, opts);
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.suggestion;
  };

  it("a child who is 5 on the cutoff is in kindergarten; born the day after, PreK", () => {
    expect(grade("2021-09-01").suggestedGrade).toBe("K");
    expect(grade("2021-09-02").suggestedGrade).toBe("PreK");
    expect(grade("2020-09-02").suggestedGrade).toBe("K");
  });

  it("follows the cutoff through the grades", () => {
    expect(grade("2018-06-15").suggestedGrade).toBe("3");
    expect(grade("2014-01-10").suggestedGrade).toBe("7");
    expect(grade("2011-03-03").suggestedGrade).toBe("10");
  });

  it("uses the default rule and says so", () => {
    const s = grade("2018-06-15");
    expect(s.confidence).toBe("default_rule");
    expect(s.cutoff).toMatchObject({ jurisdiction: "default", date: "2026-09-01", kindergartenEntryAge: 5, source: null });
    expect(s.schoolYear).toBe("2026-27");
    expect(s.ruleVersion).toMatch(/^grade-placement\/1\+/);
  });

  it("offers the other likely grade within 30 days of the cutoff", () => {
    const madeIt = grade("2018-08-20"); // 12 days before 1 September
    expect(madeIt.suggestedGrade).toBe("3");
    expect(madeIt.alternatives).toEqual(["2"]);
    const missedIt = grade("2018-09-20"); // 19 days after
    expect(missedIt.suggestedGrade).toBe("2");
    expect(missedIt.alternatives).toEqual(["3"]);
    expect(grade("2018-03-01").alternatives).toEqual([]);
  });

  it("a leap-day birth is placed deterministically", () => {
    expect(grade("2020-02-29").suggestedGrade).toBe("1");
  });

  it("offers PreK to a child too young for it, with a reason", () => {
    const s = grade("2023-06-01"); // 3 on the cutoff is PreK; 2 is too young
    expect(s.suggestedGrade).toBe("PreK");
    const younger = grade("2024-06-01");
    expect(younger.suggestedGrade).toBe("PreK");
    expect(younger.reason).toBe("too_young");
  });

  it("offers grade 12 or the transition track past grade 12", () => {
    const s = grade("2006-01-01");
    expect(s.suggestedGrade).toBe("12");
    expect(s.reason).toBe("past_grade_12");
    expect(s.alternatives).toEqual(["transition"]);
  });

  it("derives the age band from age, not grade", () => {
    expect(grade("2018-06-15").ageBand).toBe("g35");
    expect(ageBandForAge(5)).toBe("prek2");
    expect(ageBandForAge(12)).toBe("g68");
    expect(ageBandForAge(16)).toBe("g912");
  });

  it("refuses an invalid date or location with a typed code", () => {
    expect(suggestGrade({ dateOfBirth: "2018-13-01" }, opts)).toEqual({ ok: false, code: "INVALID_DATE_OF_BIRTH", detail: "not_a_date" });
    expect(suggestGrade({ dateOfBirth: "2018-06-15", location: { zip: "1234" } }, opts)).toEqual({
      ok: false,
      code: "INVALID_LOCATION",
      detail: "zip_format",
    });
  });
});

describe("grade contract: every value a client can send", () => {
  it("accepts exact grades and their stored spelling", () => {
    for (const g of EXACT_GRADES) {
      expect(classifyGradeInput(g)).toEqual({ kind: "exact", grade: g });
      expect(classifyGradeInput(toStoredGradeLevel(g))).toEqual({ kind: "exact", grade: g });
    }
  });

  it("accepts legacy band codes as legacy and refuses activation v2 codes with a typed error", () => {
    for (const b of LEGACY_BAND_CODES) expect(classifyGradeInput(b).kind).toBe("legacy_band");
    for (const c of ACTIVATION_V2_RANGE_CODES) {
      const r = resolveGradeForCreate({ grade: c }, opts);
      expect(r).toEqual({ ok: false, error: { code: "GRADE_RANGE_NOT_ACCEPTED", detail: c } });
    }
  });

  it("refuses anything else as INVALID_GRADE", () => {
    for (const bad of ["13", "Grade 13", "kindergarten", "grade 3", "3rd", 3, {}, "g3"]) {
      expect(resolveGradeForCreate({ grade: bad, dateOfBirth: "2018-06-15" }, opts)).toEqual({ ok: false, error: { code: "INVALID_GRADE" } });
    }
  });
});

describe("grade stored at creation", () => {
  it("selects the grade automatically from the date of birth", () => {
    const r = resolveGradeForCreate({ dateOfBirth: "2018-06-15" }, opts);
    expect(r.ok && r.value).toMatchObject({ gradeLevel: "Grade 3", gradeSource: "suggested_auto", needsDateOfBirth: false, schoolYear: "2026-27" });
  });

  it("asks the parent once when the rule is only the default or the birthday is near the cutoff", () => {
    const r = resolveGradeForCreate({ dateOfBirth: "2018-06-15" }, opts);
    expect(r.ok && r.value.needsGradeConfirmation).toBe(true); // default rule
  });

  it("labels a parent's grade against the suggestion; a big gap is accepted as an override", () => {
    const same = resolveGradeForCreate({ dateOfBirth: "2018-06-15", grade: "3" }, opts);
    expect(same.ok && same.value.gradeSource).toBe("suggested_confirmed");
    const near = resolveGradeForCreate({ dateOfBirth: "2018-06-15", grade: "2" }, opts);
    expect(near.ok && near.value.gradeSource).toBe("parent_selected");
    const far = resolveGradeForCreate({ dateOfBirth: "2018-06-15", grade: "6" }, opts);
    expect(far.ok && far.value).toMatchObject({ gradeSource: "parent_override", gradeLevel: "Grade 6" });
  });

  it("a grade without a date of birth is the parent's choice and asks for the date", () => {
    const r = resolveGradeForCreate({ grade: "K" }, opts);
    expect(r.ok && r.value).toMatchObject({ gradeLevel: "K", gradeSource: "parent_selected", needsDateOfBirth: true });
  });

  it("a legacy band keeps its lowest grade, never a middle grade, and asks once", () => {
    const k2 = resolveGradeForCreate({ grade: "k2" }, opts);
    expect(k2.ok && k2.value).toMatchObject({ gradeLevel: "K", gradeSource: "legacy_band", needsGradeConfirmation: true, needsDateOfBirth: true });
    const g68 = resolveGradeForCreate({ grade: "g68" }, opts);
    expect(g68.ok && g68.value.gradeLevel).toBe("Grade 6");
  });

  it("a legacy band with a date of birth uses the date", () => {
    const r = resolveGradeForCreate({ grade: "g68", dateOfBirth: "2018-06-15" }, opts);
    expect(r.ok && r.value).toMatchObject({ gradeLevel: "Grade 3", gradeSource: "suggested_auto" });
  });

  it("neither a grade nor a date of birth is refused, never defaulted", () => {
    expect(resolveGradeForCreate({}, opts)).toEqual({ ok: false, error: { code: "GRADE_OR_DOB_REQUIRED" } });
    expect(resolveGradeForCreate({ grade: "" }, opts)).toEqual({ ok: false, error: { code: "GRADE_OR_DOB_REQUIRED" } });
  });

  it("an invalid date of birth is a typed 400 problem, not a crash", () => {
    expect(resolveGradeForCreate({ dateOfBirth: "not-a-date", grade: "3" }, opts)).toEqual({
      ok: false,
      error: { code: "INVALID_DATE_OF_BIRTH", detail: "format" },
    });
  });
});

describe("consent age uses the real date of birth", () => {
  it("is under 13 by date, and treats an unreadable date as under 13", () => {
    expect(isUnder13("2014-01-10", TODAY)).toBe(true); // 12 until 10 January 2027
    expect(isUnder13("2014-01-10", "2027-01-10")).toBe(false);
    expect(isUnder13("2013-11-05", TODAY)).toBe(false); // 13 today
    expect(isUnder13("2013-11-06", TODAY)).toBe(true); // 13 tomorrow
    expect(isUnder13("garbage", TODAY)).toBe(true);
  });
});

describe("new school year", () => {
  it("moves a child up one grade and keeps their offset from the age-expected grade", () => {
    // Expected grade 3 in 2026-27; the parent placed the child in grade 2 (offset -1).
    const r = nextSchoolYearGrade({ current: "2", dateOfBirth: "2018-06-15", newSchoolYearStartsOn: "2027-08-01" });
    expect(r).toEqual({ grade: "3", offset: -1, atTop: false });
  });

  it("moves up one grade without a date of birth", () => {
    expect(nextSchoolYearGrade({ current: "K", newSchoolYearStartsOn: "2027-08-01" })).toEqual({ grade: "1", offset: null, atTop: false });
    expect(nextSchoolYearGrade({ current: "PreK", newSchoolYearStartsOn: "2027-08-01" }).grade).toBe("K");
  });

  it("stops at grade 12 and reports it", () => {
    expect(nextSchoolYearGrade({ current: "12", newSchoolYearStartsOn: "2027-08-01" })).toEqual({ grade: "12", offset: null, atTop: true });
  });
});
