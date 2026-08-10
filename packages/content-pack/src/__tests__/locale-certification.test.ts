import { describe, expect, it } from "vitest";
import {
  gateInstructionalLocale,
  type LocaleCertification,
} from "../locale-certification.js";

const certified: LocaleCertification = {
  locale: "ar-SA",
  subject: "math",
  interfaceTranslated: true,
  contentState: "CERTIFIED",
  modelLanguageState: "CERTIFIED",
  direction: "rtl",
  tts: "AVAILABLE_LOCAL",
  asr: "UNAVAILABLE",
  certificationRef: "content-certification:math:ar-SA:v1",
};

describe("instructional locale gate", () => {
  it("preserves direction and distinct speech availability", () => {
    expect(gateInstructionalLocale(certified)).toMatchObject({
      status: "AVAILABLE",
      locale: "ar-SA",
      direction: "rtl",
      tts: "AVAILABLE_LOCAL",
      asr: "UNAVAILABLE",
    });
  });

  it("does not equate translated interface with certified content", () => {
    const result = gateInstructionalLocale({
      ...certified,
      contentState: "REVIEW_REQUIRED",
      certificationRef: undefined,
    });
    expect(result).toMatchObject({
      status: "UNAVAILABLE",
      reason: "CONTENT_UNCERTIFIED",
    });
    expect(result.contentLanguageDisclosure).toContain(
      "interface is translated",
    );
    expect(result.contentLanguageDisclosure).toContain("REVIEW_REQUIRED");
  });

  it("requires an attributable certification and certified model language", () => {
    expect(
      gateInstructionalLocale({ ...certified, certificationRef: "" }),
    ).toMatchObject({
      status: "UNAVAILABLE",
      reason: "CONTENT_UNCERTIFIED",
    });
    expect(
      gateInstructionalLocale({
        ...certified,
        modelLanguageState: "UNAVAILABLE",
      }),
    ).toMatchObject({
      status: "UNAVAILABLE",
      reason: "MODEL_LANGUAGE_UNAVAILABLE",
    });
  });
});
