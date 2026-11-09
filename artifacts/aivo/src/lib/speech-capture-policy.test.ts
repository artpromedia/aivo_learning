import { describe, expect, it } from "vitest";
import {
  captureEligibility,
  speechPermissionsPolicy,
} from "./speech-capture-policy";
describe("N2 document/capture boundary", () => {
  it("permits first-party stage and homework documents and keeps restrictive defaults", () => {
    expect(speechPermissionsPolicy("/learner/stage/sage")).toContain(
      "microphone=(self)",
    );
    for (const path of [
      "/learner/homework",
      "/learner/homework/",
      "/learner/homework/hw_205",
      "/learner/homework/hw_205/",
    ]) {
      expect(speechPermissionsPolicy(path)).toContain("microphone=(self)");
      expect(speechPermissionsPolicy(path)).toContain("camera=()");
      expect(speechPermissionsPolicy(path)).toContain("geolocation=()");
    }
    for (const path of [
      "/",
      "/parent",
      "/api/ai/transcribe",
      "/learner/stage/sage/embedded",
      "https://other.example/learner/stage/sage",
      "/learner/homework/x/extra",
      "/learner/homeworkx",
      "/parent/homework",
    ])
      expect(speechPermissionsPolicy(path)).toContain("microphone=()");
  });
  it("never treats an OS permission grant as purpose consent", () => {
    expect(
      captureEligibility({
        organizationEnabled: true,
        purposeConsented: false,
        sessionEligible: true,
        apiSupported: true,
        permission: "granted",
        responseLanguage: "ar",
      }),
    ).toEqual({
      productEligible: false,
      mayRequestPermission: false,
      mayStart: false,
    });
  });
});
