import { describe, expect, it } from "vitest";
import { LEARNER_SUBJECTS } from "@aivo/brand";
import {
  accessBarrierFor,
  applyRequiredSupportFloor,
  evaluateSupportReadiness,
  normalizeSupportToken,
  requiredRenderFlags,
  resolveSupportRequirements,
  supportKeyForToken,
  SUPPORT_CATALOG,
  type ServedTaskSupportFacts,
} from "../adaptive/support-requirements.js";
import {
  responseMethodEvidences,
  subjectAccessPolicyFor,
  subjectAccessPolicyForTask,
  SUBJECT_ACCESS_POLICY,
} from "../adaptive/subject-access-policy.js";
import { buildLessonInstructionContract, checkLessonConformance } from "../adaptive/instruction-contract.js";
import type { AccessPlan } from "../adaptive/types.js";

const OFFERED = ["tap", "voice", "type", "move", "aac", "switch", "partner", "look"];

const PLAN: AccessPlan = {
  languageComplexity: "3",
  readingDemand: "3",
  visualSupport: "light",
  audioSupport: false,
  responseMode: "touch",
  choiceCount: 4,
  stepSize: "standard",
  examplesRequired: 1,
  hintPolicy: "on_request",
  promptHierarchy: [],
  breakPolicy: "minimal",
  estimatedSessionLengthMinutes: 20,
  scaffoldLevel: "independent",
};

function served(overrides: Partial<ServedTaskSupportFacts> = {}): ServedTaskSupportFacts {
  return {
    renderFlags: {},
    acceptedResponseMethods: OFFERED,
    includesMedia: false,
    mediaCaptioned: false,
    mediaDescribed: false,
    hasTimedItems: false,
    ...overrides,
  };
}

