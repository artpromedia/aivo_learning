import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(`redirect:${href}`);
  },
}));

import FamilyIndex from "../page";

describe("family index route", () => {
  it("redirects to the existing parent home route", () => {
    expect(() => FamilyIndex()).toThrow("redirect:/parent/home");
  });
});
