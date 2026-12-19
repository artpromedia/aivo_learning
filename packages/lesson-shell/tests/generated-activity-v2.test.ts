import { describe, expect, it } from "vitest";
import {
  ACTIVITY_TEMPLATES,
  ACTIVITY_TEMPLATES_V2,
  GENERATED_ACTIVITY_CONTRACT_VERSION,
  GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
  V2_NEW_TEMPLATE_IDS,
  V2_PLANNER_DISABLED_TAGS,
  V2_RETAINED_V2_TAGS,
  getActivityTemplate,
  getActivityTemplateV2,
  isV2PlannerEnabledTag,
  parseActivityTemplateTag,
  slotToV2Beat,
} from "../src/generated-activity.js";
import {
  clientCapabilitiesSchema,
  clientSupportsLearnerExperienceV2,
  isSessionExperienceV2,
  pinnedExperienceVersion,
  resolveExperienceVersion,
} from "../src/support-wire.js";

describe("D7-B2 / D7-B3: V2 contract, 18 new templates, 11 @2 versions, beat mapping, capability pinning", () => {
  it("preserves generated-activity/v1 and all 11 @1 templates intact", () => {
    expect(GENERATED_ACTIVITY_CONTRACT_VERSION).toBe("generated-activity/v1");
    expect(GENERATED_ACTIVITY_CONTRACT_VERSION_V2).toBe("generated-activity/v2");
    expect(ACTIVITY_TEMPLATES).toHaveLength(11);
    for (const tpl of ACTIVITY_TEMPLATES) {
      expect(tpl.version).toBe(1);
      expect(getActivityTemplate({ id: tpl.id, version: 1 })).not.toBeNull();
      expect(getActivityTemplateV2({ id: tpl.id, version: 1 })).not.toBeNull();
    }
  });

  it("registers all 18 new V2 template IDs (@1) and 11 retained @2 versions", () => {
    expect(V2_NEW_TEMPLATE_IDS).toHaveLength(18);
    expect(V2_RETAINED_V2_TAGS).toHaveLength(11);
    expect(ACTIVITY_TEMPLATES_V2).toHaveLength(29);

    for (const tag of [...V2_NEW_TEMPLATE_IDS, ...V2_RETAINED_V2_TAGS]) {
      const ref = parseActivityTemplateTag(tag);
      expect(ref, `tag ${tag} should parse`).not.toBeNull();
      expect(getActivityTemplateV2(ref), `tag ${tag} should resolve in V2 registry`).not.toBeNull();
    }
  });

  it("keeps the 9 example-less tags disabled from planner output", () => {
    expect(V2_PLANNER_DISABLED_TAGS).toHaveLength(9);
    for (const tag of V2_PLANNER_DISABLED_TAGS) {
      expect(isV2PlannerEnabledTag(tag)).toBe(false);
    }
    expect(isV2PlannerEnabledTag("split-into-parts@1")).toBe(true);
    expect(isV2PlannerEnabledTag("sort-into-groups@2")).toBe(true);
    expect(isV2PlannerEnabledTag("look-back@2")).toBe(true);
  });

  it("maps 8 server slots s1..s8 to the 6 V2 beats", () => {
    expect(slotToV2Beat("s1")).toBe("start");
    expect(slotToV2Beat("s2")).toBe("start");
    expect(slotToV2Beat("s3")).toBe("watch");
    expect(slotToV2Beat("s4")).toBe("together");
    expect(slotToV2Beat("s5")).toBe("my_turn");
    expect(slotToV2Beat("s6")).toBe("extra");
    expect(slotToV2Beat("s7")).toBe("show");
    expect(slotToV2Beat("s8")).toBe("show");
  });

  it("accepts learner_experience_v2 capability and fails closed to v1 when omitted, killed, or homework", () => {
    const parsed = clientCapabilitiesSchema.safeParse({
      learner_experience_v2: true,
      supported_activity_contract: "v2",
      first_then: true,
      visual_timer: true,
    });
    expect(parsed.success).toBe(true);
    expect(clientSupportsLearnerExperienceV2(parsed.success ? parsed.data : null)).toBe(true);
    expect(clientSupportsLearnerExperienceV2({})).toBe(false);
    expect(clientSupportsLearnerExperienceV2(null)).toBe(false);

    expect(
      resolveExperienceVersion({
        tenantEnabled: true,
        killSwitchActive: false,
        clientCapabilities: { learner_experience_v2: true, supported_activity_contract: "v2" },
      }),
    ).toEqual({ experienceVersion: "v2", activityContractVersion: "generated-activity/v2" });

    // Only one key declared fails closed to v1
    expect(
      resolveExperienceVersion({
        tenantEnabled: true,
        killSwitchActive: false,
        clientCapabilities: { learner_experience_v2: true },
      }),
    ).toEqual({ experienceVersion: "v1", activityContractVersion: "generated-activity/v1" });

    // Older client omitting capability fails closed to v1
    expect(
      resolveExperienceVersion({
        tenantEnabled: true,
        killSwitchActive: false,
        clientCapabilities: {},
      }),
    ).toEqual({ experienceVersion: "v1", activityContractVersion: "generated-activity/v1" });

    // Kill switch forces v1
    expect(
      resolveExperienceVersion({
        tenantEnabled: true,
        killSwitchActive: true,
        clientCapabilities: { learner_experience_v2: true },
      }),
    ).toEqual({ experienceVersion: "v1", activityContractVersion: "generated-activity/v1" });

    // Homework stays v1
    expect(
      resolveExperienceVersion({
        tenantEnabled: true,
        killSwitchActive: false,
        clientCapabilities: { learner_experience_v2: true },
        isHomework: true,
      }),
    ).toEqual({ experienceVersion: "v1", activityContractVersion: "generated-activity/v1" });

    // Pinned session version defaults to v1 on pre-existing rows
    expect(pinnedExperienceVersion(null)).toBe("v1");
    expect(pinnedExperienceVersion({})).toBe("v1");
    expect(pinnedExperienceVersion({ experienceVersion: "v2" })).toBe("v2");
    expect(isSessionExperienceV2({ lessonShell: { experienceVersion: "v2" } })).toBe(true);
    expect(isSessionExperienceV2({ lessonShell: { experienceVersion: "v1" } })).toBe(false);
  });
});
