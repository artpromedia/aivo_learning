import { test, expect } from "@playwright/test";

/**
 * Real-NATS/JetStream integration for the apps/web event transport (gap A of
 * the blocking-evidence assessment). The committed transport tests cover only
 * the pure surface (config derivation, durable naming, graceful fallback with
 * NOTHING listening); this spec connects the actual transport factories to a
 * real JetStream-enabled NATS and proves:
 *
 *   1. `createNatsTransport` (core NATS) round-trips an encoded AivoEvent
 *      broker → subscriber, through the real codec.
 *   2. `createNatsJetStreamTransport.publish` is genuinely durable: the
 *      awaited publish is server-acked and the event is PERSISTED in the
 *      stream — verified out-of-band via the NATS monitoring endpoint
 *      (`/jsz?streams=true`), not via any in-process shortcut.
 *
 * KNOWN GAP (found by this gate, left as a fixme below): the JetStream
 * DURABLE-SUBSCRIBE path in apps/web/src/server/events/transport.ts never
 * receives messages from a real broker — `jsm.consumers.add` omits
 * `deliver_subject`, creating a PULL consumer, and the subsequent
 * `opts.bind(stream, durable)` push subscription binds to it and is never
 * delivered to. Reproduced against nats:2.10 (nats client 2.29.3). Fixing it
 * requires an apps/web change (add deliver_subject to the consumer config, or
 * drop bind() so js.subscribe creates a push consumer), which is outside this
 * suite's ownership.
 *
 * The transport loads the `nats` client via a bare dynamic import that
 * resolves from apps/web — the ci.yml job installs it there first
 * (`pnpm --filter @aivo/web add nats@^2 --save-dev`, ephemeral, exactly like
 * .github/workflows/e2e-realinfra.yml). The spec uses an isolated
 * stream/subject namespace so it never touches the app's AIVO_EVENTS stream.
 *
 * Gated on E2E_INFRA=1; the blocking `infra-integration` job in ci.yml boots
 * the compose harness's JetStream NATS (docker-compose.e2e.yml `-js -m 8222`).
 */
const INFRA = process.env.E2E_INFRA === "1";
const MONITOR_URL = process.env.E2E_NATS_MONITOR_URL ?? "http://127.0.0.1:18222";

const sampleEvent = (runId: string) => ({
  id: `evt-${runId}`,
  type: "assessment.baseline.completed" as const,
  tenantId: "tenant-e2e",
  subjectId: "learner-e2e",
  source: "e2e-infra",
  payload: { score: 18, total: 20 },
  occurredAt: new Date("2026-07-13T00:00:00.000Z"),
});

