import { describe, expect, it } from "vitest";
import {
  districtEnterpriseModeEnabled,
  enterpriseKillSwitchEnvVar,
  ENTERPRISE_FLAG_ENV_VARS,
  ENTERPRISE_FLAG_META,
  FOCUS_FLAG_KEYS,
  FOCUS_GLOBAL_KILL_ENV_VAR,
  isFocusGloballyKilled,
  readBooleanFromSource,
  resolveDistrictEnterpriseMode,
  resolveEnterpriseFlags,
} from "../enterprise-flags.js";

describe("readBooleanFromSource", () => {
  it.each(["1", "true", "yes", "on", "TRUE", "Yes", " On "])("parses %s as truthy", (value) => {
    expect(readBooleanFromSource({ FLAG: value }, "FLAG", false)).toBe(true);
  });

  it.each(["0", "false", "no", "off", "FALSE", "No"])("parses %s as falsy", (value) => {
    expect(readBooleanFromSource({ FLAG: value }, "FLAG", true)).toBe(false);
  });

  it("returns the default when the variable is missing", () => {
    expect(readBooleanFromSource({}, "FLAG", false)).toBe(false);
    expect(readBooleanFromSource({}, "FLAG", true)).toBe(true);
  });

  it("returns the default for unparseable values", () => {
    expect(readBooleanFromSource({ FLAG: "maybe" }, "FLAG", false)).toBe(false);
    expect(readBooleanFromSource({ FLAG: "maybe" }, "FLAG", true)).toBe(true);
  });

  it("treats empty string as falsy", () => {
    expect(readBooleanFromSource({ FLAG: "" }, "FLAG", true)).toBe(false);
  });
});

