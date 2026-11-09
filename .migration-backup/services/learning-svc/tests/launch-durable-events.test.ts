import { test } from "node:test";
import assert from "node:assert/strict";
import { publishDurableEvent } from "../src/services/durable-events.js";

test("mandatory publish requires a persisted PubAck and stable message id", async () => {
  const prior = process.env.NATS_URL;
  process.env.NATS_URL = "nats://test-only";
  let closed = 0;
  let captured: any;
  const connect = async () => ({
    jetstream: () => ({ publish: async (...args: any[]) => { captured = args; return { stream: "AIVO_EVENTS", seq: 42 }; } }),
    close: async () => { closed++; },
  });
  try {
    await publishDurableEvent("lesson.source_served", { id: "opaque" }, "same-operation", connect as any);
    assert.equal(captured[2].msgID, "same-operation");
    assert.equal(closed, 1);
    await assert.rejects(publishDurableEvent("lesson.source_served", {}, "same-operation", (async () => ({ jetstream: () => ({ publish: async () => { throw new Error("ack_lost"); } }), close: async () => { closed++; } })) as any), /ack_lost/);
    assert.equal(closed, 2);
    await assert.rejects(publishDurableEvent("lesson.source_served", {}, "same-operation", (async () => ({ jetstream: () => ({ publish: async () => ({}) }), close: async () => {} })) as any), /ack_invalid/);
    delete process.env.NATS_URL;
    await assert.rejects(publishDurableEvent("lesson.source_served", {}, "same-operation", connect as any), /unconfigured/);
  } finally { if (prior === undefined) delete process.env.NATS_URL; else process.env.NATS_URL = prior; }
});
