import { describe, expect, it } from "vitest";
import { getLearnerShellThemeClasses } from "@/lib/theme/learner-shell-theme";

describe("learner shell workspace theme", () => {
  it("selects the warm token surface in the server-rendered learner shell", () => {
    expect(getLearnerShellThemeClasses("warm")).toBe("theme-warm bg-[var(--canvas)]");
  });

  it("retains the classic learner shell surface for rollback", () => {
    expect(getLearnerShellThemeClasses("classic")).toContain("theme-cool");
    expect(getLearnerShellThemeClasses("classic")).toContain("#EEE9FB");
  });
});