describe("resolveEnterpriseFlags", () => {
  it("defaults every enterprise flag to false when env is empty", () => {
    const flags = resolveEnterpriseFlags({});
    expect(flags).toEqual({
      learnerExperienceV2: false,
      adultExperienceV2: false,
      learnerStageV1: false,
      learnerSubjectsV1: false,
      problemSessionLedger: false,
      tutorSurfaceProtocol: false,
      profileRecommendationsV2: false,
      // District enterprise is GA. The flag is a KILL SWITCH, not a rollout
      // gate: absent must mean "shipped/default-enabled" so a deployment that
      // fails to mount the enterprise ConfigMap cannot silently 404 the
      // district console's backing routes (the 2026-08 /admin outage).
      districtEnterpriseMode: true,
      delegatedAdminRbacV2: false,
      sisSync: false,
      lti13: false,
      dataGovernanceCenter: false,
      responsibleAiGuardrails: false,
      advancedContentGenerators: false,
      tutorAgenticMode: false,
      // Agentic Main Brain monitor: scorecard-gated, OFF until a passing
      // production scorecard exists for monitor-agent@<version>.
      monitorAgenticMode: false,
      adaptiveBaselineV2: true,
      // LLM-personalized baseline pool: kill-switch semantics like
      // adaptiveBaselineV2. Every failure mode already falls back to the
      // reviewed bank, so unset must not silently disable the shipped path.
      baselineLlmPersonalization: true,
      generatedLessons: false,
      stageRealSpeechCapture: false,
      // ADR 0009: the retired client-authoritative baseline stays OFF (410)
      // unless the migration-window escape hatch is set.
      legacyClientBaseline: false,
      // Evidence-ledger synthesis ships ON, submissions still persist when
      // an operator turns it off, so the safe default is enabled.
      evidenceProfileSynthesis: true,
      // AIVO Focus rollout gates: dark until a rollout step opts in
      // (docs/focus/rollout.md).
      focusSessions: false,
      focusIosShields: false,
      focusAndroidPinning: false,
      focusManagedAndroid: false,
      // v2 IS the shipped Focus session protocol. The flag is a kill
      // switch back to v1-only, so unset must not silently break sessions.
      focusSessionV2Protocol: true,
      // Classroom Sync (ADR 0016): dark launch, every gate ships OFF until
      // the rollout order in docs/integrations/classroom-sync-operations.md.
      classroomSync: false,
      classroomSyncSubmissions: false,
      classroomSyncFocus: false,
      classroomSyncNotifications: false,
      classroomSyncCalendars: false,
      // Syllabus-sync program: canonical target is a KILL SWITCH (absent =
      // shipped/on); the four surfaces are dark-launch rollout gates.
      curriculumTargetV2: true,
      whyLessonPanel: false,
      holidayPlans: false,
      // Planning Assistant program: platform master + per-workflow flags,
      // all dark by default (staged rollout; manual paths unaffected).
      planningAssistant: false,
      syllabusAssistant: false,
      holidayLearningAssistant: false,
      // ADR 0024 dual-model routing: dark until the pool ladders are signed.
      dualModelRouting: false,
      orgAdminV2: false,
      adminDashboardsV3: false,
      // D15 area gates: every one dark until the owner approves each step.
      oneProductAccess: false,
      oneProductFamily: false,
      oneProductEducator: false,
      oneProductIep: false,
      oneProductPublicSite: false,
      districtReadinessCenter: false,
      teacherWillTeachPreview: false,
      teacherTeachingPreview: true,
      // Personalized Lesson Explainer (ADR 0017): dark launch, OFF until
      // evaluation + operational readiness complete.
      personalizedLessonExplainers: false,
      sessionUniqueExplainers: false,
      // Storyboard explainer pilot: a rollout gate, so absent means closed.
      lessonExplainerStoryboardPilot: false,
      // Ed-Fi SEDM 6.1 early-access export adapter: dark launch, per-tenant opt-in.
      edfiSedm61: false,
      coLearningCoach: false,
      learnerProjectsPortfolio: false,
      classroomLiveSessions: false,
      offlineLearningPackages: false,
      learnerVoice: false,
      // District IEP replacement platform cutover (DATA_MIGRATION_PLAN.md
      // §Pipeline step 7): OFF everywhere until a tenant override flips it.
      iepCanonicalCutover: false,
      // Household discount ladder mirrors billing-svc's own parser: absent
      // resolves ON outside production (an empty source has no NODE_ENV) so
      // dev/test exercise the real ladder; production defaults OFF below.
      householdDiscountPolicy: true,
      // task-support@v1 binding: dark until approved content is qualified.
      taskSupportBinding: false,
      // teaching-program/v1 selection: dark until a tenant opts in.
      teachingPrograms: false,
      scoredLessons: false,
      // studio-practice/v1: ON by default (product decision 2026-11-11).
      studioPracticeLessons: true,
      // Cross-domain learning support: ON by default (reviewed relations,
      // consent and per-learner declines still gate every bridge).
      crossDomainSupport: true,
      // DV3 parent homeschool curriculum: OFF until a tenant opts in.
      parentHomeschoolCurriculum: false,
      // P8 health/SEL release gate: OFF until the content is signed off.
      wholeLearnerHealthSel: false,
      // DV3 unreviewed AAC core languages: OFF until the bilingual SLP signs (D5, D13).
      aacUnreviewedCoreVocabulary: false,
    });
  });

  it("honors each enterprise env var independently", () => {
    const source: Record<string, string> = {};
    for (const envVar of Object.values(ENTERPRISE_FLAG_ENV_VARS)) {
      source[envVar] = "true";
    }
    const flags = resolveEnterpriseFlags(source);
    for (const value of Object.values(flags)) {
      expect(value).toBe(true);
    }
  });

  it("enables the teacher teaching preview in local development but disables it in production by default", () => {
    expect(resolveEnterpriseFlags({ NODE_ENV: "development" }).teacherTeachingPreview).toBe(true);
    expect(resolveEnterpriseFlags({ NODE_ENV: "test" }).teacherTeachingPreview).toBe(true);
    expect(resolveEnterpriseFlags({ NODE_ENV: "production" }).teacherTeachingPreview).toBe(false);
    expect(resolveEnterpriseFlags({
      NODE_ENV: "production",
      [ENTERPRISE_FLAG_ENV_VARS.teacherTeachingPreview]: "true",
    }).teacherTeachingPreview).toBe(true);
  });

  it("enables only the requested flag", () => {
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger]: "1",
    });
    expect(flags.problemSessionLedger).toBe(true);
    expect(flags.tutorSurfaceProtocol).toBe(false);
    // districtEnterpriseMode is a default-ON kill switch, absence keeps the
    // GA capability enabled; only an explicit falsy value turns it off.
    expect(flags.districtEnterpriseMode).toBe(true);
    expect(flags.delegatedAdminRbacV2).toBe(false);
  });

  // The BASE resolver applies AIVO_KILL_* itself: every server gate that
  // calls bare resolveEnterpriseFlags(process.env) (holiday routes,
  // WhyLesson assembly, will-teach, readiness) must honor a kill without
  // going through the tenant-override resolver, or "one env stops the
  // feature everywhere at once" is a lie for exactly those gates.
  describe("kill switches in the base resolver", () => {
    it("a kill env forces an env-enabled flag off", () => {
      const flags = resolveEnterpriseFlags({
        [ENTERPRISE_FLAG_ENV_VARS.holidayPlans]: "true",
        AIVO_KILL_HOLIDAY_PLANS: "1",
      });
      expect(flags.holidayPlans).toBe(false);
    });

    it("a kill env forces a default-ON kill-switch flag off", () => {
      expect(resolveEnterpriseFlags({}).curriculumTargetV2).toBe(true);
      expect(
        resolveEnterpriseFlags({ AIVO_KILL_CURRICULUM_TARGET_V2: "true" }).curriculumTargetV2,
      ).toBe(false);
    });

    it("a falsy kill value changes nothing", () => {
      const flags = resolveEnterpriseFlags({
        [ENTERPRISE_FLAG_ENV_VARS.holidayPlans]: "true",
        AIVO_KILL_HOLIDAY_PLANS: "0",
      });
      expect(flags.holidayPlans).toBe(true);
    });
  });

  // delegatedAdminRbacV2 mirrors packages/security/src/flags.ts
  // (loadAdminEnterpriseFlags): the SAME env var and the SAME
  // production-ON default, so the manifest reports the enforced value.
  describe("delegatedAdminRbacV2 (security-canonical resolution)", () => {
    it("defaults ON when NODE_ENV=production and the env var is unset", () => {
      expect(resolveEnterpriseFlags({ NODE_ENV: "production" }).delegatedAdminRbacV2).toBe(true);
    });

    it("defaults OFF outside production", () => {
      expect(resolveEnterpriseFlags({ NODE_ENV: "test" }).delegatedAdminRbacV2).toBe(false);
      expect(resolveEnterpriseFlags({}).delegatedAdminRbacV2).toBe(false);
    });

    it("an explicit env value always wins over the production default", () => {
      expect(
        resolveEnterpriseFlags({
          NODE_ENV: "production",
          [ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2]: "false",
        }).delegatedAdminRbacV2,
      ).toBe(false);
      expect(
        resolveEnterpriseFlags({
          NODE_ENV: "development",
          [ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2]: "true",
        }).delegatedAdminRbacV2,
      ).toBe(true);
    });
  });
});

