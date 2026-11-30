/**
 * Device fleet + international billing (S6) — builds DeviceBilling.dc.html on the in-app backend.
 * Device/MDM model ported from the legacy `aivo` device-* services (enrolment, staged OTA rings,
 * remote lock/wipe, Jamf/AirWatch bridges); the country→gateway checkout factory ported from
 * `aivolearning` billing (Stripe/Razorpay/M-Pesa). Tenant-scoped; remote actions are audited.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { dispatchCommand } from "./mdm";
import { initiateCheckout, LEARNER_CHECKOUT_PATH, quoteFor } from "../billing/checkout";
import type { CheckoutOption, CheckoutResult } from "@/lib/contracts/types";
import type {
  DeviceFleetView,
  FleetBridgeView,
  FleetCommandView,
  FleetDeviceView,
  FleetReleaseView,
  FleetRingView,
  FleetSessionView,
} from "@/lib/api/focusAdmin";

const iso = (d: Date | string | null | undefined): string | null => (d ? new Date(d).toISOString() : null);

/** Per-device cap on the command/release timelines returned inline. */
const TIMELINE_LIMIT = 5;

/** Canonical channel for a persisted provider value (legacy "airwatch" rows → workspace_one). */
function bridgeChannelOf(mdmProvider: string): "jamf" | "workspace_one" | "agent" {
  if (mdmProvider === "jamf") return "jamf";
  if (mdmProvider === "workspace_one" || mdmProvider === "airwatch") return "workspace_one";
  return "agent";
}

/** device_commands.bridge value → display channel (legacy "airwatch" rows normalized). */
function commandChannelOf(bridge: string): "jamf" | "workspace_one" | "agent" {
  if (bridge === "jamf") return "jamf";
  if (bridge === "airwatch" || bridge === "workspace_one") return "workspace_one";
  return "agent";
}

/**
 * District fleet view (Phase 19). EVERY value traces to a persisted row:
 *  - device rows come straight off `devices` (enum keys + ISO timestamps —
 *    presentation is client-side i18n, never server-built English);
 *  - the assigned learner is the REAL learner_device_links active link (the
 *    legacy `assignedTo` display string is returned separately as a fallback);
 *  - MDM bridges reflect the PERSISTED mdm_provider distribution with the
 *    latest device_commands row per channel as sync evidence — a channel with
 *    no credentials reports `configured: false`, never "Synced";
 *  - the current Focus session / policy identity / last protection test /
 *    command + release timelines are the actual focus_sessions,
 *    device_policies, devices.last_focus_test_* and device_commands /
 *    focus_release_commands rows.
 */
