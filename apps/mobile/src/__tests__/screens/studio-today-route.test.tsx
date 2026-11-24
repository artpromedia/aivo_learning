import { resolveDeepRoute } from "../../routeParity";
import { studioTodayHref } from "@/lib/studio-slices/todayLaunch";

describe("Today Studio route guard", () => {
  it("resolves the Studio route only for a marked lesson fixture", () => {
    const fallback = "/learner/stage/nova";
    const unmarked = studioTodayHref(fallback, { kind: "lesson" });
    expect(unmarked).toBe(fallback);
    const href = studioTodayHref(fallback, { kind: "lesson", lessonStudio: { taskOccurrenceId: "occurrence-fixture" } });
    const route = new URL(href, "https://aivo.local");
    const resolved = resolveDeepRoute("learner", route.pathname.split("/").filter(Boolean), { source: "internal_link" });
    expect(resolved?.status).toBe("match");
    if (resolved?.status === "match") {
      expect(resolved.intent.screen).toBe("studio");
      expect(resolved.intent.params.occurrenceId).toBe("occurrence-fixture");
    }
  });
});
