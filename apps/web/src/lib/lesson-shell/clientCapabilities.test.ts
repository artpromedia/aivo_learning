import { afterEach, describe, expect, it, vi } from "vitest";
import { detectClientCapabilities, prepareClientCapabilities } from "./clientCapabilities";

afterEach(() => vi.unstubAllGlobals());

describe("evidence form renderer capability", () => {
  it("declares the complete web renderer", () => {
    vi.stubGlobal("navigator", { product: "Gecko" });
    vi.stubGlobal("window", { speechSynthesis: {}, SpeechSynthesisUtterance: function SpeechSynthesisUtterance() {}, Audio: function Audio() {} });
    vi.stubGlobal("document", { createElement: () => ({ canPlayType: () => "probably" }) });
    expect(detectClientCapabilities().evidence_form).toBe(true);
  });

  it("declares the complete native renderer", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    expect(detectClientCapabilities().evidence_form).toBe(true);
  });
});

describe("B6.7 regulation-support widgets", () => {
  it("the web client declares both widgets it mounts", () => {
    vi.stubGlobal("navigator", { product: "Gecko" });
    vi.stubGlobal("window", { speechSynthesis: {}, SpeechSynthesisUtterance: function SpeechSynthesisUtterance() {}, Audio: function Audio() {} });
    vi.stubGlobal("document", { createElement: () => ({ canPlayType: () => "probably" }) });
    expect(detectClientCapabilities()).toMatchObject({ first_then: true, visual_timer: true });
  });

  it("the native client (TutorStage mounts RegulationSupportsNative) declares both", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    expect(detectClientCapabilities()).toMatchObject({ first_then: true, visual_timer: true });
  });

  it("a runtime with no renderer declares nothing", () => {
    vi.stubGlobal("navigator", { product: "Gecko" });
    vi.stubGlobal("window", undefined);
    expect(detectClientCapabilities()).toEqual({});
  });

  it("prepare carries both widgets beside the renderer negotiation", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    expect(prepareClientCapabilities({ generated_actions: true })).toMatchObject({ first_then: true, visual_timer: true, generated_actions: true });
  });
});

describe("D7 web negotiation", () => {
  it("declares both keys on web for preparation and reconciliation", () => {
    vi.stubGlobal("navigator", { product: "Gecko" });
    vi.stubGlobal("document", { createElement: () => ({}) });
    vi.stubGlobal("window", {});
    for (const caps of [detectClientCapabilities(), prepareClientCapabilities()]) {
      expect(caps).toMatchObject({ learner_experience_v2: true, supported_activity_contract: "v2" });
    }
  });

  // The native build declares the pair for its own renderer catalogue (all 31 servable
  // templates, covered by apps/mobile D7MobileV2.test.tsx), not from the web catalogue.
  it("a native client declares the pair from its own build, together and exactly", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    for (const caps of [detectClientCapabilities(), prepareClientCapabilities()]) {
      expect(caps.learner_experience_v2).toBe(true);
      expect(caps.supported_activity_contract).toBe("v2");
      expect(caps).not.toHaveProperty("video_playback");
      expect(caps).not.toHaveProperty("speech_recognition");
    }
  });
});