export async function getFleet(db: Db, actor: Actor): Promise<DeviceFleetView> {
  const rows = await db.select().from(s.devices).where(eq(s.devices.tenantId, actor.tenantId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_device_fleet", resource: "devices" });

  const links = await db
    .select()
    .from(s.learnerDeviceLinks)
    .where(and(eq(s.learnerDeviceLinks.tenantId, actor.tenantId), eq(s.learnerDeviceLinks.state, "active")));
  const linkByDevice = new Map(links.map((l) => [l.deviceId, l.learnerId]));

  const activeSessions = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.tenantId, actor.tenantId), eq(s.focusSessions.state, "active")))
    .orderBy(desc(s.focusSessions.startedAt));
  const sessionByDevice = new Map<string, s.FocusSessionRow>();
  for (const row of activeSessions) if (!sessionByDevice.has(row.deviceId)) sessionByDevice.set(row.deviceId, row);

  const policies = await db.select().from(s.devicePolicies).where(eq(s.devicePolicies.tenantId, actor.tenantId));
  const fleetPolicy = policies.find((p) => p.scope === "fleet") ?? null;
  const policyForPool = (pool: string) => (pool ? (policies.find((p) => p.scope === `pool:${pool}`) ?? fleetPolicy) : fleetPolicy);

  const commands = await db
    .select()
    .from(s.deviceCommands)
    .where(eq(s.deviceCommands.tenantId, actor.tenantId))
    .orderBy(desc(s.deviceCommands.createdAt));
  const commandsByDevice = new Map<string, s.DeviceCommandRow[]>();
  for (const c of commands) {
    const list = commandsByDevice.get(c.deviceId) ?? [];
    if (list.length < TIMELINE_LIMIT) list.push(c);
    commandsByDevice.set(c.deviceId, list);
  }

  const releases = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(eq(s.focusReleaseCommands.tenantId, actor.tenantId))
    .orderBy(desc(s.focusReleaseCommands.requestedAt));
  const releasesByDevice = new Map<string, s.FocusReleaseCommandRow[]>();
  for (const r of releases) {
    const list = releasesByDevice.get(r.deviceId) ?? [];
    if (list.length < TIMELINE_LIMIT) list.push(r);
    releasesByDevice.set(r.deviceId, list);
  }

  const toCommandView = (c: s.DeviceCommandRow): FleetCommandView => ({
    id: c.id,
    command: c.command,
    channel: commandChannelOf(c.bridge),
    // DeviceCommandState verbatim — the FULL lifecycle vocabulary, never
    // collapsed ("queued" on the agent channel stays queued until delivery).
    state: c.status,
    detail: c.detail,
    createdAt: iso(c.createdAt)!,
    sentAt: iso(c.sentAt),
    deliveredAt: iso(c.deliveredAt),
    acknowledgedAt: iso(c.acknowledgedAt),
    completedAt: iso(c.completedAt),
  });
  const toReleaseView = (r: s.FocusReleaseCommandRow): FleetReleaseView => ({
    id: r.id,
    state: r.state,
    requestedRole: r.requestedRole,
    detail: r.detail,
    requestedAt: iso(r.requestedAt)!,
    deliveredAt: iso(r.deliveredAt),
    acknowledgedAt: iso(r.acknowledgedAt),
    verifiedAt: iso(r.verifiedAt),
    completedAt: iso(r.completedAt),
  });
  const toSessionView = (row: s.FocusSessionRow): FleetSessionView => ({
    id: row.id,
    state: row.state as FleetSessionView["state"],
    sessionType: row.sessionType,
    verifiedCapability: row.verifiedCapability,
    startedAt: iso(row.startedAt)!,
    localDeadline: iso(row.localDeadline)!,
  });

  const devices: FleetDeviceView[] = rows.map((d) => {
    const policy = policyForPool(d.pool);
    const policyDrift =
      policy !== null &&
      d.policyVersionApplied !== null &&
      (d.policyVersionApplied !== policy.version || (d.policyChecksumApplied ?? "") !== policy.checksum);
    const session = sessionByDevice.get(d.id) ?? null;
    return {
      id: d.id,
      name: d.name,
      serial: d.serial,
      learnerId: linkByDevice.get(d.id) ?? null,
      assignedToLegacy: d.assignedTo,
      platform: d.platform,
      deviceClass: d.deviceClass,
      managementMode: d.managementMode,
      mdmProvider: ((): "jamf" | "workspace_one" | "none" => {
        const channel = bridgeChannelOf(d.mdmProvider);
        return channel === "agent" ? "none" : channel;
      })(),
      status: d.status,
      lastSeenAt: iso(d.lastSeenAt)!,
      lastHeartbeatAt: iso(d.lastHeartbeatAt),
      quarantined: d.quarantined,
      revokedAt: iso(d.revokedAt),
      capability: d.focusCapability,
      capabilityStatus: d.focusCapabilityStatus,
      needsAttentionReason: d.needsAttentionReason,
      entitlementSource: d.entitlementSource,
      session: session ? toSessionView(session) : null,
      policy: policy
        ? {
            scope: policy.scope,
            version: policy.version,
            checksum: policy.checksum,
            appliedVersion: d.policyVersionApplied,
            appliedChecksum: d.policyChecksumApplied,
            drift: policyDrift,
          }
        : null,
      lastFocusTestAt: iso(d.lastFocusTestAt),
      lastFocusTestPassed: d.lastFocusTestPassed,
      appVersion: d.appVersion,
      appBuild: d.appBuild,
      osVersion: d.osVersion,
      aivoosVersion: d.aivoosVersion,
      securityPatch: d.securityPatch,
      otaRing: d.otaRing,
      otaUpdated: d.otaUpdated,
      commands: (commandsByDevice.get(d.id) ?? []).map(toCommandView),
      releases: (releasesByDevice.get(d.id) ?? []).map(toReleaseView),
    };
  });

  const enrolled = rows.length;
  const offline = rows.filter((d) => d.status === "offline").length;
  const drift = rows.filter((d) => d.status === "drift").length;
  const compliant = rows.filter((d) => d.status === "compliant").length;
  const counts = {
    enrolled,
    offline,
    drift,
    compliant,
    locked: rows.filter((d) => d.status === "locked").length,
    wiped: rows.filter((d) => d.status === "wiped").length,
    quarantined: rows.filter((d) => d.quarantined).length,
    needsAttention: offline + drift + rows.filter((d) => d.focusCapabilityStatus === "needs_attention").length,
    checkedInPct: enrolled ? Math.round(((enrolled - offline) / enrolled) * 100) : null,
    compliantPct: enrolled ? Math.round((compliant / enrolled) * 100) : null,
    verifiedProtection: rows.filter((d) => d.focusCapabilityStatus === "verified").length,
    activeFocusSessions: sessionByDevice.size,
  };

  // OTA ring percentages are real (devices.otaRing / otaUpdated evidence via
  // command acks); labels/tints are client-side i18n/theme concerns.
  const rings: FleetRingView[] = [0, 1, 2].map((n) => {
    const inRing = rows.filter((d) => d.otaRing === n);
    const updated = inRing.filter((d) => d.otaUpdated).length;
    const pct = inRing.length ? Math.round((updated / inRing.length) * 100) : 0;
    return { ring: n, total: inRing.length, updated, pct, kind: inRing.length && pct === 100 ? "done" : pct > 0 ? "active" : "pending" };
  });

  // Honest bridge status: one row per channel PRESENT in the persisted
  // provider distribution, with the latest command row as sync evidence.
  // `configured` reports whether live credentials exist — an unconfigured
  // provider is said to be unconfigured, never "Synced".
  const channels = new Map<"jamf" | "workspace_one" | "agent", number>();
  for (const d of rows) {
    const ch = bridgeChannelOf(d.mdmProvider);
    channels.set(ch, (channels.get(ch) ?? 0) + 1);
  }
  const configuredOf = (ch: "jamf" | "workspace_one" | "agent"): boolean | null =>
    ch === "jamf"
      ? Boolean(process.env.JAMF_URL && process.env.JAMF_TOKEN)
      : ch === "workspace_one"
        ? Boolean(process.env.AIRWATCH_URL && process.env.AIRWATCH_TOKEN)
        : null; // the in-app agent channel has no external credentials
  const bridges: FleetBridgeView[] = [...channels.entries()].map(([channel, deviceCount]) => {
    const last = commands.find((c) => commandChannelOf(c.bridge) === channel) ?? null;
    return {
      channel,
      deviceCount,
      configured: configuredOf(channel),
      lastCommandState: last ? last.status : null,
      lastCommandAt: last ? iso(last.createdAt) : null,
    };
  });

  return { counts, rings, bridges, devices, driftCount: drift };
}