describe("support requirements (support-requirements/1)", () => {
  it("maps stored tokens to canonical supports and keeps unknown tokens unmapped, never assumed met", () => {
    expect(supportKeyForToken("Read-Aloud")).toBe("read_aloud");
    expect(supportKeyForToken("extended time")).toBe("extended_time");
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [
        { token: "read_aloud", authority: "iep" },
        { token: "sign_language_interpreter", authority: "iep" },
      ],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(s.requirements.map((r) => [r.key, r.level])).toEqual([["read_aloud", "required"]]);
    expect(s.unmappedRequired).toEqual([{ token: "sign_language_interpreter", authority: "iep" }]);
    expect(s.requirements[0]!.fadeable).toBe(false);
  });

  it("D-H: free-text accommodation labels from evidence map through the one shared normalization", () => {
    for (const label of ["Read aloud", "Text-to-speech", "read-aloud", "READ ALOUD", " text to speech "]) {
      expect(supportKeyForToken(label)).toBe("read_aloud");
    }
    for (const label of ["AAC device", "Augmentative communication", "Augmentative and alternative communication", "AAC (device)"]) {
      expect(supportKeyForToken(label)).toBe("aac");
    }
    expect(normalizeSupportToken("  Text-to-Speech ")).toBe("text_to_speech");
    expect(supportKeyForToken("Seat near the window")).toBeNull();
  });

  it("D-H: the AAC labels the tutor vocabulary recognised are catalogue synonyms too (one vocabulary)", () => {
    for (const label of ["Speech generating device", "Communication device", "Communication support", "Core board", "core-board"]) {
      expect(supportKeyForToken(label)).toBe("aac");
    }
    // Exact phrases only — "communication" alone is not a support.
    expect(supportKeyForToken("Communication")).toBeNull();
    expect(supportKeyForToken("Communication skills")).toBeNull();
  });

  it("D-H: free-text required entries become required supports; an unknown label is reported, never dropped", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [
        { token: "Read aloud", authority: "iep" },
        { token: "Augmentative communication", authority: "therapist" },
        { token: "Seat near the window", authority: "iep" },
      ],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(s.requirements.map((r) => [r.key, r.level])).toEqual([
      ["read_aloud", "required"],
      ["aac", "required"],
    ]);
    expect(s.unmappedRequired).toEqual([{ token: "seat_near_the_window", authority: "iep" }]);
    const r = evaluateSupportReadiness({ supports: s, served: served({ renderFlags: { readAloudAuto: true } }) });
    expect(r.reasonCodes).toContain("required_support_unmapped");
    expect(r.recoveryActions).toContain("request_profile_review");
    expect(r.check.note).toContain("seat_near_the_window");
  });

  it("D-I: response_mode_flexibility (the access-barrier recommendation token) is a catalogued input support", () => {
    expect(supportKeyForToken("response_mode_flexibility")).toBe("alternative_response");
    expect(supportKeyForToken("Alternative response")).toBe("alternative_response");
    const def = SUPPORT_CATALOG.alternative_response;
    expect(def.channel).toBe("input");
    expect(def.renderFlag).toBe("voiceSupport");
    expect(def.label).toBe("Other ways to answer");

    // As an approved brain accommodation: a recommended requirement, not silently dropped.
    const recommended = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [],
      activeAccommodations: ["response_mode_flexibility"],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(recommended.requirements.map((r) => [r.key, r.level, r.taskValidity])).toEqual([
      ["alternative_response", "recommended", "valid"],
    ]);
    // Every offered method stays available; none is promoted or removed.
    expect(recommended.compatibleResponseMethods).toEqual(OFFERED);

    // As a required entry: its render flag must reach the renderer, and a
    // payload that carries it is deliverable.
    const required = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "response_mode_flexibility", authority: "parent" }],
      measuredConstructs: ["handwriting"],
      offeredResponseMethods: OFFERED,
    });
    expect(required.unmappedRequired).toEqual([]);
    expect(required.requirements[0]).toMatchObject({ key: "alternative_response", level: "required", taskValidity: "declared_change" });
    expect(requiredRenderFlags(required)).toEqual(["voiceSupport"]);
    const ready = evaluateSupportReadiness({ supports: required, served: served({ renderFlags: { voiceSupport: true } }) });
    expect(ready.status).toBe("ready");
    const missing = evaluateSupportReadiness({ supports: required, served: served({ renderFlags: { voiceSupport: false } }) });
    expect(missing.status).toBe("blocked_recoverable");
    expect(missing.recoveryActions).toContain("switch_response_method");
  });

  it("required outranks recommended and learner-selected; a learner 'off' on a required support is a conflict, not a removal (P08)", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "captions", authority: "iep" }],
      activeAccommodations: ["captions", "large_text"],
      learnerPreferences: [
        { token: "captions", preference: "off" },
        { token: "high_contrast", preference: "on" },
      ],
      measuredConstructs: ["scientific_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const levels = Object.fromEntries(s.requirements.map((r) => [r.key, r.level]));
    expect(levels).toEqual({ captions: "required", large_text: "recommended", high_contrast: "learner_selected" });
    expect(s.conflicts).toEqual([
      { key: "captions", kind: "learner_off_preference_vs_required", resolution: "required_support_kept", reviewRoute: "profile_review" },
    ]);
  });

  it("read-aloud is valid access for math but a declared construct change for reading comprehension (B5)", () => {
    const math = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "read_aloud", authority: "iep" }],
      measuredConstructs: subjectAccessPolicyFor("math")!.defaultTaskConstructs,
      offeredResponseMethods: OFFERED,
    });
    const reading = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "read_aloud", authority: "iep" }],
      measuredConstructs: subjectAccessPolicyFor("reading")!.defaultTaskConstructs,
      offeredResponseMethods: OFFERED,
    });
    expect(math.requirements[0]!.taskValidity).toBe("valid");
    expect(reading.requirements[0]!.taskValidity).toBe("declared_change");
    expect(reading.requirements[0]!.affectedConstructs).toEqual(["reading_comprehension"]);
  });

  it("a subject can declare a support inapplicable to its tasks", () => {
    const art = subjectAccessPolicyFor("art")!;
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "calculator", authority: "iep" }],
      measuredConstructs: art.defaultTaskConstructs,
      offeredResponseMethods: OFFERED,
      inapplicableSupports: art.inapplicableSupports,
    });
    const r = evaluateSupportReadiness({ supports: s, served: served() });
    expect(s.requirements[0]!.taskValidity).toBe("not_applicable");
    expect(r.status).toBe("ready");
  });

  it("required supports never fade: the access plan floor survives an independent rung (P06)", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [
        { token: "read_aloud", authority: "iep" },
        { token: "chunking", authority: "therapist" },
        { token: "aac", authority: "iep" },
      ],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const floored = applyRequiredSupportFloor({ ...PLAN, scaffoldLevel: "independent" }, s);
    expect(floored.audioSupport).toBe(true);
    expect(floored.stepSize).toBe("small");
    expect(floored.responseMode).toBe("aac");
    expect(requiredRenderFlags(s).sort()).toEqual(["chunking", "readAloudAuto"]);
    // A plan with no required supports is returned unchanged.
    expect(applyRequiredSupportFloor(PLAN, { requirements: [] })).toBe(PLAN);
  });

  it("aac required puts AAC first among compatible methods without removing any method", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "aac", authority: "iep" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(s.compatibleResponseMethods[0]).toBe("aac");
    expect([...s.compatibleResponseMethods].sort()).toEqual([...OFFERED].sort());
  });

  it("D-G: the required-AAC floor replaces a non-AAC mode but keeps an AAC-compatible access route", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "aac", authority: "iep" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(applyRequiredSupportFloor({ ...PLAN, responseMode: "touch" }, s).responseMode).toBe("aac");
    expect(applyRequiredSupportFloor({ ...PLAN, responseMode: "speech" }, s).responseMode).toBe("aac");
    for (const mode of ["switch", "eye_gaze", "partner_assisted"] as const) {
      const floored = applyRequiredSupportFloor({ ...PLAN, responseMode: mode }, s);
      expect(floored.responseMode).toBe(mode);
      expect(floored.languageComplexity).toBe(PLAN.languageComplexity);
    }
  });
});

