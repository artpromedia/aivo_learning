/**
 * Device fleet + international billing (S6) — builds DeviceBilling.dc.html on the in-app backend.
 * Device/MDM model ported from the legacy `aivo` device-* services (enrolment, staged OTA rings,
 * remote lock/wipe, Jamf/AirWatch bridges); the country→gateway checkout factory ported from
 * `aivolearning` billing (Stripe/Razorpay/M-Pesa). Tenant-scoped; remote actions are audited.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { dispatchCommand } from "./mdm";
import { initiateCheckout } from "../billing/checkout";
import type { DeviceFleet, EnterpriseKpi, CheckoutOption, CheckoutResult, DeviceRowView, OtaRing } from "@/lib/contracts/types";

const RING_NAMES = ["Ring 0 · canary", "Ring 1 · early", "Ring 2 · broad"];
const RING_TINT = ["#10B981", "#10B981", "#0EA5E9"];
const hoursSince = (d: Date) => Math.floor((Date.now() - new Date(d).getTime()) / 3_600_000);

function statusView(status: string, lastSeen: Date): { status: string; statusKind: DeviceRowView["statusKind"] } {
  if (status === "offline") return { status: `Offline ${hoursSince(lastSeen)}h`, statusKind: "offline" };
  const map: Record<string, DeviceRowView["statusKind"]> = { compliant: "compliant", drift: "drift", locked: "locked", wiped: "wiped" };
  const kind = map[status] ?? "compliant";
  return { status: status.charAt(0).toUpperCase() + status.slice(1), statusKind: kind };
}

export async function getFleet(db: Db, actor: Actor): Promise<DeviceFleet> {
  const rows = await db.select().from(s.devices).where(eq(s.devices.tenantId, actor.tenantId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_device_fleet", resource: "devices" });

  const enrolled = rows.length;
  const offline = rows.filter((d) => d.status === "offline").length;
  const drift = rows.filter((d) => d.status === "drift").length;
  const compliant = rows.filter((d) => d.status === "compliant").length;
  const checkedInPct = enrolled ? Math.round(((enrolled - offline) / enrolled) * 100) : 100;
  const compliantPct = enrolled ? Math.round((compliant / enrolled) * 100) : 100;
  const needsAttention = offline + drift;

  const rings: OtaRing[] = [0, 1, 2].map((n) => {
    const inRing = rows.filter((d) => d.otaRing === n);
    const updated = inRing.filter((d) => d.otaUpdated).length;
    const pct = inRing.length ? Math.round((updated / inRing.length) * 100) : 0;
    return { name: RING_NAMES[n], pct, tint: RING_TINT[n], kind: pct === 100 ? "done" : pct > 0 ? "active" : "pending" };
  });
  const activeRing = rings.findIndex((r) => r.kind === "active");

  const kpis: EnterpriseKpi[] = [
    { label: "Enrolled tablets", value: enrolled.toLocaleString("en-US"), note: `${checkedInPct}% checked in`, color: "#7C3AED", noteUp: true },
    { label: "Policy compliant", value: `${compliantPct}%`, note: "walled-garden on", color: "#10B981" },
    { label: "OTA rollout", value: activeRing >= 0 ? `Ring ${activeRing}` : "Complete", note: "v4.2 · broad", color: "#0EA5E9" },
    { label: "Needs attention", value: String(needsAttention), note: "offline >48h / drift", color: "#D97706" },
  ];

  const devices: DeviceRowView[] = rows.map((d) => ({ id: d.id, name: d.name, serial: d.serial, assignedTo: d.assignedTo, ...statusView(d.status, d.lastSeenAt) }));
  const bridges = [
    { name: "Jamf Pro", status: "Synced", synced: true },
    { name: "VMware AirWatch", status: "Synced", synced: true },
  ];
  return { kpis, devices, rings, bridges, driftCount: drift };
}

/** Remote action on a managed device — lock / locate / wipe. High-sensitivity: always audited. */
export async function remoteAction(db: Db, actor: Actor, deviceId: string, action: "lock" | "locate" | "wipe"): Promise<DeviceRowView | null> {
  const [device] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, deviceId)));
  if (!device) return null;
  if (action === "lock") await db.update(s.devices).set({ status: "locked" }).where(eq(s.devices.id, deviceId));
  // Wipe marks the device wiped but does NOT revoke the command channel yet:
  // an agent-channel device still needs its enrollment token to pull + ack
  // the wipe command. The token is revoked with evidence — on the device's
  // wipe acknowledgement (mdm.ts applyCommandAck) — or explicitly via
  // revokeDeviceEnrollment for a lost device.
  if (action === "wipe") await db.update(s.devices).set({ status: "wiped", assignedTo: "Unassigned" }).where(eq(s.devices.id, deviceId));
  // Real MDM push: record + dispatch the command through the device's Jamf/AirWatch bridge.
  await dispatchCommand(db, actor, device, action);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: `device_${action}`, resource: `device/${deviceId}`, outcome: action === "wipe" ? "Blocked" : "OK", details: { serial: device.serial } });
  const [updated] = await db.select().from(s.devices).where(eq(s.devices.id, deviceId));
  return { id: updated.id, name: updated.name, serial: updated.serial, assignedTo: updated.assignedTo, ...statusView(updated.status, updated.lastSeenAt) };
}

// ---- international checkout (country → gateway factory, ported from aivolearning) ----
const GATEWAYS: Record<string, Omit<CheckoutOption, "countries">> = {
  us: { country: "us", flag: "🇺🇸", countryName: "USA", price: "$19/mo", gateway: { name: "Stripe", mark: "PAY", bg: "#635BFF", detail: "Card · Apple/Google Pay" }, payLabel: "Pay $19", trust: "PCI-DSS · Stripe-secured" },
  in: { country: "in", flag: "🇮🇳", countryName: "India", price: "₹999/mo", gateway: { name: "Razorpay", mark: "R", bg: "#0D2366", detail: "UPI · NetBanking · NACH" }, payLabel: "Pay ₹999", trust: "RBI-compliant · Razorpay" },
  ke: { country: "ke", flag: "🇰🇪", countryName: "Kenya", price: "KSh 1,500", gateway: { name: "M-Pesa", mark: "M", bg: "#46A302", detail: "STK push to your phone" }, payLabel: "Pay with M-Pesa", trust: "Safaricom Daraja · secured" },
};
const COUNTRIES = [{ code: "us", flag: "🇺🇸", name: "USA" }, { code: "in", flag: "🇮🇳", name: "India" }, { code: "ke", flag: "🇰🇪", name: "Kenya" }];

/** The country→gateway selection (the real ported factory logic). Defaults to Stripe/US. */
export function getCheckout(country: string): CheckoutOption {
  const base = GATEWAYS[country] ?? GATEWAYS.us;
  return { ...base, countries: COUNTRIES };
}

export async function createCheckout(db: Db, actor: Actor, country: string, plan: string): Promise<CheckoutResult> {
  // Real persisted lifecycle (intent → charge → webhook → dunning); initiateCheckout audits + persists.
  const res = await initiateCheckout(db, actor, country, plan);
  // Preserve the display gateway name for the S6 surface; status/reference now reflect the real intent.
  return { gateway: getCheckout(country).gateway.name, status: res.status, reference: res.reference, redirectUrl: res.redirectUrl };
}
