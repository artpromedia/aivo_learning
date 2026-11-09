/**
 * CC-02 (fixes R02/R11) — fresh-district first connect.
 *
 * Acceptance starts with ZERO local integration rows: the catalog renders
 * published providers independently of connections, the first connect
 * creates the canonical connection AND the local mirror idempotently, a
 * duplicate submit reuses the same row, legacy "canvas" spellings
 * canonicalize to canvas_lms through the ONE alias module (no scattered
 * substitutions), and a canonical-service outage falls back to last-known
 * local mirrors — never invented connections.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { type Actor } from "../core/rbac";
import { getIntegrations, connectIntegration } from "../services/integrations/service";
import { _setIntegrationFetchForTest } from "../services/integrations/remote";
import { canonicalProviderId } from "../services/integrations/canonical-provider";

vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ userId: "ppl-fresh", role: "district_admin", tenantId: "tenant-fresh", accessToken: "test-service-token" }),
}));

const FRESH = "tenant-fresh";
const admin: Actor = { id: "ppl-fresh", role: "district_admin", tenantId: FRESH };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

interface UpstreamCall {
  path: string;
  body: any;
}
const calls: UpstreamCall[] = [];

function stubUpstream(opts: { listConnections?: unknown; listStatus?: number } = {}) {
  process.env.INTEGRATION_SVC_URL = "http://integration-svc.test";
  calls.length = 0;
  _setIntegrationFetchForTest(async (url, init) => {
    const path = new URL(url as string).pathname;
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ path, body });
    if (path.startsWith("/api/integrations/connections/")) {
      if (opts.listStatus && opts.listStatus >= 400) {
        return new Response(JSON.stringify({ error: "boom" }), { status: opts.listStatus });
      }
      return new Response(
        JSON.stringify(opts.listConnections ?? { tenantId: FRESH, connections: [] }),
        { status: 200 },
      );
    }
    if (path === "/api/integrations/connect") {
      return new Response(
        JSON.stringify({ connection: { id: "rc-fresh-1", status: "active", connectorId: body?.connectorId, tenantId: FRESH } }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ error: `unexpected ${path}` }), { status: 404 });
  });
}

afterEach(async () => {
  _setIntegrationFetchForTest(null);
  delete process.env.INTEGRATION_SVC_URL;
  await db.delete(s.rosterConnections).where(eq(s.rosterConnections.tenantId, FRESH));
});

describe("fresh-district catalog (R02)", () => {
  it("zero local rows: published providers render, all honestly disconnected", async () => {
    stubUpstream();
    const data = await getIntegrations(db, admin);
    const providers = data.rostering.map((r) => r.provider);
    for (const id of ["google_classroom", "canvas_lms", "schoology", "clever", "classlink"]) {
      expect(providers).toContain(id);
    }
    expect(data.rostering.every((r) => r.connected === false)).toBe(true);
  });

  it("a canonical connection with NO local mirror still reads connected", async () => {
    stubUpstream({
      listConnections: {
        tenantId: FRESH,
        connections: [{ id: "rc-up-9", connectorId: "canvas_lms", status: "active" }],
      },
    });
    const data = await getIntegrations(db, admin);
    const canvas = data.rostering.find((r) => r.provider === "canvas_lms")!;
    expect(canvas.connected).toBe(true);
    expect(canvas.remoteConnectionId).toBe("rc-up-9");
  });

  it("canonical-service outage: last-known local mirror, never invented connections", async () => {
    await db.insert(s.rosterConnections).values({
      tenantId: FRESH,
      provider: "canvas", // legacy spelling on purpose
      name: "Canvas",
      connected: true,
      records: 120,
    });
    stubUpstream({ listStatus: 503 });
    const data = await getIntegrations(db, admin);
    const canvasRows = data.rostering.filter((r) => r.provider === "canvas_lms");
    // ONE canonical row — the legacy "canvas" spelling merged, not duplicated.
    expect(canvasRows).toHaveLength(1);
    expect(canvasRows[0].connected).toBe(true); // last-known mirror state
    // Providers with no local row stay honestly disconnected, not invented.
    expect(data.rostering.find((r) => r.provider === "google_classroom")!.connected).toBe(false);
  });
});

describe("first connect without seeded rows (R02) + canonical ids (R11)", () => {
  it("connect by canonical provider id creates the mirror once and proxies with the canonical connector", async () => {
    stubUpstream();
    const first = await connectIntegration(db, admin, "canvas_lms", {
      credentials: { apiToken: "ref-only" },
      config: { baseUrl: "https://canvas.district.example" },
    });
    expect(first.connected).toBe(true);
    expect(first.remoteConnectionId).toBe("rc-fresh-1");
    const connectCall = calls.find((c) => c.path === "/api/integrations/connect");
    expect(connectCall?.body?.connectorId).toBe("canvas_lms");
    expect(connectCall?.body?.tenantId).toBe(FRESH);

    const rows = await db
      .select()
      .from(s.rosterConnections)
      .where(and(eq(s.rosterConnections.tenantId, FRESH), eq(s.rosterConnections.provider, "canvas_lms")));
    expect(rows).toHaveLength(1);
    expect(rows[0].remoteConnectionId).toBe("rc-fresh-1");

    // Duplicate submit reuses the SAME mirror row — no second row.
    await connectIntegration(db, admin, "canvas_lms", {});
    const again = await db
      .select()
      .from(s.rosterConnections)
      .where(and(eq(s.rosterConnections.tenantId, FRESH), eq(s.rosterConnections.provider, "canvas_lms")));
    expect(again).toHaveLength(1);
  });

  it("legacy 'canvas' alias resolves through the one canonicalization module", () => {
    expect(canonicalProviderId("canvas")).toBe("canvas_lms");
    expect(canonicalProviderId("Canvas")).toBe("canvas_lms");
    expect(canonicalProviderId("google")).toBe("google_classroom");
    expect(canonicalProviderId("schoology")).toBe("schoology");
  });
});