describe("support readiness (support-readiness/1)", () => {
  const readAloud = () =>
    resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "read_aloud", authority: "iep" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });

  it("instructed + declared capability → ready with client_declared verification", () => {
    const r = evaluateSupportReadiness({
      supports: readAloud(),
      served: served({ renderFlags: { readAloudAuto: true } }),
      clientCapabilities: { tts: true },
    });
    expect(r.status).toBe("ready");
    expect(r.supports[0]).toMatchObject({ key: "read_aloud", state: "available", route: "primary", verification: "client_declared" });
    expect(r.check.verdict).toBe("pass");
  });

  it("undeclared capability is unverified (recorded), never claimed delivered", () => {
    const r = evaluateSupportReadiness({ supports: readAloud(), served: served({ renderFlags: { readAloudAuto: true } }) });
    expect(r.status).toBe("ready_unverified");
    expect(r.supports[0]).toMatchObject({ state: "unknown", verification: "server_instructed", reasonCode: "client_capability_undeclared" });
    expect(r.check.verdict).toBe("unresolved");
  });

  it("missing TTS with no equivalent blocks recoverably (P07); an adult attestation is an approved equivalent", () => {
    const blocked = evaluateSupportReadiness({
      supports: readAloud(),
      served: served({ renderFlags: { readAloudAuto: true } }),
      clientCapabilities: { tts: false },
    });
    expect(blocked.status).toBe("blocked_recoverable");
    expect(blocked.check.verdict).toBe("fail");
    expect(blocked.recoveryActions).toEqual(["retry", "adult_attest_support", "save_and_exit"]);
    expect(blocked.reasonCodes).toContain("client_capability_missing");

    const attested = evaluateSupportReadiness({
      supports: readAloud(),
      served: served({ renderFlags: { readAloudAuto: true } }),
      clientCapabilities: { tts: false },
      adultAttestations: ["read_aloud"],
    });
    expect(attested.status).toBe("ready_with_equivalent");
    expect(attested.supports[0]).toMatchObject({ route: "adult_provided", verification: "adult_attested" });
  });

  it("a payload that does not instruct the renderer is a known undeliverable support, never a silent default", () => {
    const r = evaluateSupportReadiness({ supports: readAloud(), served: served({ renderFlags: { readAloudAuto: false } }), clientCapabilities: { tts: true } });
    expect(r.status).toBe("blocked_recoverable");
    expect(r.reasonCodes).toContain("required_support_undeliverable");
  });

  it("an unmapped required token is recorded for adult review, not enforced", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "sign_language_interpreter", authority: "iep" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const r = evaluateSupportReadiness({ supports: s, served: served() });
    expect(r.status).toBe("ready_unverified");
    expect(r.recoveryActions).toEqual(["request_profile_review"]);
    expect(r.check.note).toContain("sign_language_interpreter");
  });

  it("captions apply only when media is served, and must be present then", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "captions", authority: "iep" }],
      measuredConstructs: ["scientific_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(evaluateSupportReadiness({ supports: s, served: served() }).supports[0]!.state).toBe("not_applicable");
    expect(evaluateSupportReadiness({ supports: s, served: served({ includesMedia: true, mediaCaptioned: true }) }).status).toBe("ready");
    expect(evaluateSupportReadiness({ supports: s, served: served({ includesMedia: true, mediaCaptioned: false }) }).status).toBe("blocked_recoverable");
  });

  it("recommended supports are reported but never block", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "none_on_file",
      required: [],
      activeAccommodations: ["calculator"],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const r = evaluateSupportReadiness({ supports: s, served: served() });
    expect(r.status).toBe("ready");
    expect(r.check.verdict).toBe("not_applicable");
    expect(r.supports[0]).toMatchObject({ key: "calculator", level: "recommended", state: "unavailable" });
  });

  it("an outcome given while a required support was unavailable is an access barrier, not a miss", () => {
    expect(accessBarrierFor({ requiredKeys: ["read_aloud"], unavailableKeys: ["read_aloud"] })).toEqual({ barrier: true, keys: ["read_aloud"] });
    expect(accessBarrierFor({ requiredKeys: ["read_aloud"], unavailableKeys: ["captions"] }).barrier).toBe(false);
  });

  it("the required-support verdict rides the conformance checks without masquerading as an objective failure", () => {
    const supports = readAloud();
    const contract = buildLessonInstructionContract({
      builtAt: "2026-10-22T00:00:00.000Z",
      scope: {
        tenantId: "t", learnerId: "l", tutorSlug: "nova", subject: "Math", subjectKey: "math", mode: "lesson",
        profileRevisionId: "rev-1", profileVersion: 2, profileReviewStatus: "approved",
        brainStateId: null, brainVersion: null, brainApprovalStatus: null, consentEffective: null,
      },
      curriculum: { target: null, enrolledGrade: "3", targetGrade: "3", deliveryLevel: "3", gradeTargetSource: "enrolled" },
      skills: { targetSkill: null, bridgeSkills: [] },
      access: { plan: PLAN, requiredAccommodations: ["read_aloud"], scaffoldRung: 0 },
      language: { instructionLanguage: "en" },
      sequence: { scoringMode: "graded" },
      provenance: { plannerVersion: "p", sequencerVersion: null, selectionReasonCodes: [], scriptMode: null },
      supports,
    });
    expect(contract.contractVersion).toBe("lesson-instruction-contract/2");
    expect(contract.supports?.version).toBe("support-requirements/1");
    const readiness = evaluateSupportReadiness({ supports, served: served({ renderFlags: { readAloudAuto: false } }), clientCapabilities: { tts: true } });
    const conformance = checkLessonConformance(contract, { skillCode: "x", locale: "en", contentSource: "authored", requiredSupport: readiness.check });
    expect(conformance.checks.find((c) => c.check === "required_support")?.verdict).toBe("fail");
    expect(conformance.hardFailure).toBe(false);
    expect(conformance.fullyVerified).toBe(false);
  });
});

