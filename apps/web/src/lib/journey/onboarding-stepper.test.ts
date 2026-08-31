import { describe, expect, it } from "vitest";
import type { AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import { ONBOARDING_STAGE_IDS } from "@/lib/api/onboarding-projection";
import { BRAIN_STEPS, brainStepStates } from "./onboarding-stepper";

function projection(
  statuses: Partial<Record<(typeof ONBOARDING_STAGE_IDS)[number], "complete" | "active" | "blocked" | "pending" | "optional">> = {},
): AdaptiveOnboardingProjectionV1 {
  return {
    stages: ONBOARDING_STAGE_IDS.map((id) => ({ id, status: statuses[id] ?? "pending", blockers: [] })),
  } as unknown as AdaptiveOnboardingProjectionV1;
}

describe("brain stepper — a ✓ is a server claim, never a page's", () => {
  it("marks assessment and baseline done only when the projection says complete", () => {
    const states = brainStepStates("review", projection({ parent_assessment: "complete", baseline: "complete" }));
    expect(states.assessment).toBe("done");
    expect(states.baseline).toBe("done");
    expect(states.review).toBe("active");
  });

  it("refuses the ✓ when the stage is merely active, blocked or pending", () => {
    for (const status of ["active", "blocked", "pending", "optional"] as const) {
      const states = brainStepStates("review", projection({ parent_assessment: status, baseline: status }));
      expect(states.assessment, status).toBe("visited");
      expect(states.baseline, status).toBe("visited");
    }
  });

  it("claims nothing complete when the projection did not answer", () => {
    const states = brainStepStates("build", null);
    for (const step of BRAIN_STEPS) {
      if (step === "build") continue;
      expect(states[step], step).not.toBe("done");
    }
    expect(states.build).toBe("active");
    expect(states.assessment).toBe("visited");
    expect(states.ready).toBe("todo");
  });

  it("never claims complete for the four steps the projection does not model", () => {
    // Even with EVERY stage complete, review/consent/build/ready cannot be ✓ —
    // there is no server field behind them.
    const all = projection(
      Object.fromEntries(ONBOARDING_STAGE_IDS.map((id) => [id, "complete" as const])) as never,
    );
    const states = brainStepStates("ready", all);
    for (const step of ["review", "consent", "build"] as const) {
      expect(states[step], step).toBe("visited");
    }
    expect(states.assessment).toBe("done");
    expect(states.baseline).toBe("done");
  });

  it("keeps future steps as todo, not as visited", () => {
    const states = brainStepStates("review", projection({ parent_assessment: "complete" }));
    expect(states.consent).toBe("todo");
    expect(states.build).toBe("todo");
    expect(states.ready).toBe("todo");
  });
});
