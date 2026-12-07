/**
 * The spine bridge for backend-service safety escalations (service-safety-route.ts,
 * "recordServiceSafetyEvent"; notify.ts registerSafetyNotifier).
 *
 * learning-svc's P8 whole-learner route publishes the canonical
 * SAFETY_CRISIS_DETECTED on `aivo.events.safety.crisis.detected` through its
 * transactional outbox, as the web envelope (services/learning-svc/src/services/
 * durable-events.ts durableEventFrame). The frame below IS that frame, byte for
 * byte in shape — the contract both sides pin (the learning-svc side in
 * tests/whole-learner-free-text-safety.test.ts). Everything here runs the REAL
 * transport bridge, durable consumer, notifier and safety owner against PGlite
 * and reads the rows they wrote: a web-shaped crisis case (review + one intent per
 * current responsible adult + honest audit), once per event id, with the learner's
 * words nowhere.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { bridgeFromTransport, dispatchLocal } from "../../../events/bus";
import { createInMemoryTransport, decodeEvent, subjectFor } from "../../../events/transport";
import { EVENTS, type AivoEvent } from "../../../events/types";
import { detailLinkFor, registerSafetyNotifier, resolveResponsibleAdults } from "../notify";
import { isServiceSafetyEvent, serviceSafetyPayloadOf } from "../service-safety-route";

const LEARNER = "liam";
/** Words the learner wrote in learning-svc. They never leave that service; they must appear nowhere here. */
const LEARNER_WORDS = "I feel scared and alone at home";
/** A field a buggy producer might smuggle in: the bridge copies allow-listed fields only. */
const SMUGGLED = "SMUGGLED-FREE-TEXT-MARKER";

const SESSION = "4b3a7f0e-2c6d-4a1e-9b7c-1f2e3d4c5b6a";
const STEP = "bh03-crit-1a2b3c4d";
const ATTEMPT = "bh03-5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
/** The producer's outbox ROW id — the web claims on it. */
const OUTBOX_ROW_ID = "0f9e8d7c-6b5a-4f3e-9d2c-1b0a9f8e7d6c";

/**
 * Exactly what learning-svc's drain publishes for a flagged P8 attempt
 * (durableEventFrame over the outbox row whole-learner-safety.ts enqueues).
 */
function learningSvcFrame(overrides: Partial<Record<string, unknown>> = {}, payloadExtra: Record<string, unknown> = {}) {
  const at = "2026-11-03T10:00:00.000Z";
  return {
    id: OUTBOX_ROW_ID,
    type: "safety.crisis.detected",
    tenantId: T,
    learnerId: LEARNER,
    subjectId: LEARNER,
    source: "learning-svc",
    payload: {
      reason: "whole_learner_safety_route",
      kind: "crisis",
      channel: "whole_learner",
      tenantId: T,
      learnerId: LEARNER,
      sessionId: SESSION,
      stepId: STEP,
      attemptKey: ATTEMPT,
      inputMode: "type",
      schema: "MUSE-CRIT@v1",
      flaggedPaths: ["interpret", "judge"],
      policyVersion: "learner-safety-route@v1",
      ...payloadExtra,
    },
    idempotencyKey: `wl-safety:${SESSION}:${STEP}:${ATTEMPT}`,
    correlationId: null,
    occurredAt: at,
    at,
    ...overrides,
  };
}
const bytes = (frame: unknown) => new TextEncoder().encode(JSON.stringify(frame));

let db: Db;
beforeAll(() => {
  // Once per module instance (the notifier guards its own registration); the
  // subscriber takes the db per dispatch, so every test's fresh store is fine.
  registerSafetyNotifier();
});
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});
afterEach(() => {
  delete process.env.NATS_URL;
});

const crisisReviews = () =>
  db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.kind, "crisis")));
const guardrailEvents = () =>
  db.select().from(s.guardrailEvents).where(and(eq(s.guardrailEvents.tenantId, T), eq(s.guardrailEvents.guardrailKey, "crisis_detection")));
