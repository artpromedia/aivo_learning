import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getFleet, remoteAction, getCheckout, createCheckout } from "../services/devices/service";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const otherTenant: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("device fleet", () => {
  it("computes KPIs, OTA rings, and bridges from real devices", async () => {
    const f = await getFleet(db, admin);
    expect(f.devices.length).toBe(5);
    expect(f.kpis.length).toBe(4);
    expect(f.kpis[0].value).toBe("5"); // enrolled
    expect(f.driftCount).toBe(1);
    expect(f.bridges.length).toBe(2);
    expect(f.rings.length).toBe(3);
    // ring 2 has 3 devices, 2 updated → 67%, active
    expect(f.rings[2].pct).toBe(67);
    expect(f.rings[2].kind).toBe("active");
    // an offline device renders hours since last seen
    expect(f.devices.find((d) => d.serial === "AIVO-0x39c4")!.status).toMatch(/Offline \d+h/);
    expect(await getFleet(db, otherTenant)).toMatchObject({ devices: [] });
  });
});

describe("remote actions (high-sensitivity, audited)", () => {
  it("locks and wipes a device + writes audit; wipe unassigns", async () => {
    const [dev] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41a9")));
    const locked = await remoteAction(db, admin, dev.id, "lock");
    expect(locked!.statusKind).toBe("locked");
    const wiped = await remoteAction(db, admin, dev.id, "wipe");
    expect(wiped!.statusKind).toBe("wiped");
    expect(wiped!.assignedTo).toBe("Unassigned");
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "device_wipe")))).length).toBe(1);
    expect(await remoteAction(db, otherTenant, dev.id, "lock")).toBeNull(); // cross-tenant
  });
});

describe("international checkout (country → gateway factory)", () => {
  it("selects the right gateway per country", () => {
    expect(getCheckout("us").gateway.name).toBe("Stripe");
    expect(getCheckout("in").gateway.name).toBe("Razorpay");
    expect(getCheckout("ke").gateway.name).toBe("M-Pesa");
    expect(getCheckout("zz").gateway.name).toBe("Stripe"); // default
    expect(getCheckout("in").countries.length).toBe(3);
  });

  it("initiates a real persisted checkout via the selected gateway + audits", async () => {
    const r = await createCheckout(db, admin, "ke", "family");
    expect(r.gateway).toBe("M-Pesa"); // display name preserved for the S6 surface
    expect(r.status).toBe("pending"); // M-Pesa STK push confirms async via webhook
    expect(r.reference.length).toBeGreaterThan(0);
    // a payment intent is now persisted (not display-only) + audited
    const intents = await db.select().from(s.paymentIntents).where(and(eq(s.paymentIntents.tenantId, T), eq(s.paymentIntents.gateway, "mpesa")));
    expect(intents.length).toBe(1);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "initiate_checkout")))).length).toBe(1);
  });
});