/** Remote action on a managed device — lock / locate / wipe. High-sensitivity: always audited. */
export async function remoteAction(
  db: Db,
  actor: Actor,
  deviceId: string,
  action: "lock" | "locate" | "wipe",
): Promise<{ id: string; status: string } | null> {
  const [device] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, deviceId)));
  if (!device) return null;
  if (action === "lock") await db.update(s.devices).set({ status: "locked" }).where(eq(s.devices.id, deviceId));
  // Wipe marks the device wiped but does NOT revoke the command channel yet:
  // an agent-channel device still needs its enrollment token to pull + ack
  // the wipe command. The token is revoked with evidence — on the device's
  // wipe acknowledgement (mdm.ts applyCommandAck) — or explicitly via
  // revokeDeviceEnrollment for a lost device.
  if (action === "wipe") await db.update(s.devices).set({ status: "wiped", assignedTo: "Unassigned" }).where(eq(s.devices.id, deviceId));
  // Real MDM push: record + dispatch the command through the device's PERSISTED channel.
  await dispatchCommand(db, actor, device, action);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: `device_${action}`, resource: `device/${deviceId}`, outcome: action === "wipe" ? "Blocked" : "OK", details: { serial: device.serial } });
  const [updated] = await db.select().from(s.devices).where(eq(s.devices.id, deviceId));
  return { id: updated.id, status: updated.status };
}

