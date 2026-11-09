/**
 * Tests for the JetStream transport additions (A3). The real NATS server isn't available in CI,
 * so these cover the PURE, deterministic surface — stream-config derivation, durable-name
 * slugification, env-driven transport selection, and the graceful fallback chain — plus the
 * in-memory transport and event codec used by the bus.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createInMemoryTransport,
  createTransportFromEnv,
  decodeEvent,
  encodeEvent,
  jetStreamConfigFromEnv,
  jetStreamDurableName,
  subjectFor,
  getTransportState,
} from "./transport";
import type { AivoEvent } from "./types";

const ENV_KEYS = [
  "NATS_URL",
  "NATS_JETSTREAM",
  "NATS_JETSTREAM_STREAM",
  "NATS_JETSTREAM_SUBJECTS",
  "NATS_JETSTREAM_MAX_AGE_DAYS",
  "NATS_JETSTREAM_DURABLE_PREFIX",
] as const;

afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  vi.restoreAllMocks();
});

describe("jetStreamConfigFromEnv", () => {
  it("returns the documented defaults with an empty env", () => {
    const c = jetStreamConfigFromEnv({});
    expect(c.streamName).toBe("AIVO_EVENTS");
    expect(c.subjects).toEqual(["aivo.events.>"]);
    expect(c.durablePrefix).toBe("aivo-web");
    // 7 days in nanoseconds.
    expect(c.maxAgeNanos).toBe(7 * 24 * 60 * 60 * 1_000_000_000);
  });

  it("overrides stream, subjects, prefix, and max-age from env", () => {
    const c = jetStreamConfigFromEnv({
      NATS_JETSTREAM_STREAM: "MY_STREAM",
      NATS_JETSTREAM_SUBJECTS: "aivo.events.brain.>, aivo.events.homework.>",
      NATS_JETSTREAM_DURABLE_PREFIX: "svc-x",
      NATS_JETSTREAM_MAX_AGE_DAYS: "3",
    });
    expect(c.streamName).toBe("MY_STREAM");
    expect(c.subjects).toEqual(["aivo.events.brain.>", "aivo.events.homework.>"]);
    expect(c.durablePrefix).toBe("svc-x");
    expect(c.maxAgeNanos).toBe(3 * 24 * 60 * 60 * 1_000_000_000);
  });

  it("ignores a non-positive / non-numeric max-age and keeps the default", () => {
    expect(jetStreamConfigFromEnv({ NATS_JETSTREAM_MAX_AGE_DAYS: "0" }).maxAgeNanos).toBe(
      7 * 24 * 60 * 60 * 1_000_000_000,
    );
    expect(jetStreamConfigFromEnv({ NATS_JETSTREAM_MAX_AGE_DAYS: "nope" }).maxAgeNanos).toBe(
      7 * 24 * 60 * 60 * 1_000_000_000,
    );
  });
});

describe("jetStreamDurableName", () => {
  it("slugifies dotted subjects into NATS-legal durable names", () => {
    expect(jetStreamDurableName("aivo-web", "aivo.events.brain.mastery.updated")).toBe(
      "aivo-web_aivo_events_brain_mastery_updated",
    );
  });

  it("strips wildcards and collapses separators", () => {
    expect(jetStreamDurableName("p", "aivo.events.>")).toBe("p_aivo_events");
    expect(jetStreamDurableName("p", "aivo.*.x")).toBe("p_aivo_x");
  });

  it("is stable + unique per subject (the server-side cursor identity)", () => {
    const a = jetStreamDurableName("aivo-web", "aivo.events.a");
    const b = jetStreamDurableName("aivo-web", "aivo.events.b");
    expect(a).not.toBe(b);
    expect(jetStreamDurableName("aivo-web", "aivo.events.a")).toBe(a); // deterministic
  });

  it("never emits a character JetStream rejects in a durable name", () => {
    const name = jetStreamDurableName("aivo-web", "aivo.events.*.>.weird  spaced");
    expect(name).not.toMatch(/[.>*\s]/);
  });
});

describe("createTransportFromEnv", () => {
  it("returns null (in-process only) when NATS_URL is unset", async () => {
    expect(await createTransportFromEnv()).toBeNull();
  });

  it("takes the JetStream branch when NATS_JETSTREAM=on and falls back to in-process without a server", async () => {
    const errs: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => {
      errs.push(a.map(String).join(" "));
    });
    process.env.NATS_URL = "nats://127.0.0.1:14222"; // nothing listening
    process.env.NATS_JETSTREAM = "on";

    const t = await createTransportFromEnv();

    expect(t).toBeNull(); // graceful downgrade — never throws on boot
    // The JetStream-specific branch must have been taken (proves selection, not the core path).
    expect(errs.some((m) => m.includes("NATS_JETSTREAM=on but JetStream init failed"))).toBe(true);
  });

  it("takes the core-NATS branch (no JetStream message) when NATS_JETSTREAM is off", async () => {
    const errs: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => {
      errs.push(a.map(String).join(" "));
    });
    process.env.NATS_URL = "nats://127.0.0.1:14222";

    const t = await createTransportFromEnv();

    expect(t).toBeNull();
    expect(errs.some((m) => m.includes("NATS_JETSTREAM=on"))).toBe(false);
    // A10: a requested-but-failed durable transport is reported as DEGRADED —
    // never as the quiet in-process default — so readiness can surface it.
    expect(errs.some((m) => m.includes("NATS_URL set but transport init failed; DURABLE DEGRADED"))).toBe(true);
    expect(getTransportState()).toBe("durable_degraded");
  });
});

describe("in-memory transport + codec (bus dependencies)", () => {
  it("fans out published frames to subscribers on the same subject", async () => {
    const t = createInMemoryTransport();
    const got: string[] = [];
    await t.subscribe("aivo.events.test", (d) => {
      got.push(new TextDecoder().decode(d));
    });
    await t.publish("aivo.events.test", new TextEncoder().encode("hello"));
    expect(got).toEqual(["hello"]);
    expect(t.published).toHaveLength(1);
  });

  it("round-trips an event through encode/decode with subjectFor", () => {
    const event: AivoEvent = {
      id: "evt-1",
      type: "brain.mastery.updated",
      tenantId: "t1",
      subjectId: "learner-1",
      source: "test",
      payload: { skill: "fractions", level: 3 },
      occurredAt: new Date("2026-06-28T00:00:00.000Z"),
    };
    const decoded = decodeEvent(encodeEvent(event));
    expect(decoded.id).toBe("evt-1");
    expect(decoded.occurredAt).toBeInstanceOf(Date);
    expect(decoded.occurredAt.toISOString()).toBe("2026-06-28T00:00:00.000Z");
    expect(subjectFor(event.type)).toBe("aivo.events.brain.mastery.updated");
  });
});
