import { describe, expect, it } from "vitest";
import { availableIncidentActions } from "../actions";
import type { CorrectionStatus } from "@/lib/platform-api/corrections";

describe("availableIncidentActions", () => {
  it.each([
    ["identified", ["preview", "quarantine", "cancel"]],
    ["impact_previewed", ["preview", "quarantine", "adjudicate", "cancel"]],
    ["quarantined", ["adjudicate", "cancel"]],
    ["correcting", ["recompute", "cancel"]],
    ["recomputing", ["adjudicate", "recompute", "reconcile"]],
    ["reconciling", ["recompute", "reconcile", "close"]],
    ["closed", []],
    ["cancelled", []],
  ] as const)("mirrors server transitions from %s", (status, expected) => {
    expect(availableIncidentActions(status as CorrectionStatus)).toEqual(
      expected,
    );
  });
});
