import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { displayPriceForOffer, resolveAcquisitionOfferVersion } from "@aivo/billing-entitlements";
import { getFleet, remoteAction, getCheckout, createCheckout } from "../services/devices/service";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const otherTenant: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("device fleet", () => {
  it("computes counts, OTA rings, and honest bridge evidence from persisted rows", async () => {
    const f = await getFleet(db, admin);
    expect(f.devices.length).toBe(5);
    expect(f.counts.enrolled).toBe(5);
    expect(f.counts.offline).toBe(1);
    expect(f.driftCount).toBe(1);
    expect(f.rings.length).toBe(3);
    // ring 2 has 3 devices, 2 updated → 67%, active
    expect(f.rings[2].pct).toBe(67);
    expect(f.rings[2].kind).toBe("active");
    // Status is the RAW enum key + ISO last-seen — presentation is client-side.
    const offline = f.devices.find((d) => d.serial === "AIVO-0x39c4")!;
    expect(offline.status).toBe("offline");
    expect(Number.isFinite(Date.parse(offline.lastSeenAt))).toBe(true);
    // Seeded devices persist mdm_provider "none" → ONE agent channel row with
    // the real distribution; no fabricated Jamf/AirWatch "Synced" rows.
    expect(f.bridges.length).toBe(1);
    expect(f.bridges[0]).toMatchObject({ channel: "agent", deviceCount: 5, configured: null });
    expect(f.bridges[0].lastCommandState).toBeNull(); // no commands yet — said honestly
    expect(await getFleet(db, otherTenant)).toMatchObject({ devices: [] });
  });

  it("reflects real command evidence on the bridge row after a dispatch", async () => {
    const [dev] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41a9")));
    await remoteAction(db, admin, dev.id, "locate");
    const f = await getFleet(db, admin);
    const agent = f.bridges.find((b) => b.channel === "agent")!;
    // Agent-channel commands stay QUEUED until the device pulls them — the
    // full lifecycle vocabulary is never collapsed to a fabricated "Synced".
    expect(agent.lastCommandState).toBe("queued");
    const row = f.devices.find((d) => d.id === dev.id)!;
    expect(row.commands[0]).toMatchObject({ command: "locate", state: "queued", channel: "agent" });
  });

  it("joins the real learner link and surfaces policy identity + focus columns", async () => {
    const [dev] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41b2")));
    await db.insert(s.learnerDeviceLinks).values({ tenantId: T, deviceId: dev.id, learnerId: "learner-x", linkedBy: "ppl-okafor" });
    const f = await getFleet(db, admin);
    const row = f.devices.find((d) => d.id === dev.id)!;
    expect(row.learnerId).toBe("learner-x");
    expect(row.assignedToLegacy).toBe("Maya Chen"); // legacy display fallback preserved
    expect(row.capability).toBe("unavailable"); // persisted default — never invented
    expect(row.capabilityStatus).toBe("setup_incomplete");
    expect(row.entitlementSource).toBe("none");
    expect(row.session).toBeNull();
    // Seeded fleet policy exists → identity present; device never reported an
    // applied version, so drift is NOT claimed.
    expect(row.policy).not.toBeNull();
    expect(row.policy!.appliedVersion).toBeNull();
    expect(row.policy!.drift).toBe(false);
  });

  it("flags policy drift only when the applied identity mismatches", async () => {
    const [dev] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41c8")));
    await db.update(s.devices).set({ policyVersionApplied: 1, policyChecksumApplied: "stale" }).where(eq(s.devices.id, dev.id));
    const f = await getFleet(db, admin);
    const row = f.devices.find((d) => d.id === dev.id)!;
    expect(row.policy!.drift).toBe(true);
  });
});

describe("remote actions (high-sensitivity, audited)", () => {
  it("locks and wipes a device + writes audit; wipe unassigns", async () => {
    const [dev] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41a9")));
    const locked = await remoteAction(db, admin, dev.id, "lock");
    expect(locked!.status).toBe("locked");
    const wiped = await remoteAction(db, admin, dev.id, "wipe");
    expect(wiped!.status).toBe("wiped");
    const [after] = await db.select().from(s.devices).where(eq(s.devices.id, dev.id));
    expect(after.assignedTo).toBe("Unassigned");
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

  it("BE-08: quotes the canonical offer and marks rails without one unavailable", () => {
    const us = getCheckout("us", "pro");
    expect(us.available).toBe(true);
    expect(us.price).toBe(displayPriceForOffer("pro", resolveAcquisitionOfferVersion(process.env)));
    expect(us.price).not.toBe("$19/mo");
    expect(us.checkoutPath).toBe("/api/billing/checkout/session");
    for (const country of ["in", "ke"]) {
      const rail = getCheckout(country, "pro");
      expect(rail.available).toBe(false);
      expect(rail.unavailableReason).toMatch(/not available/);
    }
    expect(getCheckout("us", "family").available).toBe(false);
  });

  it("initiates a real persisted checkout via the selected gateway + audits", async () => {
    const r = await createCheckout(db, admin, "us", "pro");
    expect(r.gateway).toBe("Stripe"); // display name preserved for the S6 surface
    expect(r.status).toBe("succeeded"); // dev sandbox seam
    expect(r.reference.length).toBeGreaterThan(0);
    // a payment intent is now persisted (not display-only) + audited
    const intents = await db.select().from(s.paymentIntents).where(and(eq(s.paymentIntents.tenantId, T), eq(s.paymentIntents.gateway, "stripe")));
    expect(intents.length).toBe(1);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "initiate_checkout")))).length).toBe(1);
  });
});
