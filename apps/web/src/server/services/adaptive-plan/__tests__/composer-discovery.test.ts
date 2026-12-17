import { describe, expect, it } from "vitest";
import { composeItems } from "../composer";
import type { ResolvedDiscoveryForToday } from "../discoveryReadiness";

const now = new Date("2026-08-27T12:00:00.000Z");

function composeDiscoveryItem(
  status: ResolvedDiscoveryForToday["projection"]["status"],
  sessionId: string | null,
  launchAllowed: boolean,
  blockerCode: ResolvedDiscoveryForToday["blockerCode"] = null,
) {
  return composeItems(
    { openSession: null, dueChecks: [], recentCompleted: [], unlocked: [] },
    new Map(),
    new Set(),
    "older",
    now,
    {
      discovery: {
        projection: {
          status,
          sessionId,
          resumable: status === "paused_resumable",
          launchAllowed,
          recoveryAction: launchAllowed ? "none" : "ask_adult",
          evaluatedAt: now.toISOString(),
        },
        activeLearningPermitted: false,
        placementDeferred: false,
        sourceDegraded: false,
        blockerCode,
      },
    },
  ).items.find((item) => item.target.kind === "discovery");
}

describe("Discovery plan item", () => {
  it("starts Discovery on the learner baseline route with a titleKey and no tutor", () => {
    const item = composeDiscoveryItem("learner_ready", null, true);
    expect(item).toMatchObject({
      titleKey: "discoveryStart",
      href: "/learner/baseline",
    });
    expect(item?.title).toBeUndefined();
    expect(item?.tutor).toBeUndefined();
  });

  it("continues a paused Discovery run through the same learner baseline route using titleKey", () => {
    const item = composeDiscoveryItem("paused_resumable", "paused-session", true);
    expect(item).toMatchObject({
      titleKey: "discoveryContinue",
      href: "/learner/baseline",
    });
    expect(item?.title).toBeUndefined();
    expect(item?.tutor).toBeUndefined();
  });

  it("holds the Discovery link with a neutral waiting titleKey and never mentions reviewing a learning profile", () => {
    const item = composeDiscoveryItem("awaiting_adult", null, false, "awaiting_guardian_approval");
    expect(item).toMatchObject({
      titleKey: "discoveryWaiting",
      itemState: "unavailable",
      href: null,
    });
    expect(item?.title).toBeUndefined();
    expect(item?.tutor).toBeUndefined();
    expect(JSON.stringify(item)).not.toContain("reviewing your learning profile");
  });

  it("emits no hard-coded English title when titleKey is set and carries subjectKey on subject items", () => {
    const composed = composeItems(
      { openSession: null, dueChecks: [], recentCompleted: [], unlocked: ["nova", "spark"] },
      new Map(),
      new Set(),
      "older",
      now,
    );
    for (const item of composed.items) {
      if (item.titleKey) {
        expect(item.title).toBeUndefined();
      }
    }
    const buildItem = composed.items.find((i) => i.id.startsWith("build:"));
    expect(buildItem).toBeTruthy();
    expect((buildItem as { subjectKey?: string }).subjectKey).toBe("math");
    expect(buildItem?.titleParams?.tutor).toBeUndefined();
  });
});
