/**
 * WS5 — status-page-svc is the single status source.
 *
 * Pins the three integrity properties:
 *   1. /api/status/uptime fabricates nothing: every uptime value is null with
 *      reason "not-collected" until real measurements exist.
 *   2. /api/status/incidents reads the SAME repository rows as
 *      /api/statuspage/incidents (public shape — no internal-only fields).
 *   3. The RSS <link> comes from STATUS_PUBLIC_URL (no placeholder domain).
 * Plus subscriber notification dispatch (comms-svc internal route, mocked
 * fetch) on incident create/resolve and maintenance scheduling, and the full
 * lifecycle E2E where the public summary reflects each stage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/index.js";
import { resetStatusRepo } from "../src/statuspage/repository.js";
import { resetNotifierForTests } from "../src/statuspage/notifier.js";

const ADMIN = { "x-actor-role": "platform_admin" };
const COMMS = "http://comms.test:3010";

const realFetch = globalThis.fetch;
let fetchMock: ReturnType<typeof vi.fn>;

/** Calls the notifier made to the comms-svc internal route (audit calls filtered out). */
function commsCalls(): Array<{ url: string; body: any }> {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).includes("/api/comms/internal/status-notification"))
    .map(([url, init]: [unknown, RequestInit]) => ({
      url: String(url),
      body: JSON.parse(String(init.body)),
    }));
}

async function makeApp(): Promise<FastifyInstance> {
  return buildApp({ repository: resetStatusRepo({ seeded: true }) });
}

let app: FastifyInstance;
const savedEnv: Record<string, string | undefined> = {};

beforeEach(async () => {
  savedEnv.COMMS_SVC_URL = process.env.COMMS_SVC_URL;
  savedEnv.STATUS_PUBLIC_URL = process.env.STATUS_PUBLIC_URL;
  delete process.env.COMMS_SVC_URL;
  delete process.env.STATUS_PUBLIC_URL;
  resetNotifierForTests();
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "sent" }), { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  app = await makeApp();
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await app.close();
});