// ---- international checkout (country → gateway factory, ported from aivolearning) ----
// BE-08: rail metadata only. Prices come from the canonical offer via quoteFor(); the old
// hard-coded "$19/mo" / "₹999/mo" / "KSh 1,500" strings matched no approved offer.
const GATEWAYS: Record<string, Omit<CheckoutOption, "countries" | "price" | "payLabel" | "available">> = {
  us: { country: "us", flag: "🇺🇸", countryName: "USA", gateway: { name: "Stripe", mark: "PAY", bg: "#635BFF", detail: "Card · Apple/Google Pay" }, trust: "PCI-DSS · Stripe-secured" },
  in: { country: "in", flag: "🇮🇳", countryName: "India", gateway: { name: "Razorpay", mark: "R", bg: "#0D2366", detail: "UPI · NetBanking · NACH" }, trust: "RBI-compliant · Razorpay" },
  ke: { country: "ke", flag: "🇰🇪", countryName: "Kenya", gateway: { name: "M-Pesa", mark: "M", bg: "#46A302", detail: "STK push to your phone" }, trust: "Safaricom Daraja · secured" },
};
const COUNTRIES = [{ code: "us", flag: "🇺🇸", name: "USA" }, { code: "in", flag: "🇮🇳", name: "India" }, { code: "ke", flag: "🇰🇪", name: "Kenya" }];

/** The country→gateway selection (the real ported factory logic). Defaults to Stripe/US. The
 *  price is the canonical offer's list price for `plan`; an unavailable rail/plan says so and
 *  carries no pay action. */
export function getCheckout(country: string, plan = "pro"): CheckoutOption {
  const key = GATEWAYS[country] ? country : "us";
  const base = GATEWAYS[key];
  const quoted = quoteFor(key, plan);
  if (!quoted.available) {
    return { ...base, countries: COUNTRIES, price: "Not available", payLabel: "Not available", available: false, unavailableReason: quoted.message, plan };
  }
  const { quote } = quoted;
  const whole = quote.amountCents % 100 === 0 ? String(quote.amountCents / 100) : (quote.amountCents / 100).toFixed(2);
  return {
    ...base,
    countries: COUNTRIES,
    price: quote.displayPrice,
    payLabel: `Pay $${whole}`,
    available: true,
    plan: quote.planId,
    offerVersion: quote.offerVersion,
    checkoutPath: LEARNER_CHECKOUT_PATH,
  };
}

export async function createCheckout(db: Db, actor: Actor, country: string, plan: string): Promise<CheckoutResult> {
  // Real persisted lifecycle (intent → charge → webhook → dunning); initiateCheckout audits + persists.
  const res = await initiateCheckout(db, actor, country, plan);
  // Preserve the display gateway name for the S6 surface; status/reference now reflect the real intent.
  return { gateway: getCheckout(country).gateway.name, status: res.status, reference: res.reference, redirectUrl: res.redirectUrl };
}
