/**
 * C10 — /api/ready judges the event transport against its DECLARED contract. Drives the real
 * route handler: an explicit JetStream requirement (NATS_JETSTREAM=on) that is not bound is a
 * 503 problem (workloads depending on durable delivery are not promoted onto a fallback); a plain
 * NATS_URL request that degraded is a 200 with a warning; the in-process default is clean.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";
import { _resetTransportStatusForTests, _setTransportStatusForTests } from "@/server/events/transport";

type ReadyBody = {
  ok: boolean;
  eventTransport: string;
  eventTransportStatus: { required: string; active: string | null; state: string; meetsContract: boolean };
  problems: string[];
  warnings: string[];
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("COOKIE_SECRET", "readiness-test-cookie-secret-32chars!!");
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("AUTH_PROVIDER", "legacy");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  _resetTransportStatusForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("GET /api/ready — event transport contract", () => {
  it("in-process default: 200, no transport problem or warning", async () => {
    const res = await GET();
    const body = (await res.json()) as ReadyBody;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.eventTransport).toBe("in_process_default");
    expect(body.eventTransportStatus.required).toBe("in_process");
    expect(body.problems).toEqual([]);
    expect(body.warnings.filter((w) => w.startsWith("event_transport"))).toEqual([]);
  });

  it("JetStream required but only Core NATS active (JetStream disabled on the server): 503 with the explicit problem", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    _setTransportStatusForTests({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true, lastError: "jetstream not enabled for account" });
    const res = await GET();
    const body = (await res.json()) as ReadyBody;
    expect(res.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.eventTransport).toBe("durable_degraded");
    expect(body.eventTransportStatus).toMatchObject({ required: "jetstream", active: "core_nats", meetsContract: false });
    expect(body.problems).toHaveLength(1);
    expect(body.problems[0]).toMatch(/^event_transport_required_mode_not_active: NATS_JETSTREAM=on/);
    expect(body.problems[0]).toMatch(/active=core_nats/);
    expect(body.problems[0]).not.toMatch(/nats:\/\//); // names states, never connection strings/secrets
  });

  it("JetStream required and connected but not yet bound: still 503 (active is only after bind)", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_binding", connected: true });
    const res = await GET();
    expect(res.status).toBe(503);
    expect(((await res.json()) as ReadyBody).problems[0]).toMatch(/state=durable_binding/);
  });

  it("JetStream required, bound and active: 200; a later disconnect flips it back to 503", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_active", connected: true, boundSubjects: 5, expectedSubjects: 5 });
    let res = await GET();
    expect(res.status).toBe(200);
    expect(((await res.json()) as ReadyBody).eventTransportStatus.meetsContract).toBe(true);

    _setTransportStatusForTests({ state: "durable_disconnected", connected: false, lastError: "disconnected" });
    res = await GET();
    expect(res.status).toBe(503);
    expect(((await res.json()) as ReadyBody).problems[0]).toMatch(/state=durable_disconnected/);
  });

  it("plain NATS_URL (core contract) that degraded: 200 with a warning, never a refusal", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    _setTransportStatusForTests({ required: "core_nats", active: null, state: "durable_degraded", connected: false, lastError: "ECONNREFUSED" });
    const res = await GET();
    const body = (await res.json()) as ReadyBody;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.problems).toEqual([]);
    expect(body.warnings.some((w) => w.startsWith("event_transport_degraded"))).toBe(true);
  });
});
