/**
 * Learner-device pairing (Phase 6, board 1d). The enrollment invariants are
 * reused verbatim: single-use short-TTL codes, sha256-at-rest, one concurrent
 * winner, generic denials, full audit. NOTHING links without the parent's
 * explicit confirmation; remove/reassign always ends active sessions safely
 * first.
 *
 * State machine (DevicePairingState): code_minted → device_connected →
 * parent_confirmed (link created + entitlement checked → setup_pending)
 * | declined | expired_code | revoked | denied | duplicate_hardware.
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { DEVICE_PAIRING_CODE, DEVICE_MANAGEMENT_MODES } from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS, type FocusDeviceLinkPayload } from "../../events/types";
import { hashEnrollToken } from "../devices/policy";
import { resolveLearnerFocusEntitlement } from "./entitlement";
import { safelyEndActiveFocusSessions } from "./sessions";

export interface FocusPairingView {
  id: string;
  learnerId: string;
  state: string;
  expiresAt: string;
  deviceId: string | null;
  /** PII-safe snapshot for the parent confirmation card (counts only). */
  device: { name: string; platform: string; managementMode: string; capability: string } | null;
  reassignFromLearnerId: string | null;
  createdAt: string;
}

async function toView(db: Db, row: s.FocusPairingCodeRow): Promise<FocusPairingView> {
  let device: FocusPairingView["device"] = null;
  if (row.deviceId) {
    const [d] = await db.select().from(s.devices).where(eq(s.devices.id, row.deviceId));
    if (d) device = { name: d.name, platform: d.platform, managementMode: d.managementMode, capability: d.focusCapability };
  }
  return {
    id: row.id,
    learnerId: row.learnerId,
    state: row.state,
    expiresAt: new Date(row.expiresAt).toISOString(),
    deviceId: row.deviceId,
    device,
    reassignFromLearnerId: row.reassignFromLearnerId,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/** Human-enterable 8-char code: FOCS-XXXX-XXXX-style (base32, no 0/O/1/I). */
function generateCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(DEVICE_PAIRING_CODE.length);
  let out = "";
  for (let i = 0; i < DEVICE_PAIRING_CODE.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
    if (i === 3) out += "-";
  }
  return out;
}

export function normalizePairingCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, "");
}

const hashCode = (code: string) => hashEnrollToken(normalizePairingCode(code));

async function expireIfOverdue(db: Db, row: s.FocusPairingCodeRow): Promise<s.FocusPairingCodeRow> {
  const OPEN = new Set(["code_minted", "device_connected"]);
  if (!OPEN.has(row.state) || new Date(row.expiresAt).getTime() > Date.now()) return row;
  const [updated] = await db
    .update(s.focusPairingCodes)
    .set({ state: "expired_code", resolvedAt: new Date() })
    .where(and(eq(s.focusPairingCodes.id, row.id), eq(s.focusPairingCodes.state, row.state)))
    .returning();
  return updated ?? row;
}

export interface MintPairingResult {
  pairing: FocusPairingView;
  /** Shown exactly once (code + QR carry the same value); only the hash is stored. */
  code: string;
}

/** Parent mints a single-use pairing code for (tenant, learner). Audited. */
export async function mintPairingCode(db: Db, actor: Actor, learnerId: string): Promise<MintPairingResult> {
  const code = generateCode();
  const [row] = await db
    .insert(s.focusPairingCodes)
    .values({
      tenantId: actor.tenantId,
      learnerId,
      codeHash: hashCode(code),
      state: "code_minted",
      createdBy: actor.id,
      expiresAt: new Date(Date.now() + DEVICE_PAIRING_CODE.ttlMinutes * 60_000),
    })
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_pair_mint",
    resource: `focus/pairing/${row.id}`,
    subjectId: learnerId,
    details: { ttlMinutes: DEVICE_PAIRING_CODE.ttlMinutes },
  });
  return { pairing: await toView(db, row), code };
}

