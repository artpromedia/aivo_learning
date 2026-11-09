/**
 * C10 verifier probe — bootstrap's reconnect path after a Core-NATS fallback.
 *
 * The acceptance scenario of the slice is "JetStream disabled + Core NATS available →
 * durable_degraded". When JetStream comes back, `scheduleTransportReconnect` runs
 * `connectAndBindTransport` again: it connects a NEW transport, binds it, declares
 * `durable_active`, and closes the REPLACED fallback connection. The replaced connection's watch
 * listener is still wired to `markTransportConnection`, so its `closed` event (which the real
 * `nats` client emits only after `drain()` finishes — i.e. after the new bind) flips the freshly
 * bound JetStream transport back to `durable_degraded`. Readiness refuses again, the next
 * reconnect tick replaces the transport again, and so on: the deployment never settles on
 * `durable_active` after a recovery.
 *
 * Drives the REAL bootstrap with a fake `nats` module injected through the loader seam
 * (the transport module is partially mocked only to pass the loader through).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, type Db } from "../db/client";

const hoisted = vi.hoisted(() => ({ loader: null as null | (() => Promise<unknown>) }));
vi.mock("../events/transport", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../events/transport")>();
  return {
    ...mod,
    createTransportFromEnv: (opts: Parameters<typeof mod.createTransportFromEnv>[0] = {}) =>
      mod.createTransportFromEnv({ ...opts, loadNats: hoisted.loader ?? opts?.loadNats }),
  };
});

const never = <T,>(): AsyncIterable<T> => ({
  [Symbol.asyncIterator]() {
    return { next: () => new Promise<IteratorResult<T>>(() => undefined) };
  },
});

/** Fake `nats` module: every connect() is a distinct connection with its own closed() promise. */
function makeFakeNats(state: { jetstreamEnabled: boolean; drainDelayMs: number }) {
  const connections: Array<{ id: number }> = [];
  const natsModule = {
    connect: async () => {
      let resolveClosed: (v: unknown) => void = () => undefined;
      const closedPromise = new Promise((r) => (resolveClosed = r));
      const id = connections.length + 1;
      const nc = {
        id,
        publish() {},
        subscribe() {
          return never<{ data: Uint8Array }>();
        },
        async drain() {
          // The real client drains subscriptions + flushes before closing: closed() resolves later.
          setTimeout(() => resolveClosed(undefined), state.drainDelayMs);
        },
        status() {
          return never<{ type: string; data?: unknown }>();
        },
        closed() {
          return closedPromise;
        },
        async jetstreamManager() {
          if (!state.jetstreamEnabled) throw Object.assign(new Error("jetstream not enabled for account"), { err_code: 10039 });
          return {
            streams: { add: async (spec: unknown) => spec, update: async (_n: string, spec: unknown) => spec },
            consumers: { add: async (_s: string, cfg: unknown) => cfg },
          };
        },
        jetstream() {
          return {
            publish: async () => ({ seq: 1 }),
            subscribe: async () => never<{ data: Uint8Array; ack(): void; nak(): void }>(),
          };
        },
      };
      connections.push(nc);
      return nc;
    },
    consumerOpts: () => ({ durable() {}, ackExplicit() {}, manualAck() {}, deliverTo() {}, bind() {} }),
    createInbox: () => "_INBOX.fake",
  };
  return { module: natsModule, connections };
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  hoisted.loader = null;
});

describe("C10 probe — bootstrap reconnect after a Core-NATS fallback", () => {
  it("when JetStream comes back, the re-bound transport STAYS durable_active: the replaced fallback connection closing must not degrade it", async () => {
    const state = { jetstreamEnabled: false, drainDelayMs: 30 };
    const fake = makeFakeNats(state);
    hoisted.loader = async () => fake.module;
    vi.stubEnv("NODE_ENV", "development"); // the reconnect timer is disabled under NODE_ENV=test
    vi.stubEnv("NATS_URL", "nats://fake:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    vi.stubEnv("EVENTS_RECOVERY_CYCLE", "off");
    vi.stubEnv("EVENTS_TRANSPORT_RECONNECT_MS", "10000");
    delete (globalThis as { __aivoWebBootstrap?: unknown }).__aivoWebBootstrap;
    const transport = await import("../events/transport");
    transport._resetTransportStatusForTests();
    const { bootstrapTransport } = await import("../bootstrap");

    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await bootstrapTransport(db);
    // Boot: JetStream disabled on the server → Core-NATS fallback → degraded (the slice's acceptance case).
    expect(transport.getTransportStatus()).toMatchObject({ required: "jetstream", active: "core_nats", state: "durable_degraded" });
    expect(fake.connections).toHaveLength(2); // the failed JetStream attempt + the core fallback

    // JetStream is enabled on the server; the reconnect tick fires.
    state.jetstreamEnabled = true;
    await vi.advanceTimersByTimeAsync(10_000);
    await new Promise((r) => setTimeout(r, 150)); // (real setTimeout) connect → bind → activate; then the old connection's drain completes

    const status = transport.getTransportStatus();
    expect(status.active).toBe("jetstream");
    expect(status.boundSubjects).toBe(status.expectedSubjects);
    expect(status.state).toBe("durable_active");
    expect(transport.transportReadiness().problems).toEqual([]);
    expect(fake.connections).toHaveLength(3); // + the JetStream reconnect

    // Fix round 1: the next ticks must NOT replace the settled transport again (no flapping).
    await vi.advanceTimersByTimeAsync(20_000);
    await new Promise((r) => setTimeout(r, 100));
    vi.useRealTimers();
    expect(fake.connections).toHaveLength(3);
    expect(transport.getTransportStatus()).toMatchObject({ active: "jetstream", state: "durable_active", meetsContract: true });
    expect(transport.transportReadiness().problems).toEqual([]);
  });
});
