/**
 * AIVO Focus entitlement chain: the resolver's strict order (verified Aivo
 * Pad inclusion → enterprise contract → consumer active → grace → DENIED),
 * fail-closed behavior, and the focus_addon_entitlements projection driven
 * by the durable focus-addon-provisioner consumer (idempotent upsert,
 * cross-rail duplicate backstop, Stripe-webhook seam through checkout.ts).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { EVENTS } from "../events/types";
import { publish, dispatchLocal, _resetSubscribers } from "../events/bus";
import {
  registerFocusAddonConsumer,
  _resetFocusAddonConsumerForTests,
  applyFocusAddonLifecycle,
  publishFocusAddonActivated,
  decodeFocusAddonPlan,
  encodeFocusAddonPlan,
} from "../services/billing/focusAddons";
import { resolveLearnerFocusEntitlement, isVerifiedAivoPad } from "../services/focus/entitlement";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  _resetSubscribers();
  _resetFocusAddonConsumerForTests();
  registerFocusAddonConsumer();
});
afterEach(() => {
  _resetSubscribers();
  _resetFocusAddonConsumerForTests();
});

const pad = async () => {
  const [row] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.serial, "AIVO-0x41a9")));
  // Simulates the product of the ADMIN enrollment chain: mode + provenance
  // together — a mode string alone is no longer authority (audit F07).
  await db
    .update(s.devices)
    .set({ managementMode: "aivo_pad", platform: "aivoos", mdmProvider: "none", enrollmentProvenance: "admin_enrollment" })
    .where(eq(s.devices.id, row.id));
  const [updated] = await db.select().from(s.devices).where(eq(s.devices.id, row.id));
  return updated;
};

const projection = () =>
  db
    .select()
    .from(s.focusAddonEntitlements)
    .where(and(eq(s.focusAddonEntitlements.tenantId, T), eq(s.focusAddonEntitlements.learnerId, "liam")));

describe("resolver order", () => {
  it("1 — a verified Aivo Pad grants device_included with NO subscription row", async () => {
    const device = await pad();
    expect(isVerifiedAivoPad(device)).toBe(true);
    const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device });
    expect(res).toMatchObject({ granted: true, decision: "device_included", source: "device_included" });
    expect(await projection()).toHaveLength(0); // inclusion never fabricates a row
  });

  it("a wiped/revoked/quarantined Pad no longer grants inclusion", async () => {
    const device = await pad();
    await db.update(s.devices).set({ enrollTokenHash: "" }).where(eq(s.devices.id, device.id));
    const [revoked] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(isVerifiedAivoPad(revoked)).toBe(false);
    const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device: revoked });
    expect(res.granted).toBe(false);
  });

  it("an aivo_pad mode WITHOUT admin-enrollment provenance never grants inclusion (F07)", async () => {
    const device = await pad();
    for (const enrollmentProvenance of ["byod_pairing", "unknown"] as const) {
      await db.update(s.devices).set({ enrollmentProvenance }).where(eq(s.devices.id, device.id));
      const [claimed] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
      expect(isVerifiedAivoPad(claimed)).toBe(false);
      const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device: claimed });
      expect(res.granted).toBe(false); // no purchase either → fully denied
    }
  });

  it("the REAL admin enrollment chain produces an includable Pad end-to-end", async () => {
    const { createEnrollment, redeemEnrollment } = await import("../services/devices/enrollment");
    const minted = await createEnrollment(db, { id: "adm-1", role: "district_admin", tenantId: T }, { apiBase: "" });
    const redeemed = await redeemEnrollment(db, { code: minted.code, serial: "PAD-REAL-1" });
    if ("error" in redeemed) throw new Error("unexpected enrollment denial");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(device.enrollmentProvenance).toBe("admin_enrollment");
    expect(isVerifiedAivoPad(device)).toBe(true);
    const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device });
    expect(res).toMatchObject({ granted: true, decision: "device_included" });
  });

  it("2 — enterprise contract inclusion from the projection", async () => {
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "active", origin: "contract",
      externalRef: "contract-42", currentPeriodEnd: null, graceExpiresAt: null,
      cancelAtPeriodEnd: false, catalogVersion: "v", effectiveAt: new Date().toISOString(),
    });
    const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res).toMatchObject({ granted: true, decision: "enterprise_contract", source: "contract" });
  });

  it("3 — consumer active; 4 — grace keeps Focus ON until the window lapses, then DENIED", async () => {
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe",
      externalRef: "sub_1", currentPeriodEnd: new Date(Date.now() + 86_400_000).toISOString(),
      graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v", effectiveAt: new Date().toISOString(),
    });
    let res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res).toMatchObject({ granted: true, decision: "consumer_active", source: "stripe" });

    // Billing hiccup → grace: the learner is never punished mid-window.
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "grace", origin: "stripe",
      externalRef: "sub_1", currentPeriodEnd: null,
      graceExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      cancelAtPeriodEnd: false, catalogVersion: "v", effectiveAt: new Date().toISOString(),
    });
    res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res).toMatchObject({ granted: true, decision: "consumer_grace", status: "grace" });

    // Lapsed grace fails closed on read.
    await db
      .update(s.focusAddonEntitlements)
      .set({ graceExpiresAt: new Date(Date.now() - 1_000) })
      .where(eq(s.focusAddonEntitlements.learnerId, "liam"));
    res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res.granted).toBe(false);
  });

  it("5 — no row → DENIED; pending → DENIED with reconciliationDelayed (never an enforcement claim)", async () => {
    let res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res).toMatchObject({ granted: false, decision: "denied", reconciliationDelayed: false });
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "pending", origin: "stripe",
      externalRef: "sub_p", currentPeriodEnd: null, graceExpiresAt: null,
      cancelAtPeriodEnd: false, catalogVersion: "v", effectiveAt: new Date().toISOString(),
    });
    res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" });
    expect(res).toMatchObject({ granted: false, reconciliationDelayed: true });
  });
});

describe("projection consumer (durable, idempotent, cross-rail safe)", () => {
  const payload = (over: Record<string, unknown> = {}) => ({
    learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe",
    externalRef: "sub_A", currentPeriodEnd: null, graceExpiresAt: null,
    cancelAtPeriodEnd: false, catalogVersion: "v1", effectiveAt: new Date().toISOString(),
    ...over,
  });

  it("activation upserts ONE row; event redelivery and re-activation never duplicate", async () => {
    const event = await publish(db, { type: EVENTS.FOCUS_ADDON_ACTIVATED, tenantId: T, subjectId: "liam", source: "test", payload: payload() });
    expect(await projection()).toHaveLength(1);
    await dispatchLocal(db, event); // redelivered spine event — exactly-once offset
    await publish(db, { type: EVENTS.FOCUS_ADDON_ACTIVATED, tenantId: T, subjectId: "liam", source: "test", payload: payload() });
    const rows = await projection();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
  });

  it("a cross-rail activation over a LIVE entitlement is refused and audited Blocked", async () => {
    await publish(db, { type: EVENTS.FOCUS_ADDON_ACTIVATED, tenantId: T, subjectId: "liam", source: "test", payload: payload() });
    await publish(db, {
      type: EVENTS.FOCUS_ADDON_ACTIVATED, tenantId: T, subjectId: "liam", source: "test",
      payload: payload({ origin: "google", externalRef: "gp_token_digest" }),
    });
    const rows = await projection();
    expect(rows).toHaveLength(1);
    expect(rows[0].origin).toBe("stripe"); // the earlier rail keeps ownership
    const blocked = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "focus_addon_activated"), eq(s.auditEvents.outcome, "Blocked")));
    expect(blocked.length).toBe(1);
  });

  it("deactivation flips the SAME row; base plan rows are untouched either way", async () => {
    await publish(db, { type: EVENTS.FOCUS_ADDON_ACTIVATED, tenantId: T, subjectId: "liam", source: "test", payload: payload() });
    const plansBefore = await db.select().from(s.learnerPlanAssignments).where(eq(s.learnerPlanAssignments.tenantId, T));
    await publish(db, {
      type: EVENTS.FOCUS_ADDON_DEACTIVATED, tenantId: T, subjectId: "liam", source: "test",
      payload: payload({ status: "expired" }),
    });
    const rows = await projection();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("expired");
    expect((await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam" })).granted).toBe(false);
    const plansAfter = await db.select().from(s.learnerPlanAssignments).where(eq(s.learnerPlanAssignments.tenantId, T));
    expect(plansAfter).toEqual(plansBefore); // cancelling Focus never cancels Pro/Premium
  });

  it("plan descriptor round-trips and never collides with base plans", () => {
    expect(decodeFocusAddonPlan(encodeFocusAddonPlan("liam"))).toEqual({ learnerId: "liam" });
    expect(decodeFocusAddonPlan("pro")).toBeNull();
    expect(decodeFocusAddonPlan("tutor-addon|liam|sku|t|n")).toBeNull();
  });

  it("publishFocusAddonActivated carries opaque refs only (no receipts/tokens/secrets)", async () => {
    const event = await publishFocusAddonActivated(db, {
      tenantId: T, learnerId: "liam", status: "active", origin: "stripe", externalRef: "sub_B",
    });
    const keys = Object.keys(event.payload as unknown as Record<string, unknown>);
    expect(keys.sort()).toEqual(
      ["addOnId", "cancelAtPeriodEnd", "catalogVersion", "currentPeriodEnd", "effectiveAt", "externalRef", "graceExpiresAt", "learnerId", "origin", "status"].sort(),
    );
  });
});
