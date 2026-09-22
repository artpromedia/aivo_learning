/**
 * C10 — the transport CONTRACT vs the CONNECTION (events/transport.ts + bus bridge).
 *
 * No broker runs in CI, so the `nats` client module is replaced by an in-process FAKE injected
 * through the loader seam (`createTransportFromEnv({ loadNats })`). The fake models exactly the
 * server behaviours the contract must survive: JetStream disabled while Core NATS answers, a
 * stream that cannot be ensured, a consumer that cannot be bound, and later disconnect /
 * reconnect on the status stream. A final describe runs the REAL client against a live server
 * and is gated on NATS_URL (skips cleanly here).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createInMemoryTransport,
  createNatsJetStreamTransport,
  createTransportFromEnv,
  getTransportState,
  getTransportStatus,
  markTransportBound,
  markTransportConnection,
  transportMeetsContract,
  transportReadiness,
  _resetTransportStatusForTests,
  type TransportConnectionEvent,
} from "./transport";
import { bridgeFromTransport, subscribe, _resetSubscribers } from "./bus";
import { EVENTS } from "./types";
import { createTestDb } from "../db/client";

/* ------------------------------------------------------------------------------------------ *
 * Fake `nats` module — the surface transport.ts touches, with switchable failure modes.
 * ------------------------------------------------------------------------------------------ */
interface FakeOptions {
  jetstreamEnabled: boolean;
  /** consumers.add rejects with this error code (10148 = name in use → tolerated). */
  consumerAddError?: { err_code: number; message: string } | Error;
  streamAddFails?: boolean;
  streamUpdateFails?: boolean;
}

function makeFakeNats(opts: FakeOptions) {
  const statusListeners: Array<(s: { type: string; data?: unknown }) => void> = [];
  const coreSubs = new Map<string, Array<(m: { data: Uint8Array }) => void>>();
  const jsSubs = new Map<string, Array<(m: { data: Uint8Array; ack(): void; nak(): void }) => void>>();
  const jsPublished: Array<{ subject: string }> = [];
  const corePublished: Array<{ subject: string }> = [];
  const acks: string[] = [];
  const naks: string[] = [];
  const streamsAdded: unknown[] = [];
  const consumersAdded: unknown[] = [];
  let closedResolve: (v: unknown) => void = () => undefined;
  const closedPromise = new Promise((r) => (closedResolve = r));

  function asyncIterOf<T>(push: (cb: (m: T) => void) => void): AsyncIterable<T> {
    const queue: T[] = [];
    let wake: (() => void) | null = null;
    push((m) => {
      queue.push(m);
      wake?.();
    });
    return {
      [Symbol.asyncIterator]() {
        return {
          async next(): Promise<IteratorResult<T>> {
            while (queue.length === 0) await new Promise<void>((r) => (wake = r));
            return { value: queue.shift() as T, done: false };
          },
        };
      },
    };
  }

  const nc = {
    publish(subject: string, data: Uint8Array) {
      corePublished.push({ subject });
      for (const h of coreSubs.get(subject) ?? []) h({ data });
    },
    subscribe(subject: string) {
      return asyncIterOf<{ data: Uint8Array }>((cb) => {
        const list = coreSubs.get(subject) ?? [];
        list.push(cb);
        coreSubs.set(subject, list);
      });
    },
    async drain() {
      closedResolve(undefined);
    },
    status() {
      return asyncIterOf<{ type: string; data?: unknown }>((cb) => statusListeners.push(cb));
    },
    closed() {
      return closedPromise;
    },
    async jetstreamManager() {
      if (!opts.jetstreamEnabled) throw Object.assign(new Error("jetstream not enabled for account"), { err_code: 10039 });
      return {
        streams: {
          async add(spec: unknown) {
            if (opts.streamAddFails) throw new Error("stream add refused");
            streamsAdded.push(spec);
            return spec;
          },
          async update(_name: string, spec: unknown) {
            if (opts.streamUpdateFails) throw new Error("stream update refused");
            return spec;
          },
        },
        consumers: {
          async add(_stream: string, cfg: unknown) {
            if (opts.consumerAddError) throw opts.consumerAddError;
            consumersAdded.push(cfg);
            return cfg;
          },
        },
      };
    },
    jetstream() {
      return {
        async publish(subject: string, data: Uint8Array) {
          jsPublished.push({ subject });
          for (const h of jsSubs.get(subject) ?? []) {
            h({ data, ack: () => acks.push(subject), nak: () => naks.push(subject) });
          }
          return { seq: jsPublished.length };
        },
        async subscribe(subject: string) {
          return asyncIterOf<{ data: Uint8Array; ack(): void; nak(): void }>((cb) => {
            const list = jsSubs.get(subject) ?? [];
            list.push(cb);
            jsSubs.set(subject, list);
          });
        },
      };
    },
  };
  const consumerOpts = () => ({
    durable() {}, ackExplicit() {}, manualAck() {}, deliverTo() {}, bind() {},
  });
  const fakeModule = {
    connect: async () => nc,
    consumerOpts,
    createInbox: () => "_INBOX.fake",
  };
  return {
    module: fakeModule,
    emitStatus: (s: { type: string; data?: unknown }) => statusListeners.forEach((l) => l(s)),
    jsPublished,
    corePublished,
    acks,
    naks,
    streamsAdded,
    consumersAdded,
  };
}

