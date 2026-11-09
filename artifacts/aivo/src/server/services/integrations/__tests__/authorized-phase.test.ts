/**
 * B02 (scoped) — the `authorized` phase is a usable next-step state.
 *
 * Pre-fix, getIntegrations projected canonical connection status through the
 * single boolean `connected` (live statuses only), so a district whose OAuth
 * grant had JUST completed (canonical status `authorized`, discovery not yet
 * run) rendered "Not connected" with a Connect button — restarting the OAuth
 * they had already finished. These tests pin the truthful projection:
 *   • canonical `authorized` → phase "authorized" (connected stays false —
 *     no invented liveness);
 *   • canonical `active`     → phase "connected";
 *   • canonical unreadable   → the local mirror's last-known phase, never a
 *     fabricated downgrade.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createTestDb } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";

const listConnections = vi.fn();
const svcConfigured = vi.fn(() => true);
vi.mock("../remote", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../remote")>();
  return {
    ...actual,
    integrationSvcConfigured: () => svcConfigured(),
    remoteListConnections: (...args: unknown[]) => listConnections(...args),
  };
});

import { getIntegrations } from "../service";

const T = "tenant-b02-phase";
const actor = { id: "admin-1", role: "district_admin", tenantId: T } as Actor;

async function fixtureDb() {
  const db = await createTestDb();
  await db.insert(s.tenants).values({ id: T, name: "B02 District", type: "district" });
  return db;
}

beforeEach(() => {
  listConnections.mockReset();
  svcConfigured.mockReturnValue(true);
});

describe("getIntegrations phase projection (B02)", () => {
  it("a canonical `authorized` grant projects phase=authorized, never back to disconnected", async () => {
    const db = await fixtureDb();
    listConnections.mockResolvedValue({
      ok: true,
      data: {
        connections: [{ id: "conn-auth-1", connectorId: "google_classroom", status: "authorized" }],
      },
    });

    const data = await getIntegrations(db, actor);
    const row = data.rostering.find((r) => r.provider === "google_classroom");
    expect(row).toBeDefined();
    expect(row!.phase).toBe("authorized");
    // Authorized is NOT live sync — `connected` stays honest…
    expect(row!.connected).toBe(false);
    // …but the grant's connection is addressable (Continue setup opens it).
    expect(row!.remoteConnectionId).toBe("conn-auth-1");
  });

  it("a live canonical connection projects phase=connected", async () => {
    const db = await fixtureDb();
    listConnections.mockResolvedValue({
      ok: true,
      data: {
        connections: [{ id: "conn-live-1", connectorId: "clever", status: "active" }],
      },
    });

    const data = await getIntegrations(db, actor);
    const row = data.rostering.find((r) => r.provider === "clever");
    expect(row!.phase).toBe("connected");
    expect(row!.connected).toBe(true);
  });

  it("an unreadable canonical service keeps the local last-known phase (no invented downgrade)", async () => {
    const db = await fixtureDb();
    await db.insert(s.rosterConnections).values({
      id: "gc-local",
      tenantId: T,
      provider: "google_classroom",
      name: "Google Classroom",
      connected: true,
      remoteConnectionId: "conn-old-1",
    });
    listConnections.mockResolvedValue({ ok: false, status: 502, error: "INTEGRATION_SVC_UNREACHABLE" });

    const data = await getIntegrations(db, actor);
    const row = data.rostering.find((r) => r.provider === "google_classroom");
    expect(row!.phase).toBe("connected");
    expect(row!.connected).toBe(true);
    expect(row!.remoteConnectionId).toBe("conn-old-1");
  });
});