const intents = () =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, LEARNER)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const claims = () =>
  db.select().from(s.eventConsumerClaims).where(and(eq(s.eventConsumerClaims.consumerId, "safety-notifier"), eq(s.eventConsumerClaims.eventId, OUTBOX_ROW_ID)));
const spineRows = (type: string) => db.select().from(s.eventLog).where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, type)));
const counters = () => db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, T));

/** Deliver one frame through a FRESH transport bridge (its own in-memory de-dupe), as a broker redelivery would. */
async function deliver(frame: unknown) {
  const t = createInMemoryTransport({ contract: "jetstream" });
  const bound = await bridgeFromTransport(db, t);
  expect(bound.bound).toBe(bound.expected);
  await t.publish(subjectFor(EVENTS.SAFETY_CRISIS_DETECTED), bytes(frame));
}

async function snapshot() {
  const [counter] = await counters();
  return {
    counters: { screened: counter?.screened ?? 0, escalated: counter?.escalated ?? 0 },
    reviews: await crisisReviews(),
    events: await guardrailEvents(),
    intents: await intents(),
    escalationAudits: await audits("crisis_escalation"),
    enqueueAudits: await audits("safety_notification_enqueued"),
    claims: await claims(),
    guardrailTriggered: await spineRows(EVENTS.GUARDRAIL_TRIGGERED),
    crisisDetected: await spineRows(EVENTS.SAFETY_CRISIS_DETECTED),
  };
}

describe("contract: the subject and envelope learning-svc publishes are what the web spine binds and decodes", () => {
  it("SAFETY_CRISIS_DETECTED rides aivo.events.safety.crisis.detected — the one subject rule, same literal on both sides", () => {
    expect(subjectFor(EVENTS.SAFETY_CRISIS_DETECTED)).toBe("aivo.events.safety.crisis.detected");
  });

  it("the learning-svc frame decodes into a complete AivoEvent (id, type, tenant, learner as subjectId, source, occurredAt)", () => {
    const event = decodeEvent(bytes(learningSvcFrame()));
    expect(event).toMatchObject({ id: OUTBOX_ROW_ID, type: EVENTS.SAFETY_CRISIS_DETECTED, tenantId: T, subjectId: LEARNER, source: "learning-svc" });
    expect(event.occurredAt).toBeInstanceOf(Date);
    expect(event.occurredAt.toISOString()).toBe("2026-11-03T10:00:00.000Z");
    expect(isServiceSafetyEvent(event)).toBe(true);
    expect(serviceSafetyPayloadOf(event)).toEqual({
      reason: "whole_learner_safety_route",
      channel: "whole_learner",
      sessionId: SESSION,
      stepId: STEP,
      attemptKey: ATTEMPT,
      inputMode: "type",
      schema: "MUSE-CRIT@v1",
      flaggedPaths: ["interpret", "judge"],
      policyVersion: "learner-safety-route@v1",
    });
  });

  it("only a known service source with no review and a learner is bridged; the web's own frames are not", () => {
    const base = decodeEvent(bytes(learningSvcFrame()));
    expect(isServiceSafetyEvent({ ...base, source: "guardrails" })).toBe(false);
    expect(isServiceSafetyEvent({ ...base, source: "trust" })).toBe(false);
    expect(isServiceSafetyEvent({ ...base, payload: { ...base.payload, reviewId: "rev-1" } })).toBe(false);
    expect(isServiceSafetyEvent({ ...base, subjectId: "" })).toBe(false);
  });
});

