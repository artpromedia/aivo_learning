import { describe, expect, it } from "vitest";
import { composeItems } from "../composer";
import type { ResolvedDiscoveryForToday } from "../discoveryReadiness";

const now = new Date("2026-08-27T12:00:00.000Z");

function composeDiscoveryItem(
  status: ResolvedDiscoveryForToday["projection"]["status"],
  sessionId: string | null,
  launchAllowed: boolean,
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
        blockerCode: null,
      },
    },
  ).items.find((item) => item.target.kind === "discovery");
}

describe("Discovery plan item", () => {
  it("starts Discovery on the learner baseline route", () => {
    expect(composeDiscoveryItem("learner_ready", null, true)).toMatchObject({
      title: "Start Discovery",
      href: "/learner/baseline",
    });
  });

  it("continues a paused Discovery run through the same learner baseline route", () => {
    expect(composeDiscoveryItem("paused_resumable", "paused-session", true)).toMatchObject({
      title: "Continue Discovery",
      href: "/learner/baseline",
    });
  });

  it("holds the Discovery link when learner launch is unavailable", () => {
    expect(composeDiscoveryItem("awaiting_adult", null, false)).toMatchObject({ href: null });
  });
});
