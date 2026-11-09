/**
 * Contract: every grade the activation v2 basics screen can send is one the
 * add-learner route accepts AS AN EXACT GRADE. The old range codes (g3_5…)
 * resolved to "invalid" server-side, so activation could never create a
 * learner — and the mocked API test never noticed.
 */
import { resolveEnrolledGrade } from "@/lib/onboarding/exact-grade";
import { ACTIVATION_GRADES } from "@mobile/features/activation-v2/screens/QuickStartScreens";

describe("activation v2 grade contract", () => {
  it.each(ACTIVATION_GRADES.map((g) => [g]))("sends %s, which the server resolves exactly", (grade) => {
    expect(resolveEnrolledGrade(grade).kind).toBe("exact");
  });

  it("offers every grade from Pre-K to 12", () => {
    expect(ACTIVATION_GRADES).toEqual(["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  });

  it.each([["g3_5"], ["preK_k"], ["unsure"]])("the retired range code %s is not an accepted grade", (code) => {
    expect(resolveEnrolledGrade(code).kind).toBe("invalid");
  });
});
