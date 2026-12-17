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

describe("B6.7 regulation support capabilities (first_then & visual_timer)", () => {
  it("advertises first_then and visual_timer on web prepare and reconcile", () => {
    vi.stubGlobal("navigator", { product: "Gecko" });
    vi.stubGlobal("window", { speechSynthesis: {}, SpeechSynthesisUtterance: function SpeechSynthesisUtterance() {}, Audio: function Audio() {} });
    vi.stubGlobal("document", { createElement: () => ({ canPlayType: () => "probably" }) });

    const detected = detectClientCapabilities() as Record<string, unknown>;
    expect(detected.first_then).toBe(true);
    expect(detected.visual_timer).toBe(true);

    const prepared = prepareClientCapabilities() as Record<string, unknown>;
    expect(prepared.first_then).toBe(true);
    expect(prepared.visual_timer).toBe(true);
    expect(prepared.generated_actions).toBe(true);
  });

  it("advertises first_then and visual_timer on React Native prepare and reconcile", () => {
    vi.stubGlobal("navigator", { product: "ReactNative" });

    const detected = detectClientCapabilities() as Record<string, unknown>;
    expect(detected.first_then).toBe(true);
    expect(detected.visual_timer).toBe(true);

    const prepared = prepareClientCapabilities() as Record<string, unknown>;
    expect(prepared.first_then).toBe(true);
    expect(prepared.visual_timer).toBe(true);
  });
});

