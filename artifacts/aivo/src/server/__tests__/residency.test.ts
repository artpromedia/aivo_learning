/**
 * Data residency + geolocation: IP→country→region, the per-tenant policy, cross-border transfer
 * guard, and the data-localization access gate. Tenant-scoped + audited.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { countryToRegion, geolocate, regionForIp } from "../services/residency/geo";
import { getResidency, setResidency, assertTransferAllowed, evaluateAccess } from "../services/residency/service";

describe("geolocation (pure)", () => {
  it("maps countries to regions", () => {
    expect(countryToRegion("US")).toBe("us");
    expect(countryToRegion("DE")).toBe("eu");
    expect(countryToRegion("IN")).toBe("in");
    expect(countryToRegion("KE")).toBe("africa");
    expect(countryToRegion("ZZ")).toBe("us"); // unknown → default
  });
  it("resolves IPs to country + region", () => {
    expect(geolocate("196.200.1.1")).toBe("KE");
    expect(regionForIp("196.200.1.1")).toBe("africa");
    expect(regionForIp("49.36.1.1")).toBe("in");
    expect(regionForIp("8.8.8.8")).toBe("us"); // default
  });
});

describe("transfer guard (pure)", () => {
  const policy = (over: Partial<s.TenantResidencyRow>): s.TenantResidencyRow => ({ id: "r", tenantId: T, homeRegion: "eu", allowedRegions: ["eu"], enforce: true, updatedAt: new Date(), ...over });
  it("allows in-policy regions and blocks others when enforcing", () => {
    expect(assertTransferAllowed(policy({}), "eu").allowed).toBe(true);
    expect(assertTransferAllowed(policy({}), "us").allowed).toBe(false);
  });
  it("allows everything when enforcement is off", () => {
    expect(assertTransferAllowed(policy({ enforce: false }), "us").allowed).toBe(true);
  });
});

describe("residency service", () => {
  let db: Db;
  const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
  });

  it("creates a default policy, updates it (home always allowed), and audits", async () => {
    const def = await getResidency(db, admin);
    expect(def.homeRegion).toBe("us");
    const set = await setResidency(db, admin, { homeRegion: "eu", allowedRegions: ["eu"], enforce: true });
    expect(set.homeRegion).toBe("eu");
    expect(set.allowedRegions).toContain("eu");
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "set_residency")));
    expect(audit.length).toBe(1);
  });

  it("evaluateAccess blocks an out-of-region origin under enforcement (and audits the block)", async () => {
    await setResidency(db, admin, { homeRegion: "eu", allowedRegions: ["eu"], enforce: true });
    const inEu = await evaluateAccess(db, admin, "81.10.10.10"); // DE → eu
    expect(inEu.allowed).toBe(true);
    const fromUs = await evaluateAccess(db, admin, "8.8.8.8"); // US
    expect(fromUs.region).toBe("us");
    expect(fromUs.allowed).toBe(false);
    const blocks = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "residency_block")));
    expect(blocks.length).toBe(1);
  });

  it("is tenant-isolated (separate policy per tenant)", async () => {
    await setResidency(db, admin, { homeRegion: "eu", allowedRegions: ["eu"], enforce: true });
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    const otherPolicy = await getResidency(db, other);
    expect(otherPolicy.homeRegion).toBe("us"); // fresh default, not eu
  });
});
