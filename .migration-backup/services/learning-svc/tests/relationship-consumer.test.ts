/**
 * Consumer side of the care-team revocation fan-out. A `learner_relationship.*`
 * event from family-svc must drop the affected user's live channels for the
 * affected learner (here the parent co-view SSE), immediately — while leaving
 * that user's channels for OTHER learners untouched. Reactivation is a no-op.
 *
 * In-process bus; no DB required.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { getRealtimeBus, _resetRealtimeBusForTest } from "../src/realtime/bus.js";
import {
  registerLiveChannel,
  subscribeRelationshipRevocations,
  dropLiveChannelsForUser,
  _resetRelationshipRegistryForTest,
} from "../src/realtime/relationship-consumer.js";

const tick = () => new Promise((r) => setImmediate(r));

describe("learning-svc relationship revocation consumer (in-process)", () => {
  before(async () => {
    delete process.env.NATS_URL;
    await _resetRealtimeBusForTest();
    _resetRelationshipRegistryForTest();
  });
  after(async () => {
    await _resetRealtimeBusForTest();
    _resetRelationshipRegistryForTest();
  });

  it("revoked drops the matching learner's channel but spares the member's other learners", async () => {
    const bus = await getRealtimeBus();
    const off = await subscribeRelationshipRevocations(bus);
    let droppedA = false;
    let droppedB = false;
    registerLiveChannel("user-1", "learner-A", () => {
      droppedA = true;
    });
    registerLiveChannel("user-1", "learner-B", () => {
      droppedB = true;
    });

    await bus.publish("learner_relationship.revoked", {
      kind: "revoked",
      userId: "user-1",
      learnerId: "learner-A",
      memberId: "m1",
      role: "caregiver",
      reason: "parent_removed",
      tenantId: "t1",
      at: "2026-01-01T00:00:00.000Z",
    });
    await tick();

    assert.equal(droppedA, true, "channel for the revoked learner is dropped");
    assert.equal(droppedB, false, "the member's other-learner channel survives");
    await off();
  });

  it("suspended drops live access; reactivated does not", async () => {
    const bus = await getRealtimeBus();
    const off = await subscribeRelationshipRevocations(bus);

    let suspendedDrop = false;
    registerLiveChannel("user-2", "learner-9", () => {
      suspendedDrop = true;
    });
    await bus.publish("learner_relationship.suspended", {
      userId: "user-2",
      learnerId: "learner-9",
      kind: "suspended",
    });
    await tick();
    assert.equal(suspendedDrop, true, "suspension drops the live channel");

    let reactDrop = false;
    registerLiveChannel("user-3", "learner-9", () => {
      reactDrop = true;
    });
    await bus.publish("learner_relationship.reactivated", {
      userId: "user-3",
      learnerId: "learner-9",
      kind: "reactivated",
    });
    await tick();
    assert.equal(reactDrop, false, "reactivation does not drop channels");
    await off();
  });

  it("unregister prevents a later drop", () => {
    let dropped = false;
    const unregister = registerLiveChannel("user-4", null, () => {
      dropped = true;
    });
    unregister();
    assert.equal(dropLiveChannelsForUser("user-4"), 0);
    assert.equal(dropped, false);
  });
});
