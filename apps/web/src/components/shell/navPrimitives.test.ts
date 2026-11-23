import { describe, it, expect } from "vitest";
import { webDestinations } from "@aivo/nav-registry";
import { isActive, mostSpecificActiveId } from "./navPrimitives";

describe("shell navigation active-route resolution (no dual active highlight)", () => {
  it("highlights only the single most-specific matching route on /parent/learners/:id/iep", () => {
    const parentDests = webDestinations("parent");
    const pathname = "/parent/learners/learner-123/iep";
    const activeId = mostSpecificActiveId(parentDests, pathname);

    expect(activeId).not.toBeNull();
    const activeMatches = parentDests.filter((d) => isActive(d, pathname, activeId));
    expect(activeMatches).toHaveLength(1);
    expect(activeMatches[0].route).toContain("iep");
  });

  it("highlights /parent/learners when directly on the learners list", () => {
    const parentDests = webDestinations("parent");
    const pathname = "/parent/learners";
    const activeId = mostSpecificActiveId(parentDests, pathname);
    const activeMatches = parentDests.filter((d) => isActive(d, pathname, activeId));
    expect(activeMatches).toHaveLength(1);
    expect(activeMatches[0].route).toBe("/parent/learners");
  });
});