describe("canonical subject access policy (subject-access-policy/1)", () => {
  it("has exactly one explicit row per brand subject — none silently missing", () => {
    const brand = LEARNER_SUBJECTS.map((s) => `${s.slug}:${s.tutorKey}`).sort();
    const policy = SUBJECT_ACCESS_POLICY.map((r) => `${r.slug}:${r.tutorKey}`).sort();
    expect(policy).toEqual(brand);
    expect(SUBJECT_ACCESS_POLICY).toHaveLength(16);
  });

  it("every row names constructs, a meaningful method, a real scorer path and its responsibility", () => {
    for (const row of SUBJECT_ACCESS_POLICY) {
      expect(row.constructs.length, row.slug).toBeGreaterThan(0);
      expect(row.defaultTaskConstructs.every((c) => row.constructs.includes(c)), row.slug).toBe(true);
      expect(row.responseMethods.meaningful.length, row.slug).toBeGreaterThan(0);
      expect(row.responseMethods.meaningful.every((m) => OFFERED.includes(m)), row.slug).toBe(true);
      expect(row.scoring.scorers[0], row.slug).toBe("lesson-shell/score@response-validity/v1");
      expect(row.responsibility.length, row.slug).toBeGreaterThan(20);
    }
  });

  it("a written explanation can never evidence motor performance; dictation never evidences spelling", () => {
    const pe = subjectAccessPolicyFor("physical-education")!;
    expect(responseMethodEvidences(pe, "motor_performance", "type")).toBe(false);
    expect(responseMethodEvidences(pe, "motor_performance", "move")).toBe(true);
    const writing = subjectAccessPolicyFor("writing")!;
    expect(responseMethodEvidences(writing, "spelling_transcription", "voice")).toBe(false);
    expect(responseMethodEvidences(writing, "written_composition", "voice")).toBe(true);
  });

  it("umbrella tutors resolve their row from the served skill", () => {
    expect(subjectAccessPolicyForTask({ tutorSlug: "sage", skillCode: "ELA.3.R.7" })?.slug).toBe("reading");
    expect(subjectAccessPolicyForTask({ tutorSlug: "sage", skillCode: "ccss-writing.K.W.1" })?.slug).toBe("writing");
    expect(subjectAccessPolicyForTask({ tutorSlug: "compass", skillCode: "EF.4" })?.slug).toBe("executive-function");
    expect(subjectAccessPolicyForTask({ tutorSlug: "compass", skillCode: "life-skills.K.independence" })?.slug).toBe("life");
    expect(subjectAccessPolicyForTask({ tutorSlug: "nova", skillCode: "3.NF.A.2" })?.slug).toBe("math");
  });
});

