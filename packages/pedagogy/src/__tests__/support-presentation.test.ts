/**
 * CC5: presentation and academic target come from the support profile
 * through `presentationFor` and `academicTargetFor`; the legacy level is read
 * for old rows only and never caps choices, reading load or recall checks.
 */
import { describe, expect, it } from "vitest";
import {
  mayaSupportProfileFixture,
  tomiSupportProfileFixture,
  typicalSupportProfileFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { LearnerSupportProfile } from "@aivo/aivo-intelligence-contracts";
import { resolveAccessLevel, supportPresentationFor } from "../index.js";

const plan = (input: Partial<Parameters<typeof resolveAccessLevel>[0]>) =>
  resolveAccessLevel({ subjectKey: "math", targetGrade: "4", deliveryLevel: "4", ...input });

describe("supportPresentationFor", () => {
  it("an eye-gaze or switch change alone moves no choice load, academic target or recall check", () => {
    const before = typicalSupportProfileFixture;
    for (const primary of ["eye_gaze", "switch_1", "switch_2", "partner_assisted"] as const) {
      const after: LearnerSupportProfile = {
        ...before,
        access: { ...before.access, inputs: [primary], primary },
      };
      const a = supportPresentationFor({ supportProfile: before, subject: "math" });
      const b = supportPresentationFor({ supportProfile: after, subject: "math" });
      expect(b.presentation.choiceLoad, primary).toBe(a.presentation.choiceLoad);
      expect(b.presentation.readingLoad, primary).toBe(a.presentation.readingLoad);
      expect(b.academicTarget, primary).toBe(a.academicTarget);
      expect(b.recallGradable, primary).toBe(true);
      expect(b.shortText, primary).toBe(false);
      const pa = plan({ supportProfile: before }).plan;
      const pb = plan({ supportProfile: after }).plan;
      expect(pb.choiceCount, primary).toBe(pa.choiceCount);
      // Extended pacing is time; it is never smaller steps or picture-first.
      expect(pb.stepSize, primary).toBe(pa.stepSize);
      expect(pb.visualSupport, primary).toBe(pa.visualSupport);
    }
  });

  it("an expressive communication mode alone infers no picture-first or smaller steps", () => {
    const before = typicalSupportProfileFixture;
    for (const primary of ["aac_symbols", "aac_text", "sign", "gesture"] as const) {
      const after: LearnerSupportProfile = {
        ...before,
        communication: { ...before.communication, primary, expressive: [primary] },
      };
      const b = supportPresentationFor({ supportProfile: after, subject: "math" });
      expect(b.visualsFirst, primary).toBe(false);
      expect(b.chunked, primary).toBe(false);
      const pa = plan({ supportProfile: before }).plan;
      const pb = plan({ supportProfile: after }).plan;
      expect(pb.stepSize, primary).toBe(pa.stepSize);
      expect(pb.visualSupport, primary).toBe(pa.visualSupport);
      expect(pb.choiceCount, primary).toBe(pa.choiceCount);
    }
  });

  it("a non-speaking AAC user placed in a subject keeps gradable recall checks and the full choice load", () => {
    const maya = supportPresentationFor({ supportProfile: mayaSupportProfileFixture, subject: "math" });
    expect(maya.academicTarget).toBe("grade_level");
    expect(maya.recallGradable).toBe(true);
    expect(maya.shortText).toBe(false);
    expect(maya.presentation.speechRequired).toBe(false);
    expect(maya.presentation.choiceLoad).toBe(6);
    expect(plan({ supportProfile: mayaSupportProfileFixture }).plan.choiceCount).toBe(4);
  });

  it("an assessed early stage with no placement sets the early choice load, short text and no text recall", () => {
    const tomi = supportPresentationFor({ supportProfile: tomiSupportProfileFixture, subject: "math" });
    expect(tomi.academicTarget).toBe("early_learning");
    expect(tomi.presentation.choiceLoad).toBe(2);
    expect(tomi.recallGradable).toBe(false);
    expect(tomi.shortText).toBe(true);
    const { plan: p, explanations } = plan({ supportProfile: tomiSupportProfileFixture });
    expect(p.choiceCount).toBe(2);
    expect(explanations.some((e) => e.decision === "choices limited to 2")).toBe(true);
  });

  it("a measured placement wins over an early stage for that subject", () => {
    const placed: LearnerSupportProfile = {
      ...tomiSupportProfileFixture,
      academic: { math: typicalSupportProfileFixture.academic.math! },
    };
    const math = supportPresentationFor({ supportProfile: placed, subject: "math" });
    expect(math.academicTarget).toBe("grade_level");
    expect(math.recallGradable).toBe(true);
    expect(math.presentation.choiceLoad).toBe(6);
    const reading = supportPresentationFor({ supportProfile: placed, subject: "reading" });
    expect(reading.academicTarget).toBe("early_learning");
  });

  it("an adult's reduced-choices accommodation is the one non-placement way to lower choices", () => {
    const sp = supportPresentationFor({
      supportProfile: typicalSupportProfileFixture,
      subject: "math",
      adult: { accommodations: ["reduced_choices"] },
    });
    expect(sp.presentation.choiceLoad).toBe(3);
    expect(plan({ supportProfile: typicalSupportProfileFixture, activeAccommodations: ["reduced_choices"] }).plan.choiceCount).toBe(3);
  });

  it("the profile, when present, is read instead of the legacy level", () => {
    const sp = supportPresentationFor({ supportProfile: mayaSupportProfileFixture, subject: "math", legacyFunctioningLevel: "PRE_SYMBOLIC" });
    expect(sp.source).toBe("support_profile");
    expect(sp.recallGradable).toBe(true);
    expect(plan({ supportProfile: mayaSupportProfileFixture, functioningLevel: "PRE_SYMBOLIC" }).plan.choiceCount).toBe(4);
  });

  describe("old rows (no support profile)", () => {
    it.each(["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"])("%s never caps choices or reading load", (level) => {
      const sp = supportPresentationFor({ supportProfile: null, subject: "math", legacyFunctioningLevel: level });
      expect(sp.source).toBe("legacy_level");
      expect(sp.presentation.choiceLoad).toBe(6);
      expect(sp.presentation.readingLoad).toBe("grade");
      expect(sp.presentation.pacing).toBe("standard");
      expect(plan({ functioningLevel: level }).plan.choiceCount).toBe(4);
    });

    it("LOW_VERBAL and NON_VERBAL are communication modes: speech is optional and recall checks stay", () => {
      for (const level of ["LOW_VERBAL", "NON_VERBAL"]) {
        const sp = supportPresentationFor({ subject: "math", legacyFunctioningLevel: level });
        expect(sp.presentation.speechRequired, level).toBe(false);
        expect(sp.recallGradable, level).toBe(true);
        expect(sp.shortText, level).toBe(false);
      }
    });

    it("PRE_SYMBOLIC is the observational placement: no text recall, short text", () => {
      const sp = supportPresentationFor({ subject: "math", legacyFunctioningLevel: "PRE_SYMBOLIC" });
      expect(sp.academicTarget).toBe("early_learning");
      expect(sp.recallGradable).toBe(false);
      expect(sp.shortText).toBe(true);
    });

    it("no level at all is the unreduced default and may ask for speech", () => {
      const sp = supportPresentationFor({ subject: "math" });
      expect(sp.source).toBe("default");
      expect(sp.presentation.speechRequired).toBe(true);
      expect(sp.recallGradable).toBe(true);
      expect(sp.visualsFirst).toBe(false);
    });
  });
});
