import { describe, expect, it } from "vitest";
import { matchesPlanOperation, validPlanOperation, withinOriginalCivilDay } from "../operations";

describe("Today operation binding", () => {
  const operation = { planId: "plan", itemId: "item", clientOpId: "command", eventType: "chosen" as const, choiceId: "nova" };
  const event = { learnerId: "learner", planId: "plan", itemId: "item", eventType: "chosen", payload: { choiceId: "nova" } };
  it("replays only the exact learner/plan/item/event/payload binding", () => {
    expect(matchesPlanOperation(event, "learner", operation)).toBe(true);
    for (const field of ["learnerId", "planId", "itemId", "eventType"]) expect(matchesPlanOperation({ ...event, [field]: "other" }, "learner", operation)).toBe(false);
    expect(matchesPlanOperation({ ...event, payload: { choiceId: "sage" } }, "learner", operation)).toBe(false);
    expect(matchesPlanOperation({ ...event, payload: null }, "learner", operation)).toBe(false);
    expect(validPlanOperation({ ...operation, clientOpId: "x".repeat(201) })).toBe(false);
  });
  it("uses the saved 23-hour DST day, not a device timezone or 24-hour guess", () => {
    const context = { start: "2026-03-08T05:00:00Z", end: "2026-03-09T04:00:00Z" };
    expect(withinOriginalCivilDay(context, new Date("2026-03-09T03:59:59Z"))).toBe(true);
    expect(withinOriginalCivilDay(context, new Date(context.end))).toBe(false);
    expect(withinOriginalCivilDay(context, new Date("2026-03-08T04:59:59Z"))).toBe(false);
    expect(withinOriginalCivilDay({}, new Date(context.start))).toBe(false);
  });
});