describe("authority attribution", () => {
  it("a lower-level signal never adds authority to a required support (no self-derived 'evidence')", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "read_aloud", authority: "iep" }],
      activeAccommodations: ["read_aloud"],
      accessPlan: { ...PLAN, audioSupport: true },
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    expect(s.requirements[0]).toMatchObject({ key: "read_aloud", level: "required", authorities: ["iep"], sourceTokens: ["read_aloud"] });
  });
});

describe("B6.7 regulation supports: first_then and visual_timer", () => {
  const confirmed = (status: "approved" | "none_on_file" = "approved") =>
    resolveSupportRequirements({
      governingProfileStatus: status,
      required: [
        { token: "first_then", authority: "iep" },
        { token: "visual_timer", authority: "parent" },
      ],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
  const instructed = () => served({ renderFlags: { firstThen: true, visualTimer: true } });

  it("the stored tokens and the widget model's labels mean the two catalogue supports", () => {
    for (const label of ["first_then", "first-then", "first then", "first/then", "firstthen", "First-then board", "first-then strip", "first then board", "first then strip", "First–then board"]) {
      expect(supportKeyForToken(label), label).toBe("first_then");
    }
    for (const label of ["visual_timer", "visual-timer", "Visual timer", "visualtimer", "time timer", "a visual timer"]) {
      expect(supportKeyForToken(label), label).toBe("visual_timer");
    }
    expect(SUPPORT_CATALOG.first_then).toMatchObject({ channel: "renderer", renderFlag: "firstThen", capability: "first_then", equivalents: [], changesConstructs: [] });
    expect(SUPPORT_CATALOG.visual_timer).toMatchObject({ channel: "renderer", renderFlag: "visualTimer", capability: "visual_timer", equivalents: [], changesConstructs: [] });
  });

  it("confirmed supports are required on approved and none_on_file plans, never unmapped", () => {
    for (const status of ["approved", "none_on_file"] as const) {
      const s = confirmed(status);
      expect(s.unmappedRequired, status).toEqual([]);
      expect(s.requirements.map((r) => [r.key, r.level, r.authorities]), status).toEqual([
        ["visual_timer", "required", ["parent"]],
        ["first_then", "required", ["iep"]],
      ]);
      expect(requiredRenderFlags(s).sort(), status).toEqual(["firstThen", "visualTimer"]);
    }
  });

  it("a client that declares both capabilities is ready", () => {
    const r = evaluateSupportReadiness({
      supports: confirmed(),
      served: instructed(),
      clientCapabilities: { first_then: true, visual_timer: true },
    });
    expect(r.status).toBe("ready");
    expect(r.supports.map((s) => [s.key, s.state, s.verification])).toEqual([
      ["visual_timer", "available", "client_declared"],
      ["first_then", "available", "client_declared"],
    ]);
  });

  it("an older client that does not declare them is refused, never served without the support", () => {
    for (const caps of [null, {}, { tts: true }]) {
      const r = evaluateSupportReadiness({ supports: confirmed(), served: instructed(), clientCapabilities: caps });
      expect(r.status, JSON.stringify(caps)).toBe("blocked_recoverable");
      expect(r.reasonCodes).toContain("client_capability_missing");
      expect(r.reasonCodes).not.toContain("client_capability_undeclared");
      expect(r.supports.every((s) => s.state === "unavailable" && s.reasonCode === "client_capability_missing")).toBe(true);
      expect(r.recoveryActions).toEqual(["retry", "save_and_exit"]);
      expect(r.check).toMatchObject({ verdict: "fail" });
    }
  });

  it("one declared and one missing still refuses, naming only the missing one", () => {
    const r = evaluateSupportReadiness({ supports: confirmed(), served: instructed(), clientCapabilities: { first_then: true } });
    expect(r.status).toBe("blocked_recoverable");
    expect(r.check.note).toContain("visual_timer");
    expect(r.check.note).not.toContain("first_then");
  });

  it("an adult attestation is no equivalent: the proposal names none", () => {
    const r = evaluateSupportReadiness({
      supports: confirmed(),
      served: instructed(),
      clientCapabilities: { first_then: false, visual_timer: false },
      adultAttestations: ["first_then", "visual_timer"],
    });
    expect(r.status).toBe("blocked_recoverable");
  });

  it("a served profile without the flags is undeliverable even on a capable client", () => {
    const r = evaluateSupportReadiness({ supports: confirmed(), served: served(), clientCapabilities: { first_then: true, visual_timer: true } });
    expect(r.status).toBe("blocked_recoverable");
    expect(r.reasonCodes).toContain("required_support_undeliverable");
  });

  it("only these two treat an undeclared capability as missing: read-aloud stays recorded", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "read_aloud", authority: "iep" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const r = evaluateSupportReadiness({ supports: s, served: served({ renderFlags: { readAloudAuto: true } }), clientCapabilities: {} });
    expect(r.status).toBe("ready_unverified");
    const mustDeclare = Object.values(SUPPORT_CATALOG).filter((d) => d.undeclaredCapabilityIsMissing === true).map((d) => d.key).sort();
    expect(mustDeclare).toEqual(["first_then", "visual_timer"]);
  });

  it("a learner-selected or recommended support never blocks on an older client", () => {
    const s = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [],
      learnerPreferences: [{ token: "visual_timer", preference: "on" }],
      measuredConstructs: ["quantitative_reasoning"],
      offeredResponseMethods: OFFERED,
    });
    const r = evaluateSupportReadiness({ supports: s, served: instructed(), clientCapabilities: {} });
    expect(r.status).not.toBe("blocked_recoverable");
  });
});
