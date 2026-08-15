/**
 * Live status feed (WS5): the /status page's fetch + adapter over
 * status-page-svc's public summary. Honesty properties pinned here:
 *  - unrecognized wire shapes THROW in the adapter (→ page unavailable state),
 *    never adapt into an empty-but-plausible healthy page;
 *  - unknown enum values coerce to cautious labels, never to "operational";
 *  - STATUS_PAGE_SVC_URL unset / unreachable / non-2xx all resolve to null.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  adaptStatusSummary,
  adaptIncidentUpdates,
  fetchStatusSummary,
} from "../status";

const SUMMARY_WIRE = {
  overall: "degraded_performance",
  components: [
    { id: "comp-api", name: "API Gateway", group: "Core", status: "operational" },
    { id: "comp-tutor", name: "AI Tutor", group: "Learning", status: "degraded_performance" },
  ],
  activeIncidents: [
    {
      id: "inc-1",
      title: "Elevated tutor latency",
      lifecycle: "monitoring",
      impact: "minor",
      affectedComponentIds: ["comp-tutor"],
      updatedAt: "2026-08-15T00:00:00.000Z",
    },
  ],
  recentIncidents: [],
  upcomingMaintenances: [
    {
      id: "mnt-1",
      title: "DB failover drill",
      state: "scheduled",
      scheduledStart: "2026-08-16T02:00:00.000Z",
      scheduledEnd: "2026-08-16T03:00:00.000Z",
    },
  ],
  generatedAt: "2026-08-15T00:01:00.000Z",
};

describe("adaptStatusSummary", () => {
  it("adapts the real public-summary document", () => {
    const s = adaptStatusSummary(SUMMARY_WIRE);
    expect(s.overall).toBe("degraded_performance");
    expect(s.components.map((c) => c.id)).toEqual(["comp-api", "comp-tutor"]);
    expect(s.components[1].status).toBe("degraded_performance");
    expect(s.activeIncidents[0]).toMatchObject({
      id: "inc-1",
      lifecycle: "monitoring",
      impact: "minor",
      updates: [],
    });
    expect(s.upcomingMaintenances[0].scheduledStart).toBe("2026-08-16T02:00:00.000Z");
    expect(s.generatedAt).toBe("2026-08-15T00:01:00.000Z");
  });

  it("throws on documents that are not the summary — unknown stays distinct from empty", () => {
    expect(() => adaptStatusSummary(null)).toThrow();
    expect(() => adaptStatusSummary({})).toThrow();
    expect(() => adaptStatusSummary({ overall: "operational" })).toThrow();
    expect(() =>
      adaptStatusSummary({ overall: "operational", components: [{}], activeIncidents: [] }),
    ).toThrow();
  });

  it("coerces unknown enum values to cautious labels, never operational", () => {
    const s = adaptStatusSummary({
      ...SUMMARY_WIRE,
      overall: "totally-new-status",
      components: [{ id: "c1", name: "X", group: "", status: "??" }],
      activeIncidents: [{ id: "i1", title: "T", lifecycle: "??", impact: "??" }],
    });
    expect(s.overall).toBe("partial_outage");
    expect(s.components[0].status).toBe("partial_outage");
    expect(s.activeIncidents[0].lifecycle).toBe("investigating");
    expect(s.activeIncidents[0].impact).toBe("minor");
  });
});

describe("adaptIncidentUpdates", () => {
  it("adapts the public updates feed and tolerates a missing one", () => {
    const updates = adaptIncidentUpdates({
      updates: [
        { id: "u1", lifecycle: "investigating", body: "Looking into it", createdAt: "2026-08-15T00:00:00Z" },
      ],
    });
    expect(updates).toEqual([
      { id: "u1", lifecycle: "investigating", body: "Looking into it", createdAt: "2026-08-15T00:00:00Z" },
    ]);
    expect(adaptIncidentUpdates(null)).toEqual([]);
    expect(adaptIncidentUpdates({})).toEqual([]);
  });
});

describe("fetchStatusSummary", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubEnv("STATUS_PAGE_SVC_URL", "http://status.test:3014");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.fetch = realFetch;
  });

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("returns null when STATUS_PAGE_SVC_URL is unset (no fetch attempted)", async () => {
    vi.stubEnv("STATUS_PAGE_SVC_URL", "");
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    expect(await fetchStatusSummary()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches the summary and hydrates active incidents with their updates", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.endsWith("/api/statuspage/public/summary")) return jsonResponse(SUMMARY_WIRE);
      if (u.includes("/api/statuspage/updates?incidentId=inc-1")) {
        return jsonResponse({
          updates: [{ id: "u1", lifecycle: "monitoring", body: "Fix deployed", createdAt: "2026-08-15T00:00:30Z" }],
        });
      }
      throw new Error(`unexpected fetch ${u}`);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const s = await fetchStatusSummary();
    expect(s).not.toBeNull();
    expect(s!.activeIncidents[0].updates).toHaveLength(1);
    expect(s!.activeIncidents[0].updates[0].body).toBe("Fix deployed");
  });

  it("returns null on non-2xx, network failure, or unrecognized shape", async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse({ error: "boom" }, 503)) as unknown as typeof fetch;
    expect(await fetchStatusSummary()).toBeNull();

    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    expect(await fetchStatusSummary()).toBeNull();

    globalThis.fetch = vi.fn(async () => jsonResponse({ nothing: true })) as unknown as typeof fetch;
    expect(await fetchStatusSummary()).toBeNull();
  });

  it("keeps the summary when an updates read fails (empty feed, not a dead page)", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.endsWith("/api/statuspage/public/summary")) return jsonResponse(SUMMARY_WIRE);
      throw new Error("updates route down");
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const s = await fetchStatusSummary();
    expect(s).not.toBeNull();
    expect(s!.activeIncidents[0].updates).toEqual([]);
  });
});
