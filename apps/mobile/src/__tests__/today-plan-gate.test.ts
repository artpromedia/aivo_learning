import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlanServable, planCtaKey, planStatusKey } from "../lib/todayPlan.ts";

/**
 * Pure decision logic for the Today gate (MOBILE-PARITY-01, LEARNER-TODAY-01)
 * — mirrors apps/web/src/components/learner/today/TodayGate.tsx's
 * `planIsServable` inline check, factored out here so it is directly
 * testable by the plain Node runner (jest is reserved for rendered
 * component behavior; see today-gate.test.tsx / today-plan-card.test.tsx).
 */

const baseItem = {
  id: "i1",
  kind: "build" as const,
  tutor: { id: "sage", name: "Sage", emoji: "🦉", color: "#000", tint: "#eee", subjectLabel: "" },
  estMinutes: 5,
  modes: [],
  required: false,
  itemState: "ready" as const,
  whyThis: null,
  href: "/learner/stage/sage",
};

function envelope(state: "live" | "partial" | "degraded" | "unavailable" | "not-run", items: unknown[]) {
  return {
    state,
    data:
      state === "unavailable"
        ? null
        : {
            greetingName: "",
            ageBand: "older" as const,
            estMinutesTotal: 10,
            items,
            planId: "p1",
            sourceState: state,
          },
  };
}

test("null envelope is not servable", () => {
  assert.equal(isPlanServable(null), false);
});

test("unavailable envelope (no data) is not servable", () => {
  assert.equal(isPlanServable(envelope("unavailable", [])), false);
});

test("live envelope with zero items is not servable (never a blank plan)", () => {
  assert.equal(isPlanServable(envelope("live", [])), false);
});

test("live envelope with items is servable", () => {
  assert.equal(isPlanServable(envelope("live", [baseItem])), true);
});

test("partial and degraded envelopes with items are servable (honest fallback banners, not a hard fail)", () => {
  assert.equal(isPlanServable(envelope("partial", [baseItem])), true);
  assert.equal(isPlanServable(envelope("degraded", [baseItem])), true);
});

test("not-run envelope with items is NOT servable — only live/partial/degraded qualify", () => {
  assert.equal(isPlanServable(envelope("not-run", [baseItem])), false);
});

test("live response omitting items or carrying malformed items returns false instead of throwing TypeError (R18)", () => {
  assert.equal(isPlanServable(undefined), false);
  assert.equal(isPlanServable({ state: "live", data: {} } as never), false);
  assert.equal(isPlanServable({ state: "live", data: { items: undefined } } as never), false);
  assert.equal(isPlanServable({ state: "live", data: { items: null } } as never), false);
  assert.equal(isPlanServable({ state: "live", data: { items: "not-a-list" } } as never), false);
  assert.equal(isPlanServable({ state: "live", data: { items: {} } } as never), false);
  assert.equal(isPlanServable({ state: "partial", data: { items: [null] } } as never), false);
  assert.equal(isPlanServable({ state: "degraded", data: { items: ["bad"] } } as never), false);
});

test("planStatusKey: completed always wins, regardless of kind/required", () => {
  assert.equal(planStatusKey({ ...baseItem, itemState: "completed", required: true, kind: "review" }), "done");
});

test("planStatusKey: unavailable renders 'preparing', never an error state", () => {
  assert.equal(planStatusKey({ ...baseItem, itemState: "unavailable" }), "preparing");
});

test("planStatusKey: required work is called out before kind-based status", () => {
  assert.equal(planStatusKey({ ...baseItem, required: true, kind: "review" }), "required");
});

test("planStatusKey: kind-based fallbacks (review/choice/resume/start)", () => {
  assert.equal(planStatusKey({ ...baseItem, kind: "review" }), "review");
  assert.equal(planStatusKey({ ...baseItem, kind: "choice" }), "flexible");
  assert.equal(planStatusKey({ ...baseItem, kind: "resume" }), "resume");
  assert.equal(planStatusKey({ ...baseItem, kind: "build" }), "start");
});

test("planCtaKey: completed → revisit, choice → choose, resume → resume, else start", () => {
  assert.equal(planCtaKey({ ...baseItem, itemState: "completed" }), "revisit");
  assert.equal(planCtaKey({ ...baseItem, kind: "choice" }), "choose");
  assert.equal(planCtaKey({ ...baseItem, kind: "resume" }), "resume");
  assert.equal(planCtaKey({ ...baseItem, kind: "build" }), "start");
});