describe("iepCanonicalCutover (DATA_MIGRATION_PLAN.md §Pipeline step 7)", () => {
  it("defaults OFF", () => {
    expect(resolveEnterpriseFlags({}).iepCanonicalCutover).toBe(false);
  });

  it("the env var flips it independently of every other flag", () => {
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.iepCanonicalCutover]: "true",
    });
    expect(flags.iepCanonicalCutover).toBe(true);
    expect(flags.districtEnterpriseMode).toBe(true); // default-ON kill switch
    expect(flags.legacyClientBaseline).toBe(false);
  });

  it("is registered with metadata (admin flag console) and a kill switch derives from it", () => {
    expect(ENTERPRISE_FLAG_META.iepCanonicalCutover.envVar).toBe("AIVO_FEATURE_IEP_CANONICAL_CUTOVER");
    expect(ENTERPRISE_FLAG_META.iepCanonicalCutover.defaultValue).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Household multi-learner discount ladder. The manifest entry is a read-model
// of billing-svc's own parser (householdDiscountPolicyEnabled), so the
// load-bearing facts are: the env var NAME (the ConfigMap key the rollout
// flips), the env-dependent default (absent = ON outside production so
// dev/test exercise the real ladder, OFF in production = dark launch), and
// that an explicit value always wins so `false` is the everywhere-kill.
// ---------------------------------------------------------------------------
describe("householdDiscountPolicy (graduated multi-learner ladder)", () => {
  it("registers AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.householdDiscountPolicy).toBe(
      "AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY",
    );
  });

  it("absent → ON outside production, OFF in production (billing-svc parity)", () => {
    expect(resolveEnterpriseFlags({ NODE_ENV: "development" }).householdDiscountPolicy).toBe(true);
    expect(resolveEnterpriseFlags({ NODE_ENV: "test" }).householdDiscountPolicy).toBe(true);
    expect(resolveEnterpriseFlags({ NODE_ENV: "production" }).householdDiscountPolicy).toBe(false);
  });

  it("an explicit value beats the NODE_ENV default in both directions", () => {
    expect(
      resolveEnterpriseFlags({
        NODE_ENV: "production",
        [ENTERPRISE_FLAG_ENV_VARS.householdDiscountPolicy]: "true",
      }).householdDiscountPolicy,
    ).toBe(true);
    expect(
      resolveEnterpriseFlags({
        NODE_ENV: "development",
        [ENTERPRISE_FLAG_ENV_VARS.householdDiscountPolicy]: "false",
      }).householdDiscountPolicy,
    ).toBe(false);
  });

  it("META documents the production (dark-launch) default and the flat-list OFF state", () => {
    const meta = ENTERPRISE_FLAG_META.householdDiscountPolicy;
    expect(meta.envVar).toBe("AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY");
    expect(meta.defaultValue).toBe(false);
    expect(meta.description).toContain("household-graduated.v3");
    expect(meta.description).toContain("household-flat-list.v1");
  });
});

