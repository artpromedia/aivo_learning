import { test, expect } from "@playwright/test";
import { authHeaders } from "../utils/session";

/**
 * Onboarding with a date of birth — through the REAL BFF on its local store
 * (`api` project: the dev server on PGlite, identity-svc not configured).
 * Contract: docs/onboarding/dob-grade-wire-contract.md.
 *
 * A parent gives only a name, a date of birth and a ZIP. The server chooses
 * the grade from the state's cited kindergarten cutoff (`suggested_auto`),
 * stores the calendar date unchanged, applies the under-13 consent rule from
 * the real age, and derives the presentation age band from it. An impossible
 * date is a typed, non-retryable 400 (it used to surface as a retryable 503).
 *
 * The date of birth is computed from today, so the expected grade is a fixed
 * fact on any day the suite runs: born on 15 January six years before the
 * current school year's start year, the child is 6 on California's
 * 1 September cutoff (Grade 1), far from the cutoff (no confirmation asked),
 * and 6 or 7 today (under 13, the K–2 age band).
 *
 * The parent is a DEDICATED minted id (never a seeded account), so the
 * learners it creates touch no other spec's roster.
 */
const PARENT_ID = "e2e-dob-grade-parent";
const headers = (): Record<string, string> => authHeaders("parent", PARENT_ID);
const operation = (label: string) => `e2e-dob-grade-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/** School year Y starts on 1 August (the package default). */
function schoolYearStart(today = new Date()): number {
  return today.getUTCMonth() + 1 >= 8 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
}

interface CreatedLearner {
  id: string;
  firstName: string;
  gradeLevel: string;
  gradeBand: string;
  gradeSource: string;
  gradeSchoolYear: string;
  gradeRuleVersion: string;
  needsGradeConfirmation: boolean;
  needsDateOfBirth: boolean;
  ageYears: number;
  ageBand: string;
  age: number;
  requiresParentConsent: boolean;
}

test.describe("onboarding: a name, a date of birth and a ZIP", () => {
  test("creates the learner with an automatic grade, the under-13 consent rule and the age band", async ({ request }) => {
    const y = schoolYearStart();
    const dateOfBirth = `${y - 6}-01-15`;
    const schoolYear = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;

    const res = await request.post("/api/parent/learners", {
      headers: { ...headers(), "idempotency-key": operation("create") },
      data: { firstName: "Mila", dateOfBirth, zipCode: "90210", country: "US" },
    });
    const body = (await res.json()) as { status: string; data?: CreatedLearner; error?: unknown };
    expect(res.status(), JSON.stringify(body)).toBe(200);
    expect(body.status).toBe("success");
    const created = body.data!;
    expect(created).toMatchObject({
      firstName: "Mila",
      gradeLevel: "Grade 1",
      gradeBand: "K-2",
      gradeSource: "suggested_auto",
      gradeSchoolYear: schoolYear,
      needsGradeConfirmation: false,
      needsDateOfBirth: false,
      ageBand: "prek2",
      requiresParentConsent: true,
    });
    expect([6, 7]).toContain(created.ageYears);
    expect(created.age).toBe(created.ageYears);
    expect(created.gradeRuleVersion).toMatch(/^grade-placement\/1\+/);
    // The date of birth is never echoed back.
    expect(JSON.stringify(body)).not.toContain(dateOfBirth);

    // The stored record reads back the same (the guardian-scoped local read).
    const read = await request.get(`/api/parent/learners/${encodeURIComponent(created.id)}`, { headers: headers() });
    expect(read.status()).toBe(200);
    const stored = ((await read.json()) as { data: CreatedLearner }).data;
    expect(stored).toMatchObject({
      id: created.id,
      gradeLevel: "Grade 1",
      gradeSource: "suggested_auto",
      ageBand: "prek2",
      ageYears: created.ageYears,
      requiresParentConsent: true,
      needsDateOfBirth: false,
    });

    // And the prefill context knows the place and the grade, never the date.
    const ctx = await request.get("/api/parent/onboarding-context", { headers: headers() });
    expect(ctx.status()).toBe(200);
    const ctxText = await ctx.text();
    expect(ctxText).not.toContain(dateOfBirth);
    const context = (JSON.parse(ctxText) as { data: { zip: string; jurisdiction: string; learners: Array<{ id: string; grade: string; gradeSource: string; needsDateOfBirth: boolean }> } }).data;
    expect(context).toMatchObject({ zip: "90210", jurisdiction: "US-CA" });
    expect(context.learners.find((l) => l.id === created.id)).toMatchObject({ grade: "1", gradeSource: "suggested_auto", needsDateOfBirth: false });
  });

  test("an impossible date of birth is a typed 400, never a retryable 503", async ({ request }) => {
    const res = await request.post("/api/parent/learners", {
      headers: { ...headers(), "idempotency-key": operation("invalid") },
      data: { firstName: "Mila", dateOfBirth: "2019-02-30", zipCode: "90210", country: "US" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { status: string; error: { code: string; detail?: string; retryable?: boolean } };
    expect(body.status).toBe("error");
    expect(body.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail: "not_a_date", retryable: false });
  });

  test("no grade and no date of birth is refused (there is no default grade)", async ({ request }) => {
    const res = await request.post("/api/parent/learners", {
      headers: { ...headers(), "idempotency-key": operation("missing") },
      data: { firstName: "Mila", zipCode: "90210", country: "US" },
    });
    expect(res.status()).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("GRADE_OR_DOB_REQUIRED");
  });

  test("the grade suggestion answers the same rule before anything is saved", async ({ request }) => {
    const y = schoolYearStart();
    const res = await request.post("/api/parent/learners/grade-suggestion", {
      headers: headers(),
      data: { dateOfBirth: `${y - 6}-01-15`, zipCode: "90210" },
    });
    expect(res.status()).toBe(200);
    const data = ((await res.json()) as { data: { suggestedGrade: string; confidence: string; ageBand: string; cutoff: { jurisdiction: string } } }).data;
    expect(data).toMatchObject({ suggestedGrade: "1", confidence: "cutoff_rule", ageBand: "prek2", cutoff: { jurisdiction: "US-CA" } });
  });

  test("the learner routes stay closed to an anonymous caller", async ({ request }) => {
    const res = await request.post("/api/parent/learners/grade-suggestion", { data: { dateOfBirth: "2020-01-15" } });
    expect(res.status()).toBe(401);
  });
});
