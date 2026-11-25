import { afterEach, describe, expect, it, vi } from "vitest";
import { detectClientCapabilities } from "./clientCapabilities";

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
