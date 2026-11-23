// @vitest-environment jsdom
/**
 * Tutor IEP-amendment & outage refusal regression tests:
 *  - prepareResolverErrorAction maps profile_temporarily_unavailable -> "retry"
 *    and IEP-goal-removed/inactive/no_iep_version_in_force -> "back"
 *  - classifyAgentRefusal classifies all 5 refusal codes cleanly
 */
import { describe, expect, it } from "vitest";
import {
  classifyAgentRefusal,
  prepareResolverErrorAction,
  type PrepareResolverErrorCode,
} from "../useLessonSession";

describe("useLessonSession — IEP-amendment & outage refusals", () => {
  it("maps profile_temporarily_unavailable to retry and IEP-amendment refusals to back", () => {
    expect(prepareResolverErrorAction("profile_temporarily_unavailable")).toBe("retry");
    const backCodes: PrepareResolverErrorCode[] = [
      "iep_goal_not_found_or_inactive",
      "iep_goal_removed_by_amendment",
      "no_iep_version_in_force",
    ];
    for (const code of backCodes) {
      expect(prepareResolverErrorAction(code)).toBe("back");
    }
  });

  it("classifies 404/409/503 agent refusals from openAgentSession and sendAgentObservation", () => {
    expect(
      classifyAgentRefusal(
        { code: "SVC_503", details: { error: "profile_temporarily_unavailable" } },
        "open",
      ),
    ).toEqual({
      code: "profile_temporarily_unavailable",
      retryable: true,
      source: "open",
    });

    expect(
      classifyAgentRefusal(
        { code: "SVC_409", details: { code: "iep_goal_not_found_or_inactive", reason: "iep_goal_removed_by_amendment" } },
        "observation",
      ),
    ).toEqual({
      code: "iep_goal_removed_by_amendment",
      retryable: false,
      source: "observation",
    });

    expect(
      classifyAgentRefusal(
        { code: "SVC_409", details: { code: "profile_authority_withdrawn" } },
        "observation",
      ),
    ).toEqual({
      code: "profile_authority_withdrawn",
      retryable: false,
      source: "observation",
    });

    expect(
      classifyAgentRefusal(
        { code: "SVC_404", details: { code: "no_iep_version_in_force" } },
        "open",
      ),
    ).toEqual({
      code: "no_iep_version_in_force",
      retryable: false,
      source: "open",
    });

    expect(classifyAgentRefusal({ code: "SVC_500" }, "open")).toBeNull();
  });
});