const ENV_KEYS = ["NATS_URL", "NATS_JETSTREAM"] as const;
beforeEach(() => {
  _resetTransportStatusForTests();
  _resetSubscribers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  _resetTransportStatusForTests();
  _resetSubscribers();
  vi.restoreAllMocks();
});

describe("explicit JetStream requirement vs Core-NATS fallback", () => {
  it("JetStream disabled + Core NATS available → durable_degraded (required jetstream, active core_nats); readiness REFUSES", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: false });
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };

    const t = await createTransportFromEnv({ env, loadNats: async () => fake.module });

    expect(t).not.toBeNull();
    expect(t!.contract).toBe("core_nats"); // the fallback IS wired for best-effort fan-out …
    const status = getTransportStatus();
    expect(status.required).toBe("jetstream");
    expect(status.active).toBe("core_nats");
    expect(status.state).toBe("durable_degraded"); // … but never labelled active
    expect(status.meetsContract).toBe(false);
    expect(status.lastError).toMatch(/jetstream required but only core NATS/);

    // Even a full successful bind on the fallback cannot promote it.
    const db = await createTestDb();
    const bind = await bridgeFromTransport(db, t);
    expect(bind.bound).toBe(bind.expected);
    const after = markTransportBound(bind.bound, bind.expected);
    expect(after.state).toBe("durable_degraded");
    expect(transportMeetsContract()).toBe(false);

    const ready = transportReadiness();
    expect(ready.problems).toHaveLength(1);
    expect(ready.problems[0]).toMatch(/^event_transport_required_mode_not_active: NATS_JETSTREAM=on/);
    expect(ready.problems[0]).toMatch(/active=core_nats/);
    expect(ready.warnings).toEqual([]);
  });

  it("a plain NATS_URL requirement that only degrades is a WARNING, not a refusal", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: false });
    const env = { NATS_URL: "nats://fake:4222" };
    const t = await createTransportFromEnv({ env, loadNats: async () => fake.module });
    expect(t!.contract).toBe("core_nats");
    // Connected but not yet bound: binding, not active.
    expect(getTransportState()).toBe("durable_binding");
    expect(transportReadiness().warnings[0]).toMatch(/^event_transport_degraded/);
    expect(transportReadiness().problems).toEqual([]);
  });

  it("with the required JetStream available, active is declared ONLY after every subscription bound", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: true });
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };
    const t = await createTransportFromEnv({ env, loadNats: async () => fake.module });
    expect(t!.contract).toBe("jetstream");
    expect(getTransportState()).toBe("durable_binding");
    expect(transportMeetsContract()).toBe(false); // connected ≠ active
    expect(transportReadiness().problems).toHaveLength(1);

    const db = await createTestDb();
    const bind = await bridgeFromTransport(db, t);
    expect(bind.bound).toBe(Object.values(EVENTS).length);
    expect(fake.consumersAdded).toHaveLength(bind.bound); // one durable consumer per subject
    const status = markTransportBound(bind.bound, bind.expected);
    expect(status.state).toBe("durable_active");
    expect(status.meetsContract).toBe(true);
    expect(transportReadiness().problems).toEqual([]);
  });

  it("a partial bind never reaches durable_active", () => {
    // Status as after a successful jetstream connect …
    process.env.NATS_URL = "nats://fake:4222";
    process.env.NATS_JETSTREAM = "on";
    const fake = makeFakeNats({ jetstreamEnabled: true });
    return createTransportFromEnv({ loadNats: async () => fake.module }).then(() => {
      const s = markTransportBound(3, 10);
      expect(s.state).toBe("durable_degraded");
      expect(s.lastError).toMatch(/only 3\/10 subscriptions bound/);
    });
  });
});

