import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(`redirect:${href}`);
  },
}));

import OnboardingIndex from "../page";

describe("onboarding index route", () => {
  it("redirects to setup", () => {
    expect(() => OnboardingIndex()).toThrow("redirect:/onboarding/setup");
  });
});