test.describe("real NATS: apps/web event transport", () => {
  test.skip(!INFRA, "real-infra only — set E2E_INFRA=1 with NATS_URL pointing at a JetStream NATS");

  test("core-NATS transport round-trips an encoded AivoEvent through the broker", async () => {
    const { createNatsTransport, encodeEvent, decodeEvent, subjectFor } = await import(
      "../../../apps/web/src/server/events/transport"
    );
    const url = process.env.NATS_URL;
    expect(url, "NATS_URL must be set for this suite").toBeTruthy();

    const transport = await createNatsTransport(url!);
    expect(transport.name).toBe("nats");
    const runId = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const event = sampleEvent(runId);
    // Use the app's own subject mapping, namespaced per run to avoid bleed.
    const subject = `${subjectFor(event.type)}.e2e.${runId}`;

    const frames: Uint8Array[] = [];
    let resolveDelivery!: () => void;
    const delivered = new Promise<void>((r) => (resolveDelivery = r));
    try {
      await transport.subscribe(subject, async (data) => {
        frames.push(data);
        resolveDelivery();
      });
      // Let subscription interest propagate before publishing (core NATS is
      // fire-and-forget: a publish that races the subscribe is simply lost).
      await new Promise((r) => setTimeout(r, 250));
      await transport.publish(subject, encodeEvent(event as never));
      await Promise.race([
        delivered,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("no delivery within 10s — broker path is broken")), 10_000),
        ),
      ]);
      const decoded = decodeEvent(frames[0]);
      expect(decoded.id).toBe(event.id);
      expect(decoded.payload).toEqual({ score: 18, total: 20 });
      expect(decoded.occurredAt.toISOString()).toBe("2026-07-13T00:00:00.000Z");
    } finally {
      await transport.close();
    }
  });

  test("JetStream publish is server-acked and PERSISTED in the stream (verified via monitoring)", async ({
    request,
  }) => {
    const { createNatsJetStreamTransport, jetStreamConfigFromEnv, encodeEvent } = await import(
      "../../../apps/web/src/server/events/transport"
    );
    const url = process.env.NATS_URL;
    expect(url, "NATS_URL must be set for this suite").toBeTruthy();

    const runId = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const streamName = `E2E_INFRA_${runId}`;
    const config = jetStreamConfigFromEnv({
      NATS_JETSTREAM_STREAM: streamName,
      NATS_JETSTREAM_SUBJECTS: `e2e.infra.${runId}.>`,
      NATS_JETSTREAM_DURABLE_PREFIX: "e2e-infra",
      NATS_JETSTREAM_MAX_AGE_DAYS: "1",
    });
    const transport = await createNatsJetStreamTransport(url!, config);
    expect(transport.name).toBe("nats-jetstream");

    try {
      // js.publish awaits the JetStream server ack — a resolved promise means
      // the broker accepted AND persisted the message into the stream.
      await transport.publish(`e2e.infra.${runId}.baseline.completed`, encodeEvent(sampleEvent(runId) as never));
      await transport.publish(`e2e.infra.${runId}.baseline.completed`, encodeEvent(sampleEvent(`${runId}b`) as never));

      // Independent verification through the server's monitoring API: the
      // stream exists and holds exactly the two persisted events.
      const res = await request.get(`${MONITOR_URL}/jsz?streams=true`);
      expect(res.status()).toBe(200);
      const jsz = (await res.json()) as {
        account_details?: Array<{ stream_detail?: Array<{ name: string; state?: { messages?: number } }> }>;
      };
      const streams = (jsz.account_details ?? []).flatMap((a) => a.stream_detail ?? []);
      const stream = streams.find((s) => s.name === streamName);
      expect(stream, `stream ${streamName} must exist on the broker`).toBeTruthy();
      expect(stream?.state?.messages).toBe(2);
    } finally {
      await transport.close();
    }
  });

  test("JetStream durable subscribe replays persisted events (deliver_subject push consumer)", async () => {
    const { createNatsJetStreamTransport, jetStreamConfigFromEnv, encodeEvent, decodeEvent } =
      await import("../../../apps/web/src/server/events/transport");
    const url = process.env.NATS_URL;
    expect(url, "NATS_URL must be set for this suite").toBeTruthy();

    const runId = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const streamName = `E2E_INFRA_SUB_${runId}`;
    const subject = `e2e.infrasub.${runId}.baseline.completed`;
    const config = jetStreamConfigFromEnv({
      NATS_JETSTREAM_STREAM: streamName,
      NATS_JETSTREAM_SUBJECTS: `e2e.infrasub.${runId}.>`,
      NATS_JETSTREAM_DURABLE_PREFIX: "e2e-infra-sub",
      NATS_JETSTREAM_MAX_AGE_DAYS: "1",
    });

    // Publish FIRST, subscribe AFTER — deliver_policy "all" on the durable
    // consumer must replay what was persisted before the subscriber existed.
    // This is exactly the property the pull-consumer/push-bind bug broke.
    const publisher = await createNatsJetStreamTransport(url!, config);
    try {
      await publisher.publish(subject, encodeEvent(sampleEvent(runId) as never));
    } finally {
      await publisher.close();
    }

    const subscriber = await createNatsJetStreamTransport(url!, config);
    const frames: Uint8Array[] = [];
    let resolveDelivery!: () => void;
    const delivered = new Promise<void>((r) => (resolveDelivery = r));
    try {
      await subscriber.subscribe(subject, async (data) => {
        frames.push(data);
        resolveDelivery();
      });
      await Promise.race([
        delivered,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("durable consumer delivered nothing within 10s")),
            10_000,
          ),
        ),
      ]);
      const decoded = decodeEvent(frames[0]);
      expect(decoded.id).toBe(`evt-${runId}`);
      expect(decoded.payload).toEqual({ score: 18, total: 20 });
    } finally {
      await subscriber.close();
    }
  });
});
