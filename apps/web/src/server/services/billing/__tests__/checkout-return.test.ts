import { describe, expect, it } from "vitest";
import { journeyReturnUrl } from "../checkoutReturn";

const BASE = "https://app.aivolearning.com";

describe("journeyReturnUrl — caller return URLs never become an open redirect", () => {
  it("accepts same-origin onboarding and parent paths", () => {
    expect(journeyReturnUrl(`${BASE}/onboarding/assessment?learnerId=l1`, BASE)).toBe(`${BASE}/onboarding/assessment?learnerId=l1`);
    expect(journeyReturnUrl(`${BASE}/parent/home#x`, BASE)).toBe(`${BASE}/parent/home`);
  });

  it("rejects other origins, credentials, other paths and junk", () => {
    for (const bad of [
      "https://evil.example/onboarding/assessment",
      "https://app.aivolearning.com.evil.example/onboarding/x",
      "https://user:pw@app.aivolearning.com/onboarding/x",
      `${BASE}/admin/district`,
      `${BASE}/onboarding/../admin`,
      "/onboarding/assessment",
      "javascript:alert(1)",
      "",
      undefined,
    ]) {
      expect(journeyReturnUrl(bad, BASE), String(bad)).toBeNull();
    }
  });
});