// ---------------------------------------------------------------------------
// Storyboard explainer pilot. Enablement is an OR with
// personalizedLessonExplainers so a pilot cohort can open without moving the
// GA flag, which makes three things load-bearing: the env var NAME (the
// ConfigMap key operators flip), the default (rollout gate, so absent means
// closed), and the derived kill switch (an incident must be able to stop the
// pilot on its own, alongside the family-wide AIVO_KILL_LESSON_EXPLAINERS).
// ---------------------------------------------------------------------------
describe("lessonExplainerStoryboardPilot (deterministic storyboard explainer)", () => {
  it("registers AIVO_FEATURE_LESSON_EXPLAINER_STORYBOARD_PILOT and defaults OFF", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot).toBe(
      "AIVO_FEATURE_LESSON_EXPLAINER_STORYBOARD_PILOT",
    );
    expect(resolveEnterpriseFlags({}).lessonExplainerStoryboardPilot).toBe(false);
  });

  it("its env var flips it without touching the GA explainer flags", () => {
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot]: "true",
    });
    expect(flags.lessonExplainerStoryboardPilot).toBe(true);
    expect(flags.personalizedLessonExplainers).toBe(false);
    expect(flags.sessionUniqueExplainers).toBe(false);
  });

  it("derives its own AIVO_KILL_* switch, which forces an enabled pilot off", () => {
    expect(enterpriseKillSwitchEnvVar("lessonExplainerStoryboardPilot")).toBe(
      "AIVO_KILL_LESSON_EXPLAINER_STORYBOARD_PILOT",
    );
    expect(
      resolveEnterpriseFlags({
        [ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot]: "true",
        AIVO_KILL_LESSON_EXPLAINER_STORYBOARD_PILOT: "1",
      }).lessonExplainerStoryboardPilot,
    ).toBe(false);
  });

  it("META agrees with the resolver and documents the OR plus both kill switches", () => {
    const meta = ENTERPRISE_FLAG_META.lessonExplainerStoryboardPilot;
    expect(meta.key).toBe("lessonExplainerStoryboardPilot");
    expect(meta.envVar).toBe(ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot);
    expect(meta.defaultValue).toBe(resolveEnterpriseFlags({}).lessonExplainerStoryboardPilot);
    expect(meta.surface).toBe("ux");
    expect(meta.riskBand).toBe("low");
    expect(meta.description).toContain("AIVO_KILL_LESSON_EXPLAINERS");
    expect(meta.description).toContain("AIVO_KILL_LESSON_EXPLAINER_STORYBOARD_PILOT");
    expect(meta.description).toMatch(/either flag ON/i);
  });
});

