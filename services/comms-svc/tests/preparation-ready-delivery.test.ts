import test from "node:test";
import assert from "node:assert/strict";
import { deliverPreparationNotices } from "../src/routes/baseline-readiness-notifications.js";
import { resolveNotificationDestination } from "../src/lib/notification-destination.js";
const uid = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const event = {
  tenantId: uid(1),
  learnerId: uid(2),
  kind: "ready" as const,
  eventKey: "event-1",
  scope: {
    tenantId: uid(1),
    learnerId: uid(2),
    cycleId: uid(3),
    source: "district",
  },
};
const staff = {
  userId: uid(4),
  kind: "coordinator" as const,
  link: "/discovery-preparation/" + uid(2) + "?source=district",
  guardianEmail: false,
};
const slp = {
  userId: uid(5),
  kind: "respondent" as const,
  link: "/assessment-request/" + "A".repeat(43),
  guardianEmail: false,
};
const learner = {
  userId: uid(6),
  kind: "learner" as const,
  link: "/discovery-preparation/" + uid(6) + "?source=district",
  guardianEmail: false,
};
test("recipient who lost access after initial enumeration receives no in-app, push or email", async () => {
  let reads = 0;
  const sent: string[] = [];
  await deliverPreparationNotices(
    event,
    async () => (++reads === 1 ? [staff, slp, learner] : [staff, learner]),
    async (a, msg) => {
      sent.push(a.userId);
      assert(!msg.body.includes("counted"));
    },
    async () => {
      throw Error("School email disallowed");
    },
  );
  assert.deepEqual(sent, [staff.userId, learner.userId]);
  assert(reads >= 4);
});
test("neutral legacy notices never target a professional using a parent link or cross-sponsor account", async () => {
  const sent: string[] = [],
    parent = {
      ...staff,
      link: "/parent/learners/" + uid(2) + "/readiness",
      guardianEmail: true,
    };
  await deliverPreparationNotices(
    { ...event, scope: undefined },
    async () => [slp, staff, parent, { ...learner, link: "/learner/baseline" }],
    async (a) => {
      sent.push(a.userId);
    },
    async (a) => {
      assert.equal(a.userId, parent.userId);
    },
  );
  assert.deepEqual(sent, [parent.userId, learner.userId]);
});
test("a wrong source or malformed private destination fails closed, and repeated recipients get one delivery", async () => {
  const sent: string[] = [];
  await deliverPreparationNotices(
    event,
    async () => [
      { ...staff, link: staff.link.replace("district", "family") },
      { ...slp, link: "/parent/learners/" + uid(2) + "/readiness" },
      slp,
      slp,
    ],
    async (a) => {
      sent.push(a.userId);
    },
  );
  assert.deepEqual(sent, [slp.userId]);
});
test("unavailable authority is retryable, without notifications", async () => {
  await assert.rejects(
    () =>
      deliverPreparationNotices(
        event,
        async () => {
          throw Error("unavailable");
        },
        async () => {
          throw Error("should not deliver");
        },
      ),
    /unavailable/,
  );
});

test("inbox rows restore the scoped learner or the private receipt after deduplication", () => {
  for (const member of [staff, slp, learner]) {
    const sep = member.link.includes("?") ? "&" : "?";
    const row = resolveNotificationDestination({
      learnerId: null,
      link: member.link + sep + "evt=bookkeeping",
    });
    assert.equal(row.path, member.link);
    assert.equal(
      row.kind,
      member.kind === "respondent" ? "assessment_request" : "learner",
    );
  }
  for (const link of [
    staff.link + "&source=family",
    slp.link + "?source=family",
    staff.link + "#section",
  ]) {
    assert.equal(
      resolveNotificationDestination({ learnerId: null, link }).path,
      null,
    );
  }
  assert.equal(
    resolveNotificationDestination({ learnerId: uid(9), link: staff.link })
      .path,
    null,
  );
});
