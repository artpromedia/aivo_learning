/**
 * Focus entitlement resolver (Phase 4, device side). Resolution order:
 *
 *   1. Verified Aivo Pad device (management_mode='aivo_pad', enrollment token
 *      live, not wiped/quarantined) → GRANTED, source `device_included` —
 *      device-scoped; NEVER materializes a subscription row.
 *   2. Enterprise contract inclusion → GRANTED, source `contract`.
 *   3. Consumer subscription active → GRANTED (stripe/apple/google origin).
 *   4. Grace / billing-retry (ADDON_GRANTING_STATUSES) → GRANTED — a billing
 *      hiccup never punishes the learner.
 *   5. Otherwise → FOCUS_ENTITLEMENT_DENIED (fail closed).
 *
 * Sources 2–4 read the LOCAL focus_addon_entitlements projection — the
 * durable product of focus.addon.* events, which billing-svc (Apple ASN /
 * Play RTDN / contract provisioning) and the BFF Stripe webhook seam publish
 * only after a REAL rail confirmation. Choice documented: the device hot
 * path never makes a synchronous cross-service call — the projection is the
 * same eventually-consistent truth the viaService BFF fallback would return,
 * without a network dependency that could strand a child's session start.
 *
 * Fail-closed: ANY read error resolves to denied + reconciliationDelayed —
 * the UI may say "checking", but enforcement claims are never enabled by an
 * error, a pending row, or a stale grace window.
 */
import { and, eq } from "drizzle-orm";
import {
  ADDON_GRANTING_STATUSES,
  FOCUS_ENTITLEMENT_DENIED,
  isAddOnSubscriptionStatus,
  type AddOnSubscriptionStatus,
  type FocusEntitlementResolution,
} from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";

const GRANTING = new Set<AddOnSubscriptionStatus>(ADDON_GRANTING_STATUSES);

/**
 * A verified Aivo Pad: enrolled (token live), Pad-managed, not wiped/
 * quarantined — AND created by the server-controlled provisioning chain
 * (enrollment_provenance = admin_enrollment). The provenance check is the
 * F07 repair: a managementMode string alone is not authority, because BYOD
 * pairing historically persisted client-claimed modes; capability telemetry
 * and pairing claims must never mint hardware-included entitlement.
 */
export function isVerifiedAivoPad(
  device:
    | Pick<s.DeviceRow, "managementMode" | "enrollmentProvenance" | "enrollTokenHash" | "status" | "quarantined">
    | null
    | undefined,
): boolean {
  return Boolean(
    device &&
      device.managementMode === "aivo_pad" &&
      device.enrollmentProvenance === "admin_enrollment" &&
      device.enrollTokenHash !== "" &&
      device.status !== "wiped" &&
      !device.quarantined,
  );
}

export interface ResolveFocusEntitlementArgs {
  tenantId: string;
  learnerId: string;
  /** The device asking (device-scoped Pad inclusion). Omit for web surfaces. */
  device?: s.DeviceRow | null;
}

export async function resolveLearnerFocusEntitlement(
  db: Db,
  { tenantId, learnerId, device }: ResolveFocusEntitlementArgs,
): Promise<FocusEntitlementResolution> {
  try {
    // 1 — Verified Aivo Pad inclusion (device-scoped; no subscription row).
    if (isVerifiedAivoPad(device)) {
      return {
        granted: true,
        decision: "device_included",
        source: "device_included",
        status: null,
        validUntil: null,
        reconciliationDelayed: false,
      };
    }

    const [row] = await db
      .select()
      .from(s.focusAddonEntitlements)
      .where(
        and(
          eq(s.focusAddonEntitlements.tenantId, tenantId),
          eq(s.focusAddonEntitlements.learnerId, learnerId),
          eq(s.focusAddonEntitlements.addOnId, "focus"),
        ),
      );
    if (!row || !isAddOnSubscriptionStatus(row.status)) return { ...FOCUS_ENTITLEMENT_DENIED };

    const status = row.status;
    const now = Date.now();
    const periodEnd = row.currentPeriodEnd ? new Date(row.currentPeriodEnd).getTime() : null;
    const graceEnd = row.graceExpiresAt ? new Date(row.graceExpiresAt).getTime() : null;

    // 2 — Enterprise contract inclusion (billing-svc-provisioned projection).
    if (row.origin === "contract" && GRANTING.has(status)) {
      return {
        granted: true,
        decision: "enterprise_contract",
        source: "contract",
        status,
        validUntil: periodEnd,
        reconciliationDelayed: false,
      };
    }

    // 3 — Consumer subscription, plainly active.
    if (status === "active" && GRANTING.has(status)) {
      return {
        granted: true,
        decision: "consumer_active",
        source: row.origin as FocusEntitlementResolution["source"],
        status,
        validUntil: periodEnd,
        reconciliationDelayed: false,
      };
    }

    // 4 — Grace / billing retry keep Focus on until the grace window closes
    //     (lazily honored on read; a lapsed window fails closed).
    if (GRANTING.has(status)) {
      const windowEnd = graceEnd ?? periodEnd;
      if (windowEnd === null || windowEnd > now) {
        return {
          granted: true,
          decision: "consumer_grace",
          source: row.origin as FocusEntitlementResolution["source"],
          status,
          validUntil: windowEnd,
          reconciliationDelayed: false,
        };
      }
    }

    // 5 — Denied. `pending` NEVER grants and NEVER claims enforcement; it only
    //     flags that reconciliation is still in flight so UIs can say "checking".
    return { ...FOCUS_ENTITLEMENT_DENIED, status, reconciliationDelayed: status === "pending" };
  } catch (err) {
    // Upstream/projection read failure → denied, flagged as delayed. The
    // session engine must treat this as "not entitled right now" — no
    // enforcement claim is ever derived from an error path.
    console.error("[focus] entitlement resolution failed (fail closed):", err instanceof Error ? err.message : err);
    return { ...FOCUS_ENTITLEMENT_DENIED, reconciliationDelayed: true };
  }
}