describe("stream / consumer setup errors are surfaced, not swallowed", () => {
  it("a stream that can be neither added nor updated rejects transport creation", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: true, streamAddFails: true, streamUpdateFails: true });
    await expect(
      createNatsJetStreamTransport("nats://fake", undefined, async () => fake.module),
    ).rejects.toThrow(/stream "AIVO_EVENTS" could not be ensured/);
  });

  it("a consumer that cannot be bound rejects subscribe → the bridge rejects → status stays non-active", async () => {
    const fake = makeFakeNats({
      jetstreamEnabled: true,
      consumerAddError: Object.assign(new Error("insufficient permissions"), { err_code: 10039 }),
    });
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };
    const t = await createTransportFromEnv({ env, loadNats: async () => fake.module });
    const db = await createTestDb();
    await expect(bridgeFromTransport(db, t)).rejects.toThrow(/could not be ensured: insufficient permissions/);
    expect(getTransportState()).toBe("durable_binding");
    expect(transportMeetsContract()).toBe(false);
  });

  it("consumer-name-in-use (a racing peer created it) is converged, not treated as failure", async () => {
    const fake = makeFakeNats({
      jetstreamEnabled: true,
      consumerAddError: { err_code: 10148, message: "consumer name already in use" },
    });
    const t = await createNatsJetStreamTransport("nats://fake", undefined, async () => fake.module);
    await expect(t.subscribe("aivo.events.x", async () => undefined)).resolves.toBeUndefined();
  });
});

describe("later disconnection / reconnection is tracked", () => {
  it("disconnect → durable_disconnected (contract not met); reconnect → durable_active again", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: true });
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };
    const t = await createTransportFromEnv({ env, loadNats: async () => fake.module });
    const events: TransportConnectionEvent[] = [];
    t!.watch!((e) => {
      events.push(e);
      markTransportConnection(e);
    });
    const db = await createTestDb();
    const bind = await bridgeFromTransport(db, t);
    markTransportBound(bind.bound, bind.expected);
    expect(getTransportState()).toBe("durable_active");

    fake.emitStatus({ type: "disconnect", data: "nats://fake:4222" });
    await vi.waitFor(() => expect(events.map((e) => e.type)).toContain("disconnect"));
    expect(getTransportState()).toBe("durable_disconnected");
    expect(transportMeetsContract()).toBe(false);
    expect(transportReadiness().problems[0]).toMatch(/state=durable_disconnected/);

    fake.emitStatus({ type: "reconnect", data: "nats://fake:4222" });
    await vi.waitFor(() => expect(events.map((e) => e.type)).toContain("reconnect"));
    expect(getTransportState()).toBe("durable_active");
    expect(transportMeetsContract()).toBe(true);
  });

  it("a closed connection is degraded, and reconnect after a core fallback stays degraded", () => {
    // Fallback status (required jetstream, active core).
    process.env.NATS_URL = "nats://fake:4222";
    process.env.NATS_JETSTREAM = "on";
    const fake = makeFakeNats({ jetstreamEnabled: false });
    return createTransportFromEnv({ loadNats: async () => fake.module }).then((t) => {
      markTransportBound(Object.values(EVENTS).length, Object.values(EVENTS).length);
      expect(getTransportState()).toBe("durable_degraded");
      expect(markTransportConnection({ type: "reconnect" }).state).toBe("durable_degraded");
      expect(markTransportConnection({ type: "closed", detail: "server shutdown" }).state).toBe("durable_degraded");
      expect(getTransportStatus().connected).toBe(false);
      return t!.close();
    });
  });
});

