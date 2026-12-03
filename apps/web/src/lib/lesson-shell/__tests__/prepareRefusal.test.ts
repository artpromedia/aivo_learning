/**
 * A lesson the server would not serve: what the learner surface may offer.
 *
 * Regression for the dead-end "Try again": a stored rejection of the same
 * lesson answers the same way every time, so the surface must not invite a
 * retry when the server says it cannot help.
 */
import { describe, expect, it } from "vitest";
import { describePrepareRefusal, readPrepareRefusal } from "../prepareRefusal";
import { prepareResolverErrorAction } from "../useLessonSession";

const READY = [
  { tutorSlug: "sage", subject: "Reading", nextLessonTitle: "Main idea" },
  { tutorSlug: "chrono", subject: "History", nextLessonTitle: null },
];

describe("readPrepareRefusal", () => {
  it("reads a non-retryable gate refusal with the subjects that are ready", () => {
    expect(
      readPrepareRefusal(
        {
          error: "lesson_gate_failed",
          code: "lesson_gate_failed",
          retryable: false,
          failedGates: ["redteam-review"],
          verdictOutcome: "rejected",
          readyTutors: READY,
        },
        "nova",
      ),
    ).toEqual({ retryable: false, readyTutors: READY });
  });

  it("keeps the retry for a refusal the server calls retryable, and for a server that predates the field", () => {
    expect(readPrepareRefusal({ code: "lesson_gate_failed", retryable: true })).toEqual({ retryable: true, readyTutors: [] });
    expect(readPrepareRefusal({ code: "lesson_gate_failed" })).toEqual({ retryable: true, readyTutors: [] });
    // Only an explicit boolean false withdraws the retry.
    expect(readPrepareRefusal({ code: "lesson_gate_failed", retryable: "false" })?.retryable).toBe(true);
    expect(readPrepareRefusal({ code: "lesson_gate_failed", retryable: 0 })?.retryable).toBe(true);
  });

  it("reads the generation-unavailable refusal and the nested error envelope", () => {
    expect(
      readPrepareRefusal({ error: "lesson_generation_unavailable", code: "lesson_generation_unavailable", retryable: true, readyTutors: READY }),
    ).toEqual({ retryable: true, readyTutors: READY });
    expect(
      readPrepareRefusal({ error: { code: "lesson_gate_failed", retryable: false, readyTutors: [READY[0]] } }),
    ).toEqual({ retryable: false, readyTutors: [READY[0]] });
  });

  it("is null for anything that is not a lesson refusal", () => {
    expect(readPrepareRefusal(undefined)).toBeNull();
    expect(readPrepareRefusal("lesson_gate_failed")).toBeNull();
    expect(readPrepareRefusal({ code: "content_quarantined", retryable: false })).toBeNull();
    expect(readPrepareRefusal({ status: "error", error: { code: "SERVICE_UNREACHABLE" } })).toBeNull();
  });

  it("offers at most three subjects, never the refused one, never a duplicate, never a malformed entry", () => {
    const refusal = readPrepareRefusal(
      {
        code: "lesson_gate_failed",
        retryable: false,
        readyTutors: [
          { tutorSlug: "nova", subject: "Math", nextLessonTitle: null }, // the refused tutor
          { tutorSlug: "sage", subject: "Reading", nextLessonTitle: "  Main idea  " },
          { tutorSlug: "sage", subject: "Reading again", nextLessonTitle: null }, // duplicate slug
          { tutorSlug: "../admin", subject: "Path", nextLessonTitle: null }, // not a slug
          { tutorSlug: "Atlas", subject: "Upper case", nextLessonTitle: null }, // not a slug
          { tutorSlug: "chrono", subject: "   ", nextLessonTitle: null }, // no subject
          { tutorSlug: "pixel", subject: "x".repeat(121), nextLessonTitle: null }, // not a label
          null,
          "atlas",
          { tutorSlug: "atlas", subject: "Geography", nextLessonTitle: 7 }, // title not text: dropped, offer kept
          { tutorSlug: "lyra", subject: "Music", nextLessonTitle: null },
          { tutorSlug: "quill", subject: "Writing", nextLessonTitle: null }, // fourth valid offer
        ],
      },
      "nova",
    );
    expect(refusal?.readyTutors).toEqual([
      { tutorSlug: "sage", subject: "Reading", nextLessonTitle: "Main idea" },
      { tutorSlug: "atlas", subject: "Geography", nextLessonTitle: null },
      { tutorSlug: "lyra", subject: "Music", nextLessonTitle: null },
    ]);
  });

  it("treats a readyTutors that is not a list as no offers", () => {
    expect(readPrepareRefusal({ code: "lesson_gate_failed", readyTutors: { tutorSlug: "sage" } })?.readyTutors).toEqual([]);
  });
});

describe("prepareResolverErrorAction with a refusal", () => {
  it("offers back, not retry, when the server says the same request will be refused again", () => {
    expect(prepareResolverErrorAction("lesson_generation_unavailable", { retryable: false, readyTutors: [] })).toBe("back");
  });

  it("keeps the retry when the refusal is retryable or the server said nothing about it", () => {
    expect(prepareResolverErrorAction("lesson_generation_unavailable", { retryable: true, readyTutors: [] })).toBe("retry");
    expect(prepareResolverErrorAction("lesson_generation_unavailable", null)).toBe("retry");
    expect(prepareResolverErrorAction("lesson_generation_unavailable")).toBe("retry");
  });

  it("does not let a refusal change the action of any other code", () => {
    const stuck = { retryable: false, readyTutors: [] };
    expect(prepareResolverErrorAction("profile_temporarily_unavailable", stuck)).toBe("retry");
    expect(prepareResolverErrorAction("content_quarantined", stuck)).toBe("back");
    expect(prepareResolverErrorAction("prepare", stuck)).toBeNull();
  });
});

describe("describePrepareRefusal", () => {
  it("names the refused lesson and gates in one line of codes (Mobile E2E 1517)", () => {
    expect(
      describePrepareRefusal({
        error: "lesson_gate_failed",
        code: "lesson_gate_failed",
        retryable: false,
        failedGates: ["scaffold-rungs"],
        requestId: "req-1",
        verdictOutcome: "passed",
        verdictSource: "fresh_review",
        reviewFailureReasons: [],
        lessonDigestPrefix: "c59e1b2b3066",
        contentSource: "authored",
        templateId: "nova.equivalent-fractions.v1",
        fallbacksTried: [],
        readyTutors: READY,
      }),
    ).toBe(
      "code=lesson_gate_failed retryable=false template=nova.equivalent-fractions.v1 source=authored gates=scaffold-rungs " +
        "verdict=passed verdictSource=fresh_review digest=c59e1b2b3066 request=req-1",
    );
  });

  it("reads the nested envelope and leaves out anything that is not a safe code", () => {
    expect(
      describePrepareRefusal({
        error: {
          code: "lesson_gate_failed",
          failedGates: ["redteam-review", "<img src=x>", "accommodations"],
          reviewFailureReasons: ["grade_fit", "Ada Lovelace said no"],
          templateId: "a lesson about Ada",
          requestId: "req-2",
        },
      }),
    ).toBe("code=lesson_gate_failed gates=redteam-review,accommodations reasons=grade_fit request=req-2");
  });

  it("returns null for a body that is not a lesson refusal", () => {
    expect(describePrepareRefusal({ code: "assignment_changed" })).toBeNull();
    expect(describePrepareRefusal(null)).toBeNull();
  });
});