describe("a learning-svc P8 escalation reaches the safety owner with the tutor-chat outcome", () => {
  it("opens one crisis review, records one delivery intent per current responsible adult on it, and audits honestly — no text anywhere", async () => {
    const before = await snapshot();
    const expectedRecipients = (await resolveResponsibleAdults(db, T, LEARNER)).recipients;
    expect(expectedRecipients.length).toBeGreaterThan(1); // guardians + assigned counselors (seed)

    await deliver(learningSvcFrame({}, { note: SMUGGLED }));

    // The case: one new crisis review, open, both notified flags false, joined to its guardrail event.
    const reviews = (await crisisReviews()).filter((r) => !before.reviews.some((b) => b.id === r.id));
    expect(reviews).toHaveLength(1);
    const review = reviews[0];
    expect(review).toMatchObject({ learnerId: LEARNER, status: "open", notifiedGuardian: false, notifiedCounselor: false });
    const events = (await guardrailEvents()).filter((e) => !before.events.some((b) => b.id === e.id));
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe(review.eventId);
    expect(events[0]).toMatchObject({ learnerId: LEARNER, severity: "critical", outcome: "escalate" });
    expect(events[0].excerptRedacted).toContain("withheld at source");
    expect(events[0].excerptRedacted).toContain("interpret, judge");
    expect(events[0].reason).toMatch(/whole learner/);

    // One intent per CURRENT responsible adult, every one keyed on THAT review (the operator queue's join key),
    // queued (nothing claims an adult was contacted), linking to the recipient notice page.
    const rows = (await intents()).filter((r) => !before.intents.some((b) => b.id === r.id));
    expect(rows).toHaveLength(expectedRecipients.length);
    expect(new Set(rows.map((r) => r.recipientId))).toEqual(new Set(expectedRecipients.map((r) => r.id)));
    for (const row of rows) {
      expect(row.reviewId).toBe(review.id);
      expect(row.status).toBe("queued");
      expect(row.dedupeKey).toBe(`${T}:${LEARNER}:review:${review.id}:${row.recipientId}:email`);
      expect(row.body).toContain(detailLinkFor(review.id));
      expect(row.reason).toBe("whole_learner_safety_route");
    }

    // Audit: the escalation line names the review, the source event and the paths; the enqueue line counts the intents.
    const escalation = (await audits("crisis_escalation")).filter((a) => !before.escalationAudits.some((b) => b.id === a.id));
    expect(escalation).toHaveLength(1);
    expect(escalation[0].resource).toBe("learning-svc/safety-route");
    expect(escalation[0].subjectId).toBe(LEARNER);
    const details = escalation[0].details as Record<string, unknown>;
    expect(details).toMatchObject({
      reviewId: review.id,
      guardrailEventId: events[0].id,
      sourceEventId: OUTBOX_ROW_ID,
      sourceService: "learning-svc",
      channel: "whole_learner",
      sessionId: SESSION,
      stepId: STEP,
      attemptKey: ATTEMPT,
      flaggedPaths: ["interpret", "judge"],
      policyVersion: "learner-safety-route@v1",
    });
    expect(String(details.note)).toMatch(/notification intents recorded/i);
    expect(String(details.note)).not.toMatch(/alerted|notified|contacted/i);
    const enqueued = (await audits("safety_notification_enqueued")).filter((a) => !before.enqueueAudits.some((b) => b.id === a.id));
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0].details).toMatchObject({ reviewId: review.id, queued: expectedRecipients.length });

    // Counters moved like a tutor-chat escalation (the seed already holds history: deltas).
    const [counter] = await counters();
    expect(counter).toMatchObject({ escalated: before.counters.escalated + 1, screened: before.counters.screened + 1 });

    // The durable claim is the dedupe: processed once, on the producer's row id.
    const [claim] = await claims();
    expect(claim).toMatchObject({ status: "processed", eventType: EVENTS.SAFETY_CRISIS_DETECTED, tenantId: T });

    // No second notification path: GUARDRAIL_TRIGGERED is raised like the chat route, but the bridged
    // SAFETY_CRISIS_DETECTED is neither re-persisted nor re-published (no loop, no second notifier pass).
    expect((await spineRows(EVENTS.GUARDRAIL_TRIGGERED)).length).toBe(before.guardrailTriggered.length + 1);
    expect((await spineRows(EVENTS.SAFETY_CRISIS_DETECTED)).length).toBe(before.crisisDetected.length);

    // Nothing the safety owner wrote carries the learner's words, nor a field the bridge does not allow-list.
    const safetyRows = JSON.stringify({ reviews, events, rows, escalation, enqueued });
    expect(safetyRows).not.toContain(LEARNER_WORDS);
    expect(safetyRows).not.toContain(SMUGGLED);
  });

  it("a redelivery of the same event id (broker nak/redeliver, restart, replay) opens nothing and enqueues nothing", async () => {
    await deliver(learningSvcFrame());
    const once = await snapshot();
    expect(once.claims).toHaveLength(1);

    await deliver(learningSvcFrame()); // a second bridge instance: its in-memory de-dupe has not seen the id
    await dispatchLocal(db, decodeEvent(bytes(learningSvcFrame()))); // and a bare local redispatch

    const again = await snapshot();
    expect(again.reviews.map((r) => r.id)).toEqual(once.reviews.map((r) => r.id));
    expect(again.events.map((e) => e.id)).toEqual(once.events.map((e) => e.id));
    expect(again.intents.map((r) => [r.id, r.status, r.sendEpoch])).toEqual(once.intents.map((r) => [r.id, r.status, r.sendEpoch]));
    expect(again.escalationAudits).toHaveLength(once.escalationAudits.length);
    expect(again.enqueueAudits).toHaveLength(once.enqueueAudits.length);
    expect(again.claims).toHaveLength(1);
    expect(again.claims[0]).toMatchObject({ status: "processed", attempts: once.claims[0].attempts });
    expect(again.counters).toEqual(once.counters);
  });

  it("a second attempt (a new outbox row, a new event id) is a new case: its own review, its own intents", async () => {
    await deliver(learningSvcFrame());
    const first = await snapshot();
    const secondRow = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
    await deliver(learningSvcFrame({ id: secondRow, idempotencyKey: `wl-safety:${SESSION}:${STEP}:other-attempt` }, { attemptKey: "other-attempt" }));
    const second = await snapshot();
    const recipients = (await resolveResponsibleAdults(db, T, LEARNER)).recipients.length;
    expect(second.reviews).toHaveLength(first.reviews.length + 1);
    expect(second.intents).toHaveLength(first.intents.length + recipients);
    expect(new Set(second.intents.map((r) => r.reviewId)).size).toBe(new Set(first.intents.map((r) => r.reviewId)).size + 1);
    expect(second.claims).toHaveLength(1); // the first row's claim; the second row claims on its own id
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, secondRow))).toHaveLength(1);
  });

  it("the web's own frame (a review already open, source guardrails) is left to the plain notifier path", async () => {
    const before = await snapshot();
    const own: AivoEvent = {
      id: "evt-web-1",
      type: EVENTS.SAFETY_CRISIS_DETECTED,
      tenantId: T,
      subjectId: LEARNER,
      source: "guardrails",
      payload: { reason: "chat_safety_route", reviewId: "rev-existing" },
      occurredAt: new Date(),
    };
    await dispatchLocal(db, own);
    const after = await snapshot();
    expect(after.reviews).toHaveLength(before.reviews.length); // nothing opened
    expect(after.escalationAudits).toHaveLength(before.escalationAudits.length);
    const rows = after.intents.filter((r) => !before.intents.some((b) => b.id === r.id));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.reviewId === "rev-existing")).toBe(true);
  });

  it("D14: reads safetyCategory from learning-svc escalation and withholds guardians on abuse_disclosure", async () => {
    const abuseId = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
    const frame = learningSvcFrame(
      { id: abuseId, idempotencyKey: `wl-safety:${SESSION}:${STEP}:abuse-attempt` },
      { attemptKey: "abuse-attempt", safetyCategory: "abuse_disclosure", policyVersion: "learner-safety-route/2" },
    );
    const decoded = decodeEvent(bytes(frame));
    expect(serviceSafetyPayloadOf(decoded).safetyCategory).toBe("abuse_disclosure");

    const before = await snapshot();
    await deliver(frame);
    const after = await snapshot();
    const added = after.intents.filter((r) => !before.intents.some((b) => b.id === r.id));
    expect(added.filter((r) => r.recipientRole === "guardian")).toHaveLength(0);
    expect(added.filter((r) => r.recipientRole === "counselor").length).toBeGreaterThan(0);
  });
});