describe("delivery outcome reaches the broker (fake JetStream ack/nak)", () => {
  it("a handler that resolves is acked; a handler that rejects is nak'd for redelivery", async () => {
    const fake = makeFakeNats({ jetstreamEnabled: true });
    const t = await createNatsJetStreamTransport("nats://fake", undefined, async () => fake.module);
    let fail = true;
    await t.subscribe("aivo.events.probe.recorded", async () => {
      if (fail) throw new Error("retryable work remains");
    });
    await t.publish("aivo.events.probe.recorded", new TextEncoder().encode("{}"));
    await vi.waitFor(() => expect(fake.naks).toHaveLength(1));
    expect(fake.acks).toHaveLength(0);
    fail = false;
    await t.publish("aivo.events.probe.recorded", new TextEncoder().encode("{}"));
    await vi.waitFor(() => expect(fake.acks).toHaveLength(1));
  });

  it("the bus bridge rejects a delivery whose durable consumer left RETRYABLE work, so the broker redelivers; a later clean delivery is not de-duped away", async () => {
    const db = await createTestDb();
    const { ConsumerRetryableFailure } = await import("./bus");
    let fail = true;
    subscribe(EVENTS.PROBE_RECORDED, () => {
      if (fail) throw new ConsumerRetryableFailure("c1", "evt-1", "dlq_persist_failed");
    });
    const t = createInMemoryTransport({ contract: "jetstream" });
    await bridgeFromTransport(db, t);
    const frame = new TextEncoder().encode(
      JSON.stringify({ id: "evt-1", type: EVENTS.PROBE_RECORDED, tenantId: "t", subjectId: "l", source: "s", payload: {}, occurredAt: new Date().toISOString() }),
    );
    await expect(t.publish("aivo.events.probe.recorded", frame)).rejects.toThrow(/retryable work in c1/);
    fail = false;
    let handled = 0;
    subscribe(EVENTS.PROBE_RECORDED, () => { handled++; });
    await expect(t.publish("aivo.events.probe.recorded", frame)).resolves.toBeUndefined(); // redelivery processed
    expect(handled).toBe(1);
    await t.publish("aivo.events.probe.recorded", frame); // a THIRD delivery of a clean id is de-duped
    expect(handled).toBe(1);
  });
});

/**
 * Live broker evidence — needs a reachable JetStream-enabled server:
 *   NATS_URL=nats://127.0.0.1:4222 pnpm exec vitest run src/server/events/transport.contract.test.ts
 */
describe.skipIf(!process.env.NATS_URL)("live JetStream broker (NATS_URL)", () => {
  it("binds a durable consumer on the real server and round-trips a frame with ack", async () => {
    process.env.NATS_JETSTREAM = "on";
    const t = await createNatsJetStreamTransport(process.env.NATS_URL!, {
      streamName: `AIVO_C10_TEST_${Date.now()}`,
      subjects: ["aivo.c10test.>"],
      maxAgeNanos: 60 * 1_000_000_000,
      durablePrefix: "c10test",
    });
    const got: string[] = [];
    await t.subscribe("aivo.c10test.ping", (d) => {
      got.push(new TextDecoder().decode(d));
    });
    await t.publish("aivo.c10test.ping", new TextEncoder().encode("pong"));
    await vi.waitFor(() => expect(got).toEqual(["pong"]), { timeout: 10_000 });
    await t.close();
  });
});