describe("AIVO Focus flag family", () => {
  it("registers every Focus flag with its AIVO_FEATURE_FOCUS_* env var", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.focusSessions).toBe("AIVO_FEATURE_FOCUS_SESSIONS");
    expect(ENTERPRISE_FLAG_ENV_VARS.focusIosShields).toBe("AIVO_FEATURE_FOCUS_IOS_SHIELDS");
    expect(ENTERPRISE_FLAG_ENV_VARS.focusAndroidPinning).toBe("AIVO_FEATURE_FOCUS_ANDROID_PINNING");
    expect(ENTERPRISE_FLAG_ENV_VARS.focusManagedAndroid).toBe("AIVO_FEATURE_FOCUS_MANAGED_ANDROID");
    expect(ENTERPRISE_FLAG_ENV_VARS.focusSessionV2Protocol).toBe(
      "AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL",
    );
  });

  it("FOCUS_FLAG_KEYS is exactly the focus* manifest slice (a new focus flag must join the family)", () => {
    const focusKeys = Object.keys(ENTERPRISE_FLAG_ENV_VARS)
      .filter((k) => k.startsWith("focus"))
      .sort();
    expect([...FOCUS_FLAG_KEYS].sort()).toEqual(focusKeys);
  });

  it("rollout gates default OFF; the v2 protocol flag defaults ON (kill-switch semantics)", () => {
    const flags = resolveEnterpriseFlags({});
    expect(flags.focusSessions).toBe(false);
    expect(flags.focusIosShields).toBe(false);
    expect(flags.focusAndroidPinning).toBe(false);
    expect(flags.focusManagedAndroid).toBe(false);
    expect(flags.focusSessionV2Protocol).toBe(true);
  });

  it("META defaults match the resolver defaults for every focus flag", () => {
    const flags = resolveEnterpriseFlags({});
    for (const key of FOCUS_FLAG_KEYS) {
      expect(ENTERPRISE_FLAG_META[key].defaultValue).toBe(flags[key]);
      expect(ENTERPRISE_FLAG_META[key].envVar).toBe(ENTERPRISE_FLAG_ENV_VARS[key]);
    }
  });

  it("META documents the kill semantics: new starts blocked, active sessions never stranded", () => {
    // The invariant lives in the operator-facing descriptions. The flag
    // console is where an operator decides whether pulling AIVO_KILL_FOCUS
    // is safe mid-session, so the answer must be written there.
    expect(ENTERPRISE_FLAG_META.focusSessions.description).toContain("AIVO_KILL_FOCUS");
    expect(ENTERPRISE_FLAG_META.focusSessions.description).toMatch(/NEVER strands active sessions/);
    expect(ENTERPRISE_FLAG_META.focusSessionV2Protocol.description).toMatch(/v1-only/);
  });

  it("isFocusGloballyKilled reads AIVO_KILL_FOCUS with booleanFromEnv parsing", () => {
    expect(FOCUS_GLOBAL_KILL_ENV_VAR).toBe("AIVO_KILL_FOCUS");
    expect(isFocusGloballyKilled({})).toBe(false);
    expect(isFocusGloballyKilled({ AIVO_KILL_FOCUS: "1" })).toBe(true);
    expect(isFocusGloballyKilled({ AIVO_KILL_FOCUS: "false" })).toBe(false);
  });
});

describe("edfiSedm61 (Ed-Fi SEDM 6.1 early-access export adapter)", () => {
  it("registers AIVO_FEATURE_EDFI_SEDM_61 and defaults OFF", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.edfiSedm61).toBe("AIVO_FEATURE_EDFI_SEDM_61");
    expect(resolveEnterpriseFlags({}).edfiSedm61).toBe(false);
  });

  it("an explicit env value enables it independently of every other flag", () => {
    const flags = resolveEnterpriseFlags({ [ENTERPRISE_FLAG_ENV_VARS.edfiSedm61]: "true" });
    expect(flags.edfiSedm61).toBe(true);
    expect(flags.sisSync).toBe(false);
    expect(flags.lti13).toBe(false);
  });

  it("META matches the resolver default and documents export-only + never-auto-fix semantics", () => {
    expect(ENTERPRISE_FLAG_META.edfiSedm61.defaultValue).toBe(resolveEnterpriseFlags({}).edfiSedm61);
    expect(ENTERPRISE_FLAG_META.edfiSedm61.envVar).toBe(ENTERPRISE_FLAG_ENV_VARS.edfiSedm61);
    expect(ENTERPRISE_FLAG_META.edfiSedm61.surface).toBe("integrations");
    expect(ENTERPRISE_FLAG_META.edfiSedm61.description).toMatch(/never sped_\* tables directly/);
    expect(ENTERPRISE_FLAG_META.edfiSedm61.description).toMatch(/never auto-fixed/);
  });
});

