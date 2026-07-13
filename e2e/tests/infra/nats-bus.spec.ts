import { test, expect } from "@playwright/test";

/**
 * Real-NATS integration for the per-service realtime bus (gap A of the
 * blocking-evidence assessment). Every committed bus test pins the IN-PROCESS
 * fallback (`delete process.env.NATS_URL`), so until now no blocking CI ever
 * proved the NATS branch actually connects, publishes, and delivers.
 *
 * This spec imports the ACTUAL bus sources (family-svc and comms-svc — each
 * service owns its own copy + its own `nats` dependency) and, against a real
 * broker, proves:
 *   - `getRealtimeBus()` selects the NATS backend when NATS_URL is set
 *     (`backend === "nats"`, NOT the silent in-process fallback);
 *   - a payload published on family-svc's bus is delivered to a subscriber on
 *     comms-svc's bus — two independent NATS connections, so delivery can only
 *     have happened THROUGH the broker (this is the cross-service event path:
 *     family-svc publishes caregiver.observation.created, other services react);
 *   - subject isolation holds (no cross-subject bleed).
 *
 * Gated on E2E_INFRA=1; the blocking `infra-integration` job in ci.yml boots
 * the compose harness's JetStream NATS (docker-compose.e2e.yml) and sets the gate.
 */
const INFRA = process.env.E2E_INFRA === "1";

test.describe("real NATS: cross-service realtime bus (family-svc → comms-svc)", () => {
  test.skip(!INFRA, "real-infra only — set E2E_INFRA=1 with NATS_URL pointing at a live NATS");

  test.afterAll(async () => {
    const family = await import("../../../services/family-svc/src/realtime/bus");
    const comms = await import("../../../services/comms-svc/src/realtime/bus");
    await family._resetRealtimeBusForTest();
    await comms._resetRealtimeBusForTest();
  });

  test("both service buses select the real NATS backend (no in-process fallback)", async () => {
    expect(process.env.NATS_URL, "NATS_URL must be set for this suite").toBeTruthy();
    const family = await import("../../../services/family-svc/src/realtime/bus");
    const comms = await import("../../../services/comms-svc/src/realtime/bus");
    const familyBus = await family.getRealtimeBus();
    const commsBus = await comms.getRealtimeBus();
    // The bus degrades to an EventEmitter when the connection fails — that
    // fallback must NOT be what this gate certifies.
    expect(familyBus.backend).toBe("nats");
    expect(commsBus.backend).toBe("nats");
  });

  test("a publish on family-svc's connection is delivered through the broker to comms-svc's connection", async () => {
    const family = await import("../../../services/family-svc/src/realtime/bus");
    const comms = await import("../../../services/comms-svc/src/realtime/bus");
    const familyBus = await family.getRealtimeBus();
    const commsBus = await comms.getRealtimeBus();

    const subject = `e2e.infra.observation.${Date.now()}`;
    const otherSubject = `${subject}.other`;
    const seen: unknown[] = [];
    const seenOther: unknown[] = [];
    let resolveDelivery!: () => void;
    const delivered = new Promise<void>((r) => (resolveDelivery = r));

    const off = await commsBus.subscribe(subject, (payload) => {
      seen.push(payload);
      resolveDelivery();
    });
    const offOther = await commsBus.subscribe(otherSubject, (payload) => seenOther.push(payload));

    // NATS subscription interest propagates asynchronously; without a flush a
    // publish can race the subscription. Both buses are core-NATS
    // (at-most-once), so give interest a moment to register on the server.
    await new Promise((r) => setTimeout(r, 250));

    const payload = { type: "caregiver.observation.created", learnerId: "learner-e2e", n: 42 };
    await familyBus.publish(subject, payload);

    await Promise.race([
      delivered,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("no delivery within 10s — broker path is broken")), 10_000),
      ),
    ]);

    expect(seen).toEqual([payload]);
    // Subject isolation: nothing leaked onto the sibling subject.
    expect(seenOther).toEqual([]);
    await off();
    await offOther();
  });
});