describe("readiness before any attempt, and reconnect attempts under a live fallback (fix round 2)", () => {
  it("nothing attempted yet: readiness judges the DECLARED mode from env (jetstream → problem, core_nats → warning, in-process → clean)", () => {
    expect(getTransportStatus().attempted).toBe(false);
    const js = transportReadiness({ NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" });
    expect(js.status).toMatchObject({ attempted: false, required: "jetstream", active: null, state: "durable_degraded", meetsContract: false });
    expect(js.status.lastError).toMatch(/not initialised/);
    expect(js.problems).toHaveLength(1);
    expect(js.status.errorCode).toBe("not_initialised");
    expect(js.problems[0]).toMatch(/^event_transport_required_mode_not_active: NATS_JETSTREAM=on.*reason=not_initialised/);
    expect(js.problems[0]).not.toMatch(/not initialised \(no connect/); // the free text stays out of the problem key
    const core = transportReadiness({ NATS_URL: "nats://fake:4222" });
    expect(core.status).toMatchObject({ required: "core_nats", meetsContract: false });
    expect(core.problems).toEqual([]);
    expect(core.warnings[0]).toMatch(/^event_transport_degraded/);
    const local = transportReadiness({});
    expect(local.status).toMatchObject({ required: "in_process", state: "in_process_default", meetsContract: true });
    expect(local.problems).toEqual([]);
    expect(local.warnings).toEqual([]);
  });

  it("a reconnect attempt under a live Core-NATS fallback keeps active/connected until its result is known; success moves to durable_binding", async () => {
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };
    const fallback = makeFakeNats({ jetstreamEnabled: false });
    await createTransportFromEnv({ env, loadNats: async () => fallback.module });
    expect(getTransportStatus()).toMatchObject({ attempted: true, active: "core_nats", connected: true, state: "durable_degraded" });

    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const js = makeFakeNats({ jetstreamEnabled: true });
    const attempt = createTransportFromEnv({
      env,
      loadNats: async () => {
        await gate;
        return js.module;
      },
    });
    await new Promise((r) => setTimeout(r, 5));
    // Mid-attempt: the fallback is still the wired transport → its facts stand (no active=null flash).
    expect(getTransportStatus()).toMatchObject({ active: "core_nats", connected: true, state: "durable_degraded", meetsContract: false });
    release();
    const t = await attempt;
    expect(t!.contract).toBe("jetstream");
    expect(getTransportStatus()).toMatchObject({ active: "jetstream", connected: true, state: "durable_binding", boundSubjects: 0, expectedSubjects: 0, lastError: null });
  });

  it("a total connect failure under a live fallback records the error but keeps the fallback's active/connected facts; with nothing live it reports active=null", async () => {
    const env = { NATS_URL: "nats://fake:4222", NATS_JETSTREAM: "on" };
    const fallback = makeFakeNats({ jetstreamEnabled: false });
    await createTransportFromEnv({ env, loadNats: async () => fallback.module });
    const failing = async () => {
      throw new Error("ECONNREFUSED broker");
    };
    expect(await createTransportFromEnv({ env, loadNats: failing })).toBeNull();
    expect(getTransportStatus()).toMatchObject({ active: "core_nats", connected: true, state: "durable_degraded", meetsContract: false });
    expect(getTransportStatus().lastError).toMatch(/ECONNREFUSED broker/);

    _resetTransportStatusForTests();
    expect(await createTransportFromEnv({ env, loadNats: failing })).toBeNull();
    expect(getTransportStatus()).toMatchObject({ attempted: true, active: null, connected: false, state: "durable_degraded" });
  });
});