/** Pending + recent pairings for one learner (lazy expiry applied). */
export async function listPairings(db: Db, tenantId: string, learnerId: string): Promise<FocusPairingView[]> {
  const rows = await db
    .select()
    .from(s.focusPairingCodes)
    .where(and(eq(s.focusPairingCodes.tenantId, tenantId), eq(s.focusPairingCodes.learnerId, learnerId)));
  const out: FocusPairingView[] = [];
  for (const row of rows) out.push(await toView(db, await expireIfOverdue(db, row)));
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Device capability subset persisted at pairing (counts only, never identities). */
export interface PairingDeviceReport {
  serial: string;
  model?: string;
  platform: "aivoos" | "android" | "ios";
  managementMode: string;
  capabilityReport?: {
    capability?: string;
    capabilityStatus?: string;
    appVersion?: string;
    osVersion?: string;
    iosSelection?: { apps: number; categories: number; domains: number };
  } | null;
}

export interface RedeemPairingResult {
  pairingId: string;
  deviceId: string;
  /** Returned exactly once for a NEWLY created device; null when the already-
   *  enrolled device redeemed with its own credentials (reassignment path). */
  deviceToken: string | null;
  state: "device_connected";
}

/**
 * Device redeems a pairing code → device_connected (single-use, guarded
 * flip). A factory-fresh BYOD device gets its device row + token here; an
 * ALREADY-ENROLLED device (device-authenticated call) attaches itself — the
 * reassignment path, still gated on parent confirmation. All failures are
 * ONE generic error (a prober can't distinguish wrong/expired/used codes or
 * duplicate hardware).
 */
export async function redeemPairingCode(
  db: Db,
  input: { code: string; report: PairingDeviceReport; existingDevice?: s.DeviceRow | null },
): Promise<RedeemPairingResult | { error: "PAIRING_DENIED" }> {
  const denied = { error: "PAIRING_DENIED" as const };
  const [row] = await db.select().from(s.focusPairingCodes).where(eq(s.focusPairingCodes.codeHash, hashCode(input.code)));
  if (!row) return denied;
  const settled = await expireIfOverdue(db, row);
  if (settled.state !== "code_minted") return denied;
  if (!DEVICE_MANAGEMENT_MODES.includes(input.report.managementMode as (typeof DEVICE_MANAGEMENT_MODES)[number])) return denied;

  let device = input.existingDevice ?? null;
  let deviceToken: string | null = null;

  if (device) {
    if (device.tenantId !== settled.tenantId) {
      // Cross-tenant redemption → generic denial, audited on the CODE's tenant.
      await db
        .update(s.focusPairingCodes)
        .set({ state: "denied", resolvedAt: new Date() })
        .where(and(eq(s.focusPairingCodes.id, settled.id), eq(s.focusPairingCodes.state, "code_minted")));
      await appendAudit(db, {
        tenantId: settled.tenantId,
        actorId: "system",
        actorRole: "system",
        action: "focus_pair_redeem",
        resource: `focus/pairing/${settled.id}`,
        subjectId: settled.learnerId,
        outcome: "Blocked",
        details: { reason: "tenant_mismatch" },
      });
      return denied;
    }
  } else {
    // Duplicate hardware identity: an enrolled, live device already claims
    // this serial — a fresh row would fork the identity. Generic denial.
    const [dupe] = await db
      .select()
      .from(s.devices)
      .where(and(eq(s.devices.tenantId, settled.tenantId), eq(s.devices.serial, input.report.serial)));
    if (dupe && dupe.enrollTokenHash !== "" && dupe.status !== "wiped") {
      await db
        .update(s.focusPairingCodes)
        .set({ state: "duplicate_hardware", resolvedAt: new Date() })
        .where(and(eq(s.focusPairingCodes.id, settled.id), eq(s.focusPairingCodes.state, "code_minted")));
      await appendAudit(db, {
        tenantId: settled.tenantId,
        actorId: "system",
        actorRole: "system",
        action: "focus_pair_redeem",
        resource: `focus/pairing/${settled.id}`,
        subjectId: settled.learnerId,
        outcome: "Blocked",
        details: { reason: "duplicate_hardware" },
      });
      return denied;
    }

    deviceToken = `aivofocus_${randomBytes(24).toString("base64url")}`;
    const rep = input.report.capabilityReport ?? {};
    [device] = await db
      .insert(s.devices)
      .values({
        tenantId: settled.tenantId,
        name: input.report.model?.trim() || "Family device",
        serial: input.report.serial,
        status: "compliant",
        enrollTokenHash: hashEnrollToken(deviceToken),
        platform: input.report.platform,
        deviceClass: input.report.platform === "aivoos" ? "aivo_pad" : "tablet",
        managementMode: input.report.managementMode,
        mdmProvider: "none",
        setupState: "device_connected",
        focusCapability: typeof rep.capability === "string" ? rep.capability : "unavailable",
        focusCapabilityStatus: typeof rep.capabilityStatus === "string" ? rep.capabilityStatus : "setup_incomplete",
        appVersion: typeof rep.appVersion === "string" ? rep.appVersion : "",
        osVersion: typeof rep.osVersion === "string" ? rep.osVersion : "",
      })
      .returning();
  }

  // Reassignment detection: the device already actively linked to a learner.
  const [activeLink] = await db
    .select()
    .from(s.learnerDeviceLinks)
    .where(and(eq(s.learnerDeviceLinks.deviceId, device.id), eq(s.learnerDeviceLinks.state, "active")));
  const reassignFrom = activeLink && activeLink.learnerId !== settled.learnerId ? activeLink.learnerId : null;

  // Counts-only capability snapshot (never tokens, names, or identities).
  const rep = input.report.capabilityReport ?? {};
  const snapshot = {
    platform: input.report.platform,
    managementMode: input.report.managementMode,
    capability: typeof rep.capability === "string" ? rep.capability : "unavailable",
    iosSelection:
      rep.iosSelection && typeof rep.iosSelection === "object"
        ? {
            apps: Number(rep.iosSelection.apps) || 0,
            categories: Number(rep.iosSelection.categories) || 0,
            domains: Number(rep.iosSelection.domains) || 0,
          }
        : null,
  };

  const [claimed] = await db
    .update(s.focusPairingCodes)
    .set({
      state: "device_connected",
      deviceId: device.id,
      capabilityReport: snapshot,
      reassignFromLearnerId: reassignFrom,
      connectedAt: new Date(),
    })
    .where(and(eq(s.focusPairingCodes.id, settled.id), eq(s.focusPairingCodes.state, "code_minted")))
    .returning();
  if (!claimed) {
    // Lost a concurrent redeem race — roll back our device row; winner keeps theirs.
    if (deviceToken) await db.delete(s.devices).where(eq(s.devices.id, device.id));
    return denied;
  }

  await appendAudit(db, {
    tenantId: settled.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "focus_pair_redeem",
    resource: `focus/pairing/${settled.id}`,
    subjectId: settled.learnerId,
    details: { platform: input.report.platform, managementMode: input.report.managementMode, reassign: Boolean(reassignFrom) },
  });
  return { pairingId: claimed.id, deviceId: device.id, deviceToken, state: "device_connected" };
}

export type ConfirmPairingError = "NOT_FOUND" | "NOT_CONNECTED" | "REASSIGN_CONFIRMATION_REQUIRED";

/**
 * Parent confirmation gate: creates the learner-device link, checks the
 * entitlement, and moves the pairing to setup_pending. Reassignment (device
 * linked to another learner) requires the explicit confirmReassign flag and
 * safely ends the device's active sessions first.
 */
export async function confirmPairing(
  db: Db,
  actor: Actor,
  args: { learnerId: string; pairingId: string; confirmReassign?: boolean },
): Promise<{ pairing: FocusPairingView; entitlementGranted: boolean } | { error: ConfirmPairingError }> {
  const [row] = await db
    .select()
    .from(s.focusPairingCodes)
    .where(
      and(
        eq(s.focusPairingCodes.tenantId, actor.tenantId),
        eq(s.focusPairingCodes.id, args.pairingId),
        eq(s.focusPairingCodes.learnerId, args.learnerId),
      ),
    );
  if (!row) return { error: "NOT_FOUND" };
  const settled = await expireIfOverdue(db, row);
  if (settled.state !== "device_connected" || !settled.deviceId) return { error: "NOT_CONNECTED" };
  const [device] = await db.select().from(s.devices).where(eq(s.devices.id, settled.deviceId));
  if (!device) return { error: "NOT_CONNECTED" };

  const [activeLink] = await db
    .select()
    .from(s.learnerDeviceLinks)
    .where(and(eq(s.learnerDeviceLinks.deviceId, device.id), eq(s.learnerDeviceLinks.state, "active")));
  const reassignFrom = activeLink && activeLink.learnerId !== args.learnerId ? activeLink.learnerId : null;
  if (reassignFrom && args.confirmReassign !== true) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_pair_confirm",
      resource: `focus/pairing/${settled.id}`,
      subjectId: args.learnerId,
      outcome: "Blocked",
      details: { reason: "reassign_confirmation_required" },
    });
    return { error: "REASSIGN_CONFIRMATION_REQUIRED" };
  }

  if (activeLink && reassignFrom) {
    // Safe reassignment: end active sessions FIRST, then close the old link.
    await safelyEndActiveFocusSessions(db, device, "device_removed", { actorId: actor.id, actorRole: actor.role });
    await db
      .update(s.learnerDeviceLinks)
      .set({ state: "removed", removedAt: new Date(), removedBy: actor.id })
      .where(and(eq(s.learnerDeviceLinks.id, activeLink.id), eq(s.learnerDeviceLinks.state, "active")));
    const removedPayload: FocusDeviceLinkPayload = { deviceId: device.id, learnerId: reassignFrom, actorId: actor.id };
    await publish(db, {
      type: EVENTS.FOCUS_DEVICE_REMOVED,
      tenantId: actor.tenantId,
      subjectId: reassignFrom,
      source: "focus",
      payload: removedPayload as unknown as Record<string, unknown>,
    });
  }

  if (!activeLink || reassignFrom) {
    await db.insert(s.learnerDeviceLinks).values({
      tenantId: actor.tenantId,
      deviceId: device.id,
      learnerId: args.learnerId,
      linkedBy: actor.id,
      state: "active",
    });
  }

  // Entitlement check AFTER the link (design: link succeeds either way; a
  // missing entitlement pauses protection with a purchase CTA, never a lie).
  const entitlement = await resolveLearnerFocusEntitlement(db, {
    tenantId: actor.tenantId,
    learnerId: args.learnerId,
    device,
  });

  const [learner] = await db
    .select({ firstName: s.learners.firstName, lastName: s.learners.lastName })
    .from(s.learners)
    .where(and(eq(s.learners.id, args.learnerId), eq(s.learners.tenantId, actor.tenantId)));

  await db
    .update(s.devices)
    .set({
      setupState: "setup_pending",
      entitlementSource: entitlement.source,
      assignedTo: learner ? `${learner.firstName} ${learner.lastName}`.trim() : device.assignedTo,
    })
    .where(eq(s.devices.id, device.id));

  const [confirmed] = await db
    .update(s.focusPairingCodes)
    .set({ state: "parent_confirmed", resolvedAt: new Date() })
    .where(and(eq(s.focusPairingCodes.id, settled.id), eq(s.focusPairingCodes.state, "device_connected")))
    .returning();
  if (!confirmed) return { error: "NOT_CONNECTED" };

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_pair_confirm",
    resource: `focus/pairing/${settled.id}`,
    subjectId: args.learnerId,
    details: { deviceId: device.id, entitlementGranted: entitlement.granted, entitlementSource: entitlement.source, reassignedFrom: reassignFrom ?? "" },
  });
  const linkedPayload: FocusDeviceLinkPayload = {
    deviceId: device.id,
    learnerId: args.learnerId,
    actorId: actor.id,
    reassignedFromLearnerId: reassignFrom,
  };
  await publish(db, {
    type: EVENTS.FOCUS_DEVICE_LINKED,
    tenantId: actor.tenantId,
    subjectId: args.learnerId,
    source: "focus",
    payload: linkedPayload as unknown as Record<string, unknown>,
  });

  return { pairing: await toView(db, confirmed), entitlementGranted: entitlement.granted };
}

