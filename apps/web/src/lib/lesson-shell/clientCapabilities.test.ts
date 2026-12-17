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

  it("never opts a native client into the web build", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });
    for (const caps of [detectClientCapabilities(), prepareClientCapabilities()]) {
      expect(caps).not.toHaveProperty("learner_experience_v2");
      expect(caps).not.toHaveProperty("supported_activity_contract");
    }
  });
});
