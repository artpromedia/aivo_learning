import { describe, expect, it } from "vitest";
import {
  HOMEWORK_CAPTURE_CLIENT_BUILD,
  STAGE_CAPTURE_CLIENT_BUILD,
  isCaptureClientBuildApproved,
  resolveCapturePolicy,
  resolveStageEligibility,
  stageCapabilityAdapter,
} from "../learner/index.js";

describe("Workstream 4 — stage-runtime real speech capture 4-gate policy & typed/tap fallback", () => {
  const speechWorkspace = {
    kind: "speech" as const,
    surfaceId: "speak-1",
    promptText: "Say sunflower",
    targetText: "sunflower",
    audioPolicy: "speech-optional" as const,
  };

  it("enables capture ONLY when org flag, learner consent, supported locale/provider, and approvedCaptureBuild are all true", () => {
    const enabled = resolveCapturePolicy({
      organizationEnabled: true,
      consented: true,
      online: true,
      engineSupported: true,
      workspace: speechWorkspace as any,
      servedLocale: "en-US",
      serviceLocales: ["en-US", "es-ES"],
      purpose: "assessed-speech",
      policyVersion: "token-coverage-v2:2.0.0",
      approvedCaptureBuild: true,
      captureBuild: STAGE_CAPTURE_CLIENT_BUILD,
    });
    expect(enabled).toEqual({
      kind: "enabled",
      purpose: "assessed-speech",
      locale: "en-US",
      policyVersion: "token-coverage-v2:2.0.0",
    });
  });

  it("fails closed on missing org flag, missing consent, unsupported locale, missing provider policy, or unapproved client build", () => {
    const base = {
      organizationEnabled: true,
      consented: true,
      online: true,
      engineSupported: true,
      workspace: speechWorkspace as any,
      servedLocale: "en-US",
      serviceLocales: ["en-US"],
      purpose: "assessed-speech" as const,
      policyVersion: "token-coverage-v2:2.0.0",
      approvedCaptureBuild: true,
      captureBuild: STAGE_CAPTURE_CLIENT_BUILD,
    };

    expect(resolveCapturePolicy({ ...base, organizationEnabled: false })).toEqual({
      kind: "disabled",
      reason: "no-consent",
    });
    expect(resolveCapturePolicy({ ...base, consented: false })).toEqual({
      kind: "disabled",
      reason: "no-consent",
    });
    expect(resolveCapturePolicy({ ...base, approvedCaptureBuild: false })).toEqual({
      kind: "disabled",
      reason: "unsupported",
    });
    expect(resolveCapturePolicy({ ...base, captureBuild: "rogue-build@99" })).toEqual({
      kind: "disabled",
      reason: "unsupported",
    });
    expect(resolveCapturePolicy({ ...base, servedLocale: "fr-FR" })).toEqual({
      kind: "disabled",
      reason: "unsupported",
    });
    expect(resolveCapturePolicy({ ...base, policyVersion: null, serviceLocales: [] })).toEqual({
      kind: "disabled",
      reason: "policy-unavailable",
    });

    expect(isCaptureClientBuildApproved(STAGE_CAPTURE_CLIENT_BUILD)).toBe(true);
    expect(isCaptureClientBuildApproved(HOMEWORK_CAPTURE_CLIENT_BUILD)).toBe(true);
    expect(isCaptureClientBuildApproved("rogue-build@99")).toBe(false);
    expect(isCaptureClientBuildApproved("")).toBe(false);
  });

  it("keeps typed/tap response modes active when speech-eval is off, and unlocks voice only when speechEvalApproved + approvedCaptureBuild are true", () => {
    const installed = {
      inputKinds: ["choice", "text", "voice-ref"] as any,
      responseModes: ["tap", "type", "voice"] as any,
      spatialWorkspaceV1: false,
    };

    const withoutSpeech = resolveStageEligibility({
      flagEnabled: true,
      surface: "next-web",
      clientSupported: true,
      scopeApproved: true,
      contentSupported: true,
      rendererVersion: 1,
      speechEvalApproved: false,
    });
    expect(withoutSpeech.state).toBe("enabled");
    const adaptedOff = stageCapabilityAdapter(installed as any, withoutSpeech);
    expect(adaptedOff?.responseModes).toEqual(["tap", "type"]);
    expect(adaptedOff?.inputKinds).toEqual(["choice", "text"]);

    const withSpeech = resolveStageEligibility({
      flagEnabled: true,
      surface: "next-web",
      clientSupported: true,
      scopeApproved: true,
      contentSupported: true,
      rendererVersion: 1,
      speechEvalApproved: true,
      approvedCaptureBuild: true,
    });
    const adaptedOn = stageCapabilityAdapter(installed as any, withSpeech);
    expect(adaptedOn?.responseModes).toEqual(["tap", "type", "voice"]);
    expect(adaptedOn?.inputKinds).toEqual(["choice", "text", "voice-ref"]);

    const unapprovedClient = resolveStageEligibility({
      flagEnabled: true,
      surface: "next-web",
      clientSupported: true,
      scopeApproved: true,
      contentSupported: true,
      rendererVersion: 1,
      speechEvalApproved: true,
      approvedCaptureBuild: false,
    });
    expect(unapprovedClient).toEqual({ state: "fallback", reason: "client" });
  });
});