// ---------------------------------------------------------------------------
// District enterprise mode: ONE authoritative deployment contract
// (2026-08 /admin outage repair). The district console is GA, so the flag is
// a KILL SWITCH:
//   - ABSENT        → shipped/default-enabled, in EVERY NODE_ENV. A pod that
//                     never received the enterprise ConfigMap must not
//                     silently lose a GA capability.
//   - explicit false → disabled (the only way to turn it off).
//   - explicit true  → enabled.
//   - INVALID value  → fail closed: capability disabled AND a configuration
//                     error that boot/readiness must surface (never a silent
//                     fallback to some default).
// Web (apps/web layout + sources) and admin-svc resolve through the SAME
// functions, so the effective state cannot fork by call site.
// ---------------------------------------------------------------------------
const DISTRICT_VAR = ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode;
const NODE_ENVS = ["production", "staging", "test", "development", undefined] as const;

describe("resolveDistrictEnterpriseMode (kill-switch resolution)", () => {
  it.each(NODE_ENVS)("ABSENT → enabled by default (NODE_ENV=%s)", (nodeEnv) => {
    const res = resolveDistrictEnterpriseMode(nodeEnv ? { NODE_ENV: nodeEnv } : {});
    expect(res.enabled).toBe(true);
    expect(res.source).toBe("default");
    expect(res.configError).toBeUndefined();
  });

  it.each(NODE_ENVS)("explicit false → disabled (NODE_ENV=%s)", (nodeEnv) => {
    const res = resolveDistrictEnterpriseMode({
      ...(nodeEnv ? { NODE_ENV: nodeEnv } : {}),
      [DISTRICT_VAR]: "false",
    });
    expect(res.enabled).toBe(false);
    expect(res.source).toBe("env");
    expect(res.configError).toBeUndefined();
  });

  it.each(NODE_ENVS)("explicit true → enabled (NODE_ENV=%s)", (nodeEnv) => {
    const res = resolveDistrictEnterpriseMode({
      ...(nodeEnv ? { NODE_ENV: nodeEnv } : {}),
      [DISTRICT_VAR]: "true",
    });
    expect(res.enabled).toBe(true);
    expect(res.source).toBe("env");
    expect(res.configError).toBeUndefined();
  });

  it.each(["maybe", "enabledd", "TRUE!", "2", "null"])(
    "invalid value %j → FAIL CLOSED with a configuration error",
    (raw) => {
      const res = resolveDistrictEnterpriseMode({ NODE_ENV: "production", [DISTRICT_VAR]: raw });
      expect(res.enabled).toBe(false);
      expect(res.source).toBe("env");
      expect(res.raw).toBe(raw);
      expect(res.configError).toMatch(/AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE/);
      expect(res.configError).toMatch(/invalid/i);
    },
  );

  it("empty string is an explicit FALSY value, not unset and not invalid", () => {
    const res = resolveDistrictEnterpriseMode({ [DISTRICT_VAR]: "" });
    expect(res.enabled).toBe(false);
    expect(res.configError).toBeUndefined();
  });
});

describe("districtEnterpriseModeEnabled (kill-switch effective state)", () => {
  it.each(NODE_ENVS)("ABSENT → ON in every environment (NODE_ENV=%s)", (nodeEnv) => {
    expect(districtEnterpriseModeEnabled(nodeEnv ? { NODE_ENV: nodeEnv } : {})).toBe(true);
  });

  it("an explicit env value always wins", () => {
    expect(
      districtEnterpriseModeEnabled({ NODE_ENV: "production", [DISTRICT_VAR]: "true" }),
    ).toBe(true);
    expect(districtEnterpriseModeEnabled({ NODE_ENV: "test", [DISTRICT_VAR]: "false" })).toBe(
      false,
    );
    // Empty string is an explicit FALSY value, not "unset".
    expect(districtEnterpriseModeEnabled({ NODE_ENV: "test", [DISTRICT_VAR]: "" })).toBe(false);
  });

  it("invalid values fail closed (disabled)", () => {
    expect(
      districtEnterpriseModeEnabled({ NODE_ENV: "production", [DISTRICT_VAR]: "maybe" }),
    ).toBe(false);
  });
});

