/**
 * C10 fix round 2 — the reconnect timer runs ONE connect attempt at a time, and an attempt in
 * progress never resets the facts of the transport that is still wired.
 *
 * The interval floor (10 s) is shorter than the nats client's default connect timeout (20 s): a
 * hung broker made tick N+1 start a second connect while tick N was still connecting; both
 * bound, each closed the other's connection and the status flapped active → binding → active
 * (readiness 503 in between). Drives the REAL bootstrap + timer with a fake `nats` module whose
 * JetStream connect is slower than the (fake-timer) interval.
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

/** Fake `nats` module: connect() takes `connectDelayMs` (real time) once JetStream is enabled. */
function makeFakeNats(state: { jetstreamEnabled: boolean; connectDelayMs: number }) {
  const connections: Array<{ id: number }> = [];
  const natsModule = {
    connect: async () => {
      if (state.connectDelayMs > 0) await new Promise((r) => setTimeout(r, state.connectDelayMs));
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
          setTimeout(() => resolveClosed(undefined), 5);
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

describe("C10 fix 2 — reconnect timer in-flight guard", () => {
  it("a connect slower than the interval is not overlapped by the next tick, and the live fallback keeps its facts until the attempt settles", async () => {
    const state = { jetstreamEnabled: false, connectDelayMs: 0 };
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
    expect(transport.getTransportStatus()).toMatchObject({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true });
    expect(fake.connections).toHaveLength(2); // failed JetStream attempt + the core fallback

    // JetStream comes back, but the broker is slow: each connect takes longer than the interval.
    state.jetstreamEnabled = true;
    state.connectDelayMs = 250;
    await vi.advanceTimersByTimeAsync(10_000); // tick 1: attempt starts (connect pending)
    const skipsBefore = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter((c) => String(c[0]).includes("still in flight")).length;
    await vi.advanceTimersByTimeAsync(10_000); // tick 2: must be SKIPPED
    await vi.advanceTimersByTimeAsync(10_000); // tick 3: still in flight → skipped
    const skipsAfter = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter((c) => String(c[0]).includes("still in flight")).length;
    expect(skipsAfter - skipsBefore).toBe(2);

    // Mid-attempt: the fallback is still the wired transport; its facts are NOT reset to
    // active=null/connected=false (the old createTransportFromEnv did that at the START).
    expect(transport.getTransportStatus()).toMatchObject({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true });

    await new Promise((r) => setTimeout(r, 400)); // (real time) the single attempt completes: connect → bind → activate
    vi.useRealTimers();
    expect(fake.connections).toHaveLength(3); // exactly ONE reconnect, not three
    const status = transport.getTransportStatus();
    expect(status).toMatchObject({ active: "jetstream", state: "durable_active", meetsContract: true });
    expect(status.boundSubjects).toBe(status.expectedSubjects);
    expect(transport.transportReadiness().problems).toEqual([]);
  });
});
