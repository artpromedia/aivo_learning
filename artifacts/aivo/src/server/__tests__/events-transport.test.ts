/**
 * P4 — distributed event transport. Verifies that publish() mirrors to the transport (cross-instance
 * fan-out) while keeping event_log + local dispatch intact, that the consumer-side bridge dispatches
 * incoming transport events into local subscribers (no loop, de-duped), and the codec round-trips.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createTestDb } from "../db/client";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import {
  publish,
  subscribe,
  setTransport,
  bridgeFromTransport,
  _resetSubscribers,
} from "../events/bus";
import {
  createInMemoryTransport,
  subjectFor,
  encodeEvent,
  decodeEvent,
} from "../events/transport";
import { EVENTS, type AivoEvent } from "../events/types";

afterEach(() => {
  setTransport(null);
  _resetSubscribers();
});

describe("event transport", () => {
  it("codec round-trips an event (Date preserved)", () => {
    const event: AivoEvent = {
      id: "evt-1",
      type: EVENTS.MASTERY_UPDATED,
      tenantId: T,
      subjectId: "liam",
      source: "test",
      payload: { learnerId: "liam", subject: "Math", skill: "add", before: 1, after: 2 },
      occurredAt: new Date("2026-01-02T03:04:05.000Z"),
    };
    const back = decodeEvent(encodeEvent(event));
    expect(back).toEqual(event);
    expect(back.occurredAt instanceof Date).toBe(true);
  });

  it("publish() mirrors to the transport AND dispatches locally", async () => {
    const db = await createTestDb();
    const transport = createInMemoryTransport();
    setTransport(transport);

    const seenLocal: string[] = [];
    subscribe(EVENTS.PROBE_RECORDED, (_db, e) => {
      seenLocal.push(e.subjectId);
    });

    const event = await publish(db, {
      type: EVENTS.PROBE_RECORDED,
      tenantId: T,
      subjectId: "liam",
      source: "test",
      payload: { learnerId: "liam", seriesId: "s1", subject: "Reading", score: 80, week: 3 },
    });

    // local dispatch happened
    expect(seenLocal).toEqual(["liam"]);
    // mirrored to transport on the right subject, with a faithful payload
    expect(transport.published).toHaveLength(1);
    expect(transport.published[0].subject).toBe(subjectFor(EVENTS.PROBE_RECORDED));
    const decoded = decodeEvent(transport.published[0].data);
    expect(decoded.id).toBe(event.id);
    expect(decoded.payload).toMatchObject({ seriesId: "s1", score: 80 });
  });

  it("with no transport, publish() still persists + dispatches (default behaviour unchanged)", async () => {
    const db = await createTestDb();
    let calls = 0;
    subscribe(EVENTS.LESSON_PUBLISHED, () => {
      calls += 1;
    });
    const event = await publish(db, {
      type: EVENTS.LESSON_PUBLISHED,
      tenantId: T,
      payload: { lessonId: "l1" },
    });
    expect(event.id).toBeTruthy();
    expect(calls).toBe(1);
  });

  it("bridge dispatches transport events to local subscribers, de-duped, with no re-publish", async () => {
    const db = await createTestDb();
    const transport = createInMemoryTransport();
    setTransport(transport);

    const received: string[] = [];
    subscribe(EVENTS.SURFACE_SUBMITTED, (_db, e) => {
      received.push(e.id);
    });
    await bridgeFromTransport(db, transport);

    // Simulate an event arriving from ANOTHER instance.
    const incoming: AivoEvent = {
      id: "remote-1",
      type: EVENTS.SURFACE_SUBMITTED,
      tenantId: T,
      subjectId: "liam",
      source: "other-instance",
      payload: { surface: "ink" },
      occurredAt: new Date(),
    };
    await transport.publish(subjectFor(EVENTS.SURFACE_SUBMITTED), encodeEvent(incoming));
    // Same id delivered again (at-least-once) must NOT double-dispatch.
    await transport.publish(subjectFor(EVENTS.SURFACE_SUBMITTED), encodeEvent(incoming));

    expect(received).toEqual(["remote-1"]);
    // The bridge must not echo received events back onto the transport (no loop).
    expect(transport.published).toHaveLength(2); // only the two we injected
  });
});