/** Parent declines the connected device (or revokes a pending code). Audited. */
export async function resolvePairing(
  db: Db,
  actor: Actor,
  args: { learnerId: string; pairingId: string; action: "decline" | "revoke" },
): Promise<FocusPairingView | null> {
  const [row] = await db
    .select()
    .from(s.focusPairingCodes)
    .where(
      and(
        eq(s.focusPairingCodes.tenantId, actor.tenantId),
        eq(s.focusPairingCodes.id, args.pairingId),
        eq(s.focusPairingCodes.learnerId, args.learnerId),
      ),
    );
  if (!row) return null;
  const settled = await expireIfOverdue(db, row);
  const OPEN = new Set(["code_minted", "device_connected"]);
  if (!OPEN.has(settled.state)) return toView(db, settled);
  const next = args.action === "decline" ? "declined" : "revoked";
  const [updated] = await db
    .update(s.focusPairingCodes)
    .set({ state: next, resolvedAt: new Date() })
    .where(and(eq(s.focusPairingCodes.id, settled.id), eq(s.focusPairingCodes.state, settled.state)))
    .returning();
  if (!updated) return toView(db, settled);
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: `focus_pair_${args.action}`,
    resource: `focus/pairing/${args.pairingId}`,
    subjectId: args.learnerId,
  });
  return toView(db, updated);
}