describe("district flag parity: web and admin-svc resolve the SAME state", () => {
  // The outage class this kills: web pods (aivo-web-flags) said true while
  // admin-svc pods (no enterprise ConfigMap) resolved false, so every
  // admin-svc-backed widget 404'd while the console rendered. The two
  // resolvers the surfaces use must agree for every (NODE_ENV, value) cell.
  const VALUES = [undefined, "true", "false", "1", "0", "yes", "off", "bogus", ""] as const;

  for (const nodeEnv of NODE_ENVS) {
    for (const value of VALUES) {
      it(`NODE_ENV=${nodeEnv ?? "<unset>"} value=${value === undefined ? "<absent>" : JSON.stringify(value)} resolves identically`, () => {
        const source: Record<string, string | undefined> = {
          ...(nodeEnv ? { NODE_ENV: nodeEnv } : {}),
          ...(value !== undefined ? { [DISTRICT_VAR]: value } : {}),
        };
        const viaGate = districtEnterpriseModeEnabled(source); // admin-svc / web layout
        const viaFlags = resolveEnterpriseFlags(source).districtEnterpriseMode; // tenant-svc
        const viaResolution = resolveDistrictEnterpriseMode(source).enabled; // readiness
        expect(viaFlags).toBe(viaGate);
        expect(viaResolution).toBe(viaGate);
      });
    }
  }
});

// ---------------------------------------------------------------------------
// D14: the rebuilt administration dashboards. The load-bearing facts are the
// env var NAME (the ConfigMap key the rollout flips), the OFF default (the
// current shell and homes stay until the owner approves each step), that it
// moves independently of orgAdminV2 (which decides who gets the workspace at
// all), and that its kill switch forces it off.
// ---------------------------------------------------------------------------
describe("adminDashboardsV3 (rebuilt district, school and sponsor dashboards)", () => {
  it("registers AIVO_FEATURE_ADMIN_DASHBOARDS_V3 and defaults OFF, in production too", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3).toBe("AIVO_FEATURE_ADMIN_DASHBOARDS_V3");
    expect(resolveEnterpriseFlags({}).adminDashboardsV3).toBe(false);
    expect(resolveEnterpriseFlags({ NODE_ENV: "production" }).adminDashboardsV3).toBe(false);
  });

  it("its env var flips it without touching orgAdminV2, and orgAdminV2 does not switch it on", () => {
    const onlyV3 = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3]: "true",
    });
    expect(onlyV3.adminDashboardsV3).toBe(true);
    expect(onlyV3.orgAdminV2).toBe(false);

    const onlyV2 = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.orgAdminV2]: "true",
    });
    expect(onlyV2.orgAdminV2).toBe(true);
    expect(onlyV2.adminDashboardsV3).toBe(false);
  });

  it("derives AIVO_KILL_ADMIN_DASHBOARDS_V3, which forces an enabled flag off and leaves orgAdminV2 alone", () => {
    expect(enterpriseKillSwitchEnvVar("adminDashboardsV3")).toBe("AIVO_KILL_ADMIN_DASHBOARDS_V3");
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3]: "true",
      [ENTERPRISE_FLAG_ENV_VARS.orgAdminV2]: "true",
      AIVO_KILL_ADMIN_DASHBOARDS_V3: "1",
    });
    expect(flags.adminDashboardsV3).toBe(false);
    expect(flags.orgAdminV2).toBe(true);
  });

  it("META agrees with the resolver", () => {
    const meta = ENTERPRISE_FLAG_META.adminDashboardsV3;
    expect(meta.key).toBe("adminDashboardsV3");
    expect(meta.envVar).toBe("AIVO_FEATURE_ADMIN_DASHBOARDS_V3");
    expect(meta.defaultValue).toBe(false);
    expect(meta.surface).toBe("enterprise");
  });
});

