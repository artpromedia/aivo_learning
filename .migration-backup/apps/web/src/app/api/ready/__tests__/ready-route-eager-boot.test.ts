/**
 * C10 fix round 2 — /api/ready on a FRESH pod: the declared mode is judged from the environment
 * (not from a status nobody produced), and the probe itself starts/joins the eager transport
 * boot with a bounded wait so a pod with no user traffic still binds and becomes ready.
 * The boot helper is mocked at the module seam; what it does to the status is scripted per test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";
import { _resetTransportStatusForTests, _setTransportStatusForTests, getTransportStatus } from "@/server/events/transport";

const hoisted = vi.hoisted(() => ({
  onBoot: null as null | (() => void),
  awaitBoot: vi.fn(async (_waitMs: number) => {
    hoisted.onBoot?.();
    return true;
  }),
}));
vi.mock("@/server/events/eager-boot", () => ({ awaitEagerTransportBoot: hoisted.awaitBoot }));

type ReadyBody = {
  ok: boolean;
  eventTransport: string;
  eventTransportStatus: { attempted: boolean; required: string; active: string | null; state: string; meetsContract: boolean; errorCode: string | null; lastError?: unknown };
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
  hoisted.onBoot = null;
  hoisted.awaitBoot.mockClear();
  _resetTransportStatusForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("GET /api/ready — fresh pod, declared JetStream", () => {
  it("starts the eager boot and, when the bind completes within the wait, reports 200 on the FIRST probe", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    hoisted.onBoot = () =>
      _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_active", connected: true, boundSubjects: 5, expectedSubjects: 5 });
    const res = await GET();
    const body = (await res.json()) as ReadyBody;
    expect(hoisted.awaitBoot).toHaveBeenCalledTimes(1);
    expect(hoisted.awaitBoot).toHaveBeenCalledWith(750); // default bounded wait
    expect(res.status).toBe(200);
    expect(body.eventTransportStatus).toMatchObject({ attempted: true, required: "jetstream", active: "jetstream", meetsContract: true });
    expect(body.problems).toEqual([]);
  });

  it("boot still in flight after the wait: 503 'not initialised' (never in_process_default); a later probe after the bind is 200 and does not re-trigger the boot", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    vi.stubEnv("READY_TRANSPORT_BOOT_WAIT_MS", "2000");
    let res = await GET();
    let body = (await res.json()) as ReadyBody;
    expect(hoisted.awaitBoot).toHaveBeenCalledWith(2000);
    expect(res.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.eventTransport).toBe("durable_degraded");
    expect(body.eventTransportStatus).toMatchObject({ attempted: false, required: "jetstream", active: null, meetsContract: false });
    expect(body.eventTransportStatus.errorCode).toBe("not_initialised");
    expect(body.eventTransportStatus.lastError).toBeUndefined(); // free text never reaches the unauthenticated response
    expect(body.problems).toHaveLength(1);
    expect(body.problems[0]).toMatch(/^event_transport_required_mode_not_active: NATS_JETSTREAM=on/);
    expect(body.problems[0]).toMatch(/reason=not_initialised/);

    // The boot (started by instrumentation or the previous probe) finishes: connected, bound.
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_active", connected: true, boundSubjects: 5, expectedSubjects: 5 });
    res = await GET();
    body = (await res.json()) as ReadyBody;
    expect(res.status).toBe(200);
    expect(hoisted.awaitBoot).toHaveBeenCalledTimes(1); // attempted → no second trigger
    expect(getTransportStatus().attempted).toBe(true);
  });

  it("plain NATS_URL (core contract) not yet attempted: warning + 200, and the boot is still started", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    const res = await GET();
    const body = (await res.json()) as ReadyBody;
    expect(hoisted.awaitBoot).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(body.eventTransportStatus).toMatchObject({ attempted: false, required: "core_nats", meetsContract: false });
    expect(body.warnings.some((w) => w.startsWith("event_transport_degraded"))).toBe(true);
    expect(body.problems).toEqual([]);
  });

  it("in-process default: the boot helper is never invoked", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(hoisted.awaitBoot).not.toHaveBeenCalled();
  });
});
