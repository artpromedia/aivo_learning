/**
 * C10 verifier probe — readiness must judge the DECLARED transport mode from the environment, not
 * from a status that only exists once the transport was attempted.
 *
 * In production the transport is connected lazily: `bootstrapTransport` runs inside `getDb()`, i.e.
 * on the first request that touches the database. `/api/ready` (the k8s readinessProbe target —
 * infra/k8s/web/base/web-learner.yaml) does NOT touch the database (`sessionBridgeReadiness` is
 * env + cookie-seal only), so on a fresh pod it is answered BEFORE any transport attempt. At that
 * moment the process-wide status is still the initial `{ required: "in_process", state:
 * "in_process_default", meetsContract: true }`, so a deployment declaring NATS_JETSTREAM=on is
 * reported ready with `eventTransport: "in_process_default"` and no problem — the pod is promoted
 * without JetStream ever having been bound. "Readiness/promotion requires the declared mode" is
 * defeated by the probe simply arriving first.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";
import { _resetTransportStatusForTests, transportReadiness } from "@/server/events/transport";

type ReadyBody = {
  ok: boolean;
  eventTransport: string;
  eventTransportStatus: { required: string; active: string | null; state: string; meetsContract: boolean };
  problems: string[];
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("COOKIE_SECRET", "readiness-probe-cookie-secret-32chars!!");
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("AUTH_PROVIDER", "legacy");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  // A fresh process: nothing has called getDb()/bootstrapTransport yet.
  _resetTransportStatusForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("C10 probe — /api/ready before the transport was ever attempted", () => {
  it("NATS_JETSTREAM=on declared, no bootstrap yet: readiness must REFUSE (503), not report in_process_default as ready", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");

    const res = await GET();
    const body = (await res.json()) as ReadyBody;

    expect(body.eventTransportStatus.required).toBe("jetstream"); // the declared mode comes from env
    expect(body.eventTransportStatus.meetsContract).toBe(false);
    expect(res.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.problems.some((p) => p.startsWith("event_transport_required_mode_not_active"))).toBe(true);
  });

  it("transportReadiness() itself: env declares jetstream while the status is still the boot default → a problem, not a clean verdict", () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    const verdict = transportReadiness();
    expect(verdict.status.required).toBe("jetstream");
    expect(verdict.status.meetsContract).toBe(false);
    expect(verdict.problems).toHaveLength(1);
  });

  it("plain NATS_URL declared, no bootstrap yet: a warning (never a refusal), and the declared mode is core_nats", async () => {
    vi.stubEnv("NATS_URL", "nats://broker:4222");
    const res = await GET();
    const body = (await res.json()) as ReadyBody & { warnings: string[] };
    expect(res.status).toBe(200);
    expect(body.eventTransportStatus.required).toBe("core_nats");
    expect(body.eventTransportStatus.meetsContract).toBe(false);
    expect(body.warnings.some((w) => w.startsWith("event_transport_degraded"))).toBe(true);
  });
});