describe("uptime endpoint honesty", () => {
  it("reports null uptime with reason not-collected — never a fabricated number", async () => {
    const res = await app.inject({ method: "GET", url: "/api/status/uptime" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.collected).toBe(false);
    expect(body.reason).toBe("not-collected");
    expect(body.uptime.overall).toBeNull();
    expect(body.uptime.byService.length).toBeGreaterThan(0);
    for (const svc of body.uptime.byService) {
      expect(svc.uptime).toBeNull();
      expect(svc.reason).toBe("not-collected");
    }
  });
});

describe("/api/status/incidents reads the status-page repository", () => {
  it("returns the seeded repo incident in public shape (no internal-only fields)", async () => {
    const res = await app.inject({ method: "GET", url: "/api/status/incidents" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(1);
    const inc = body.incidents[0];
    expect(inc.id).toBe("inc-seed-1");
    expect(inc.title).toBe("Elevated tutor latency");
    expect(inc.lifecycle).toBe("resolved");
    expect(inc).not.toHaveProperty("createdBy");
    expect(inc).not.toHaveProperty("autoCreated");
    expect(inc).not.toHaveProperty("affectedTenants");
  });

  it("reflects an incident created through /api/statuspage/incidents", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "Checkout errors", impact: "major", affectedComponentIds: ["comp-billing"] },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().incident.id;

    const body = (await app.inject({ method: "GET", url: "/api/status/incidents" })).json();
    expect(body.total).toBe(2);
    const inc = body.incidents.find((i: any) => i.id === id);
    expect(inc).toBeDefined();
    expect(inc.lifecycle).toBe("investigating");
    expect(inc.affectedComponentIds).toEqual(["comp-billing"]);
  });
});

describe("RSS link", () => {
  it("uses STATUS_PUBLIC_URL when set", async () => {
    process.env.STATUS_PUBLIC_URL = "https://status.example.org";
    const res = await app.inject({ method: "GET", url: "/api/statuspage/rss" });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("<link>https://status.example.org</link>");
    expect(res.body).not.toContain("status.aivo.example");
  });

  it("defaults to the help-center status page", async () => {
    const res = await app.inject({ method: "GET", url: "/api/statuspage/rss" });
    expect(res.body).toContain("<link>https://help.aivolearning.com/status</link>");
  });
});

describe("subscriber notification via comms-svc", () => {
  async function subscribe(target: string, componentIds: string[] = []) {
    const res = await app.inject({
      method: "POST",
      url: "/api/statuspage/subscribers",
      payload: { channel: "email", target, componentIds },
    });
    expect(res.statusCode).toBe(201);
  }

  it("POSTs one internal notification per email subscriber on incident create", async () => {
    process.env.COMMS_SVC_URL = COMMS;
    await subscribe("ops@example.com");
    await subscribe("second@example.com");

    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "DB outage", impact: "critical", affectedComponentIds: ["comp-billing"] },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);

    await vi.waitFor(() => expect(commsCalls().length).toBe(2));
    const calls = commsCalls();
    expect(calls[0].url).toBe(`${COMMS}/api/comms/internal/status-notification`);
    expect(calls.map((c) => c.body.to).sort()).toEqual(["ops@example.com", "second@example.com"]);
    for (const c of calls) {
      expect(c.body.kind).toBe("incident_created");
      expect(c.body.title).toBe("DB outage");
      expect(c.body.impact).toBe("critical");
      expect(c.body.statusPageUrl).toBe("https://help.aivolearning.com/status");
    }
  });

  it("notifies on resolve, and respects component-scoped subscriptions", async () => {
    process.env.COMMS_SVC_URL = COMMS;
    await subscribe("billing-watcher@example.com", ["comp-billing"]);
    await subscribe("tutor-watcher@example.com", ["comp-tutor"]);

    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "Billing errors", impact: "major", affectedComponentIds: ["comp-billing"] },
      headers: ADMIN,
    });
    const id = created.json().incident.id;
    await vi.waitFor(() => expect(commsCalls().length).toBe(1));
    expect(commsCalls()[0].body.to).toBe("billing-watcher@example.com");

    const resolved = await app.inject({
      method: "PATCH",
      url: `/api/statuspage/incidents/${id}`,
      payload: { lifecycle: "resolved", message: "fixed" },
      headers: ADMIN,
    });
    expect(resolved.statusCode).toBe(200);
    await vi.waitFor(() => expect(commsCalls().length).toBe(2));
    expect(commsCalls()[1].body.kind).toBe("incident_resolved");
    expect(commsCalls()[1].body.to).toBe("billing-watcher@example.com");
  });

  it("notifies on maintenance scheduling with the window", async () => {
    process.env.COMMS_SVC_URL = COMMS;
    await subscribe("ops@example.com");
    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();
    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/maintenances",
      payload: { title: "DB upgrade", componentIds: ["comp-billing"], scheduledStart: start, scheduledEnd: end },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);
    await vi.waitFor(() => expect(commsCalls().length).toBe(1));
    const { body } = commsCalls()[0];
    expect(body.kind).toBe("maintenance_scheduled");
    expect(body.scheduledStart).toBe(start);
    expect(body.scheduledEnd).toBe(end);
  });

  it("skips (never crashes) when COMMS_SVC_URL is unset", async () => {
    await subscribe("ops@example.com");
    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "No comms configured", impact: "minor" },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);
    // Give the fire-and-forget path a tick, then assert no comms dispatch.
    await new Promise((r) => setTimeout(r, 20));
    expect(commsCalls().length).toBe(0);
  });
});

describe("incident lifecycle E2E — public summary reflects each stage", () => {
  it("create → identified → monitoring → resolved", async () => {
    const summary = async () =>
      (await app.inject({ method: "GET", url: "/api/statuspage/public/summary" })).json();

    const created = await app.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "Tutor latency", impact: "minor", affectedComponentIds: ["comp-tutor"] },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().incident.id;

    let s = await summary();
    let active = s.activeIncidents.find((i: any) => i.id === id);
    expect(active.lifecycle).toBe("investigating");
    expect(s.components.find((c: any) => c.id === "comp-tutor").status).not.toBe("operational");

    for (const lifecycle of ["identified", "monitoring"]) {
      const res = await app.inject({
        method: "PATCH",
        url: `/api/statuspage/incidents/${id}`,
        payload: { lifecycle, message: `now ${lifecycle}` },
        headers: ADMIN,
      });
      expect(res.statusCode).toBe(200);
      s = await summary();
      active = s.activeIncidents.find((i: any) => i.id === id);
      expect(active.lifecycle).toBe(lifecycle);
    }

    const res = await app.inject({
      method: "PATCH",
      url: `/api/statuspage/incidents/${id}`,
      payload: { lifecycle: "resolved", message: "all clear" },
      headers: ADMIN,
    });
    expect(res.statusCode).toBe(200);

    s = await summary();
    expect(s.activeIncidents.some((i: any) => i.id === id)).toBe(false);
    expect(s.recentIncidents.some((i: any) => i.id === id)).toBe(true);
    expect(s.components.find((c: any) => c.id === "comp-tutor").status).toBe("operational");

    // The updates feed mirrors every transition.
    const detail = (await app.inject({ method: "GET", url: `/api/statuspage/incidents/${id}` })).json();
    expect(detail.updates.map((u: any) => u.lifecycle)).toEqual([
      "investigating",
      "identified",
      "monitoring",
      "resolved",
    ]);
  });
});
