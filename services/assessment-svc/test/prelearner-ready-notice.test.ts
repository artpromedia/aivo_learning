import test from "node:test";
import assert from "node:assert/strict";
import type { Board, RequestRow } from "@aivo/prelearner/domain";
import {
  selectScopedReadyRecipients,
  legacyReadyRecipients,
} from "../src/services/prelearner-ready-event.js";
const s = {
  tenantId: "tenant",
  learnerId: "child",
  source: "district" as const,
  cycleId: "school",
};
const make = (
  id: string,
  role: RequestRow["role"],
  self = false,
): RequestRow => {
  const r = {
    ...s,
    respondentId: id,
    role,
    requestId: id + "-request",
    revision: 1,
  };
  return {
    ...r,
    person: { id, name: id, role },
    self,
    status: "submitted",
    linkVersion: 1,
    accessLost: false,
    events: [],
    receipt: {
      ...r,
      canonical: "committed",
      instrumentVersion: "v1",
      submissionId: id,
      consentedAt: "2026-01-01T12:00:00Z",
      submittedAt: "2026-01-02T12:00:00Z",
    },
  };
};
const board = (): Board => ({
  ...s,
  coordinatorId: "teacher",
  learnerName: "Fictional",
  ageBand: "elementary",
  sourceName: "School",
  collectionAuthorized: true,
  started: false,
  version: 2,
  eligible: [],
  requests: [
    make("teacher", "teacher", true),
    make("slp", "therapist"),
    make("aide", "support"),
    make("former", "therapist"),
  ],
});
test("school ready includes only the live teacher, current responders from this collection and this learner", async () => {
  const b = board();
  b.requests[2]!.accessLost = true;
  const issued: string[] = [];
  const hits = await selectScopedReadyRecipients(
    b,
    "learner-user",
    async (r) => r.respondentId !== "former",
    async (r) => {
      issued.push(r.respondentId);
      return "/assessment-request/" + r.respondentId;
    },
  );
  assert.deepEqual(
    hits.map((x) => x.userId),
    ["teacher", "slp", "learner-user"],
  );
  assert.deepEqual(issued, ["slp"]);
  assert.equal(hits[0]?.link, "/discovery-preparation/child?source=district");
  assert.equal(
    hits[2]?.link,
    "/discovery-preparation/learner-user?source=district",
  );
  assert(!hits.some((x) => x.guardianEmail));
});
test("unauthorized collections, revoked teacher, started runs and another sponsor's receipt yield no scoped notices", async () => {
  for (const mode of [
    "consent",
    "teacher",
    "started",
    "other-source",
    "sibling",
  ]) {
    const b = board();
    if (mode === "consent") b.collectionAuthorized = false;
    if (mode === "started") b.started = true;
    if (mode === "other-source") b.requests[1]!.receipt!.source = "family";
    if (mode === "sibling") b.requests[1]!.receipt!.learnerId = "other";
    assert.deepEqual(
      await selectScopedReadyRecipients(
        b,
        "learner",
        async (r) => !(mode === "teacher" && r.self),
        async () => "unused",
      ),
      [],
      mode,
    );
  }
});
test("an outstanding contribution keeps the ready notification silent, including the learner's card", async () => {
  const b = board();
  b.requests[1]!.status = "draft";
  assert.deepEqual(
    await selectScopedReadyRecipients(
      b,
      "learner",
      async () => true,
      async () => "unused",
    ),
    [],
  );
});
test("unscoped legacy events keep authorized family and child notices separate; a school learner does not require a parent account", () => {
  const c = {
    id: "learner-id",
    userId: "learner-account",
    parentId: "guardian",
  };
  assert.deepEqual(legacyReadyRecipients(c, "ready", false, []), []);
  assert.deepEqual(
    legacyReadyRecipients(c, "ready", true, []).map((r) => r.userId),
    ["guardian", "learner-account"],
  );
  assert.deepEqual(
    legacyReadyRecipients({ ...c, parentId: null }, "ready", true, []).map(
      (r) => r.userId,
    ),
    ["learner-account"],
  );
  assert.deepEqual(legacyReadyRecipients(c, "needs_decision", false, []), []);
});
