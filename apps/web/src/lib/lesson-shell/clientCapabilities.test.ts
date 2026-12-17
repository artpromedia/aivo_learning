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