/**
 * Remove the learner-device link (parent). Ends active sessions safely
 * first; the device row survives for re-pairing. Audited + event.
 */
export async function removeDeviceLink(
  db: Db,
  actor: Actor,
  args: { learnerId: string; deviceId: string },
): Promise<boolean> {
  const [link] = await db
    .select()
    .from(s.learnerDeviceLinks)
    .where(
      and(
        eq(s.learnerDeviceLinks.tenantId, actor.tenantId),
        eq(s.learnerDeviceLinks.deviceId, args.deviceId),
        eq(s.learnerDeviceLinks.learnerId, args.learnerId),
        eq(s.learnerDeviceLinks.state, "active"),
      ),
    );
  if (!link) return false;
  const [device] = await db.select().from(s.devices).where(eq(s.devices.id, args.deviceId));
  if (device) {
    await safelyEndActiveFocusSessions(db, device, "device_removed", { actorId: actor.id, actorRole: actor.role });
  }
  const [removed] = await db
    .update(s.learnerDeviceLinks)
    .set({ state: "removed", removedAt: new Date(), removedBy: actor.id })
    .where(and(eq(s.learnerDeviceLinks.id, link.id), eq(s.learnerDeviceLinks.state, "active")))
    .returning();
  if (!removed) return false;
  await db.update(s.devices).set({ setupState: "revoked", entitlementSource: "none", assignedTo: "Unassigned" }).where(eq(s.devices.id, args.deviceId));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_device_remove",
    resource: `focus/device/${args.deviceId}`,
    subjectId: args.learnerId,
  });
  const payload: FocusDeviceLinkPayload = { deviceId: args.deviceId, learnerId: args.learnerId, actorId: actor.id };
  await publish(db, {
    type: EVENTS.FOCUS_DEVICE_REMOVED,
    tenantId: actor.tenantId,
    subjectId: args.learnerId,
    source: "focus",
    payload: payload as unknown as Record<string, unknown>,
  });
  return true;
}