// ---------------------------------------------------------------------------
// D15 "one product": one rollout gate per area. The load-bearing facts are the
// env var NAMES (the ConfigMap keys a rollout flips), the OFF defaults (with a
// gate off nothing an adult or visitor sees changes), that each gate moves by
// itself (no area switches another on, and none follows adultExperienceV2,
// iepCanonicalCutover or adminDashboardsV3), and that each kill switch forces
// its own gate off and no other.
// ---------------------------------------------------------------------------
describe("D15 one-product area gates", () => {
  const AREAS = [
    ["oneProductAccess", "AIVO_FEATURE_ONE_PRODUCT_ACCESS", "AIVO_KILL_ONE_PRODUCT_ACCESS"],
    ["oneProductFamily", "AIVO_FEATURE_ONE_PRODUCT_FAMILY", "AIVO_KILL_ONE_PRODUCT_FAMILY"],
    ["oneProductEducator", "AIVO_FEATURE_ONE_PRODUCT_EDUCATOR", "AIVO_KILL_ONE_PRODUCT_EDUCATOR"],
    ["oneProductIep", "AIVO_FEATURE_ONE_PRODUCT_IEP", "AIVO_KILL_ONE_PRODUCT_IEP"],
    [
      "oneProductPublicSite",
      "AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE",
      "AIVO_KILL_ONE_PRODUCT_PUBLIC_SITE",
    ],
  ] as const;
  const KEYS = AREAS.map(([key]) => key);
  // Flags these gates sit beside and must never follow or move.
  const NEIGHBOURS = ["adultExperienceV2", "iepCanonicalCutover", "adminDashboardsV3"] as const;

  it("there are exactly five, one per area", () => {
    const declared = Object.keys(ENTERPRISE_FLAG_ENV_VARS).filter((key) =>
      key.startsWith("oneProduct"),
    );
    expect(declared.sort()).toEqual([...KEYS].sort());
  });

  it.each(AREAS)("%s registers %s and defaults OFF, in production too", (key, envVar) => {
    expect(ENTERPRISE_FLAG_ENV_VARS[key]).toBe(envVar);
    expect(resolveEnterpriseFlags({})[key]).toBe(false);
    expect(resolveEnterpriseFlags({ NODE_ENV: "production" })[key]).toBe(false);
    expect(resolveEnterpriseFlags({ NODE_ENV: "staging" })[key]).toBe(false);
  });

  it.each(AREAS)("%s is switched on by its own variable only", (key, envVar) => {
    const flags = resolveEnterpriseFlags({ [envVar]: "true" });
    expect(flags[key]).toBe(true);
    for (const other of KEYS) {
      if (other !== key) expect(flags[other]).toBe(false);
    }
    for (const neighbour of NEIGHBOURS) expect(flags[neighbour]).toBe(false);
  });

  it("no existing flag switches an area on", () => {
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.adultExperienceV2]: "true",
      [ENTERPRISE_FLAG_ENV_VARS.iepCanonicalCutover]: "true",
      [ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3]: "true",
      [ENTERPRISE_FLAG_ENV_VARS.orgAdminV2]: "true",
      AIVO_AUTH_ENTRY_V2: "true",
    });
    for (const key of KEYS) expect(flags[key]).toBe(false);
  });

  it.each(AREAS)("%s stays off for a value that is not a boolean word", (key, envVar) => {
    for (const value of ["", " ", "maybe", "2", "enabled", "TRUE-ish"]) {
      expect(resolveEnterpriseFlags({ [envVar]: value })[key]).toBe(false);
    }
  });

  it.each(AREAS)("%s derives %s → %s, which forces it off and leaves the rest alone", (key, envVar, kill) => {
    expect(enterpriseKillSwitchEnvVar(key)).toBe(kill);
    const allOn = Object.fromEntries(AREAS.map(([, name]) => [name, "true"]));
    const flags = resolveEnterpriseFlags({
      ...allOn,
      [ENTERPRISE_FLAG_ENV_VARS.iepCanonicalCutover]: "true",
      [kill]: "1",
    });
    expect(flags[key]).toBe(false);
    for (const other of KEYS) {
      if (other !== key) expect(flags[other]).toBe(true);
    }
    expect(flags.iepCanonicalCutover).toBe(true);
    expect(envVar.startsWith("AIVO_FEATURE_")).toBe(true);
  });

  it.each(AREAS)("META for %s agrees with the resolver", (key, envVar) => {
    const meta = ENTERPRISE_FLAG_META[key];
    expect(meta.key).toBe(key);
    expect(meta.envVar).toBe(envVar);
    expect(meta.defaultValue).toBe(false);
    expect(meta.surface).toBe("enterprise");
    expect(meta.description).toMatch(/OFF → /);
  });
});
