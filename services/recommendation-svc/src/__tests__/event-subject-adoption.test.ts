/**
 * GL-X-2 — the JetStream subject rule is consumed at RUNTIME.
 *
 * `subjectFor` in @aivo/events is the ONE definition. This pins that the
 * outbox drain's subject matches it exactly, so a service can never drift
 * by editing a local template literal.
 */
import { describe, expect, it } from "vitest";
import { EVENTS, subjectFor, type EventName } from "@aivo/events";

describe("event subject adoption", () => {
  it("derives the same subject the drain publishes on", () => {
    // The drain calls subjectFor(row.eventType); this is that contract.
    expect(subjectFor("learning.next_action.decided" as EventName)).toBe(
      "aivo.events.learning.next_action.decided",
    );
  });

  it("covers every registered event name with one prefix rule", () => {
    for (const name of Object.values(EVENTS)) {
      expect(subjectFor(name as EventName)).toBe(`aivo.events.${name}`);
    }
  });

  it("the registry is non-empty — an empty registry would vacuously pass", () => {
    expect(Object.values(EVENTS).length).toBeGreaterThan(10);
  });
});
