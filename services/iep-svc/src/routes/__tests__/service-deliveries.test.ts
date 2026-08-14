process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

async function createPrescription(app: TestStack["app"], token: string, versionId: string, providerId: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/service-prescriptions`,
    headers: { authorization: `Bearer ${token}` },
    payload: {
      serviceType: "occupational_therapy",
      category: "related_service",
      providerRole: "occupational_therapist",
      providerId,
      frequencyCount: 2,
      frequencyPeriod: "weekly",
      sessionMinutes: 30,
      location: "gym",
      groupSize: "individual",
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 300 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    },
  });
  if (res.statusCode !== 201) throw new Error(`createPrescription failed: ${res.body}`);
  return res.json().id as string;
}

describe("service-delivery routes", () => {
  it("lets the assigned provider log their own session, forces makeupRequired on provider-cancelled, is idempotent on sourceEventId, and denies an unrelated actor", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);
    const prescriptionId = await createPrescription(app, identity.caseManager.token, versionId, identity.provider.id);

    const sourceEventId = `test-delivery-${crypto.randomUUID()}`;
    const first = await app.inject({
      method: "POST",
      url: "/api/iep/service-deliveries",
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: {
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date().toISOString(),
        outcome: "delivered",
        deliveredMinutes: 30,
        learnerAttended: true,
        providerAttended: true,
        sourceEventId,
      },
    });
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json().providerId).toBe(identity.provider.id);
    expect(first.json().makeupRequired).toBe(false);
    const deliveryId = first.json().id as string;

    // Idempotent replay: identical sourceEventId returns the SAME row, 200
    // (not a duplicate 201).
    const replay = await app.inject({
      method: "POST",
      url: "/api/iep/service-deliveries",
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: {
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date().toISOString(),
        outcome: "delivered",
        deliveredMinutes: 30,
        learnerAttended: true,
        providerAttended: true,
        sourceEventId,
      },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().id).toBe(deliveryId);

    // Provider-cancelled ⇒ makeupRequired is forced true SERVER-SIDE even
    // when the caller explicitly sends false.
    const cancelledSourceEventId = `test-delivery-cancelled-${crypto.randomUUID()}`;
    const cancelled = await app.inject({
      method: "POST",
      url: "/api/iep/service-deliveries",
      headers: { authorization: `Bearer ${identity.provider.token}` },
      payload: {
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        outcome: "missed_provider_cancelled",
        deliveredMinutes: 0,
        learnerAttended: false,
        providerAttended: false,
        cancellationReason: "Provider was out sick.",
        makeupRequired: false,
        sourceEventId: cancelledSourceEventId,
      },
    });
    expect(cancelled.statusCode, cancelled.body).toBe(201);
    expect(cancelled.json().makeupRequired, "server must force makeupRequired=true on missed_provider_cancelled regardless of client input").toBe(true);

    // Supervising staff (case manager) may log a session on behalf of the
    // assigned provider — providerId still records the actual provider.
    const staffLogged = await app.inject({
      method: "POST",
      url: "/api/iep/service-deliveries",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        outcome: "delivered",
        deliveredMinutes: 30,
        learnerAttended: true,
        providerAttended: true,
        sourceEventId: `test-delivery-staff-${crypto.randomUUID()}`,
      },
    });
    expect(staffLogged.statusCode, staffLogged.body).toBe(201);
    expect(staffLogged.json().providerId).toBe(identity.provider.id);
    expect(staffLogged.json().supervisorId).toBe(identity.caseManager.id);

    // A guardian is neither the assigned provider nor supervising staff.
    const denied = await app.inject({
      method: "POST",
      url: "/api/iep/service-deliveries",
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: {
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date().toISOString(),
        outcome: "delivered",
        deliveredMinutes: 30,
        learnerAttended: true,
        providerAttended: true,
        sourceEventId: `test-delivery-denied-${crypto.randomUUID()}`,
      },
    });
    expect(denied.statusCode).toBe(403);

    const listed = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/service-deliveries`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(listed.statusCode).toBe(200);
    const ids = listed.json().map((r: { id: string }) => r.id);
    expect(ids).toContain(deliveryId);
    expect(ids).toContain(cancelled.json().id);
    expect(ids).toContain(staffLogged.json().id);
  }, 30_000);
});
