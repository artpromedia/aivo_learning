import { z } from "zod";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import {
  FOCUS_PROTOCOL_VERSION,
  type FocusCapability,
  type FocusDeviceCommand,
  type FocusSyncResponse,
} from "@aivo/focus-contract";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { authenticateDevice } from "@/server/services/devices/policy";
import { applyCommandAck, deliverAgentCommands } from "@/server/services/devices/mdm";
import { resolveLearnerFocusEntitlement } from "@/server/services/focus/entitlement";
import { effectiveFocusPolicyForDevice, activeLinkedLearnerId } from "@/server/services/focus/policy";
import { activeFocusSession, focusSessionsAwaitingRecovery } from "@/server/services/focus/sessions";
import { deliverReleaseCommands } from "@/server/services/focus/release";
import {
  classifyFocusDeviceTier,
  clampDeviceFocusCapability,
  resolveFocusTenantRollout,
  type EffectiveEnforcementTier,
} from "@/server/services/focus/rollout";
import { isManagedAndroidLockCommand } from "@/server/services/focus/enrollment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CapabilityReport = z.object({
  platform: z.enum(["aivoos", "android", "ios"]),
  managementMode: z.string().min(1),
  capability: z.string().min(1),
  capabilityStatus: z.string().min(1),
  isDeviceOwner: z.boolean().default(false),
  lockTaskModeState: z.string().nullable().default(null),
  iosAuthorization: z.string().nullable().default(null),
  guidedAccess: z.string().nullable().default(null),
  /** iOS Family Controls selection COUNTS only — identities stay on-device. */
  iosSelection: z
    .object({ apps: z.number().int().min(0), categories: z.number().int().min(0), domains: z.number().int().min(0) })
    .nullable()
    .default(null),
  appVersion: z.string().max(32).default(""),
  appBuild: z.string().max(32).default(""),
  osVersion: z.string().max(64).default(""),
  aivoosVersion: z.string().max(64).nullable().default(null),
  securityPatch: z.string().max(32).nullable().default(null),
  lastFocusTestAt: z.string().nullable().default(null),
  lastFocusTestPassed: z.boolean().nullable().default(null),
});

const Body = z.object({
  protocolVersion: z.literal(FOCUS_PROTOCOL_VERSION),
  deviceId: z.string().min(1),
  capabilityReport: CapabilityReport,
  activeClientOperationId: z.string().nullable().default(null),
  commandCursor: z.string().nullable().default(null),
  appliedPolicyVersion: z.number().int().min(0).nullable().default(null),
  appliedPolicyChecksum: z.string().nullable().default(null),
  /** Additive extension: evidence-bearing acks for agent-channel commands
   *  (OTA installed, wipe executed, …). */
  commandAcks: z
    .array(
      z.object({
        id: z.string().min(1),
        state: z.enum(["device_acknowledged", "executing", "completed", "failed"]),
        detail: z.string().max(240).optional(),
      }),
    )
    .default([]),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/sync — Focus protocol v2 device sync (heartbeat +
 * reconciliation). Authenticated as the ENROLLED DEVICE. Persists the
 * capability/authorization snapshot (counts only, clamped to tenant-enabled
 * enforcement tiers), applies command acks (evidence), and answers with:
 * entitlement resolution, the effective focus policy envelope, the active
 * session, pending commands and server time.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: `device:${device.id}`, bucket: "device:focus-sync", limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }

    const now = new Date();
    const rep = parsed.data.capabilityReport;
    const rollout = await resolveFocusTenantRollout(device.tenantId);
    const deviceKind = classifyFocusDeviceTier(device);
    const clampedCap = clampDeviceFocusCapability(device, rep.capability, rollout);

    // Capability status truthfulness: "verified" is only recordable alongside
    // a passing protection test — an unproven claim is clamped to "testing".
    const capabilityStatus = rep.capabilityStatus === "verified" && rep.lastFocusTestPassed !== true ? "testing" : rep.capabilityStatus;
    await db
      .update(s.devices)
      .set({
        lastHeartbeatAt: now,
        focusCapability: clampedCap.capability,
        focusCapabilityStatus: capabilityStatus,
        isDeviceOwner: rep.isDeviceOwner,
        lockTaskState: rep.lockTaskModeState,
        iosAuthorization: rep.iosAuthorization,
        guidedAccess: rep.guidedAccess,
        iosSelectionApps: rep.iosSelection?.apps ?? null,
        iosSelectionCategories: rep.iosSelection?.categories ?? null,
        iosSelectionDomains: rep.iosSelection?.domains ?? null,
        appVersion: rep.appVersion,
        appBuild: rep.appBuild,
        osVersion: rep.osVersion,
        aivoosVersion: rep.aivoosVersion,
        securityPatch: rep.securityPatch,
        lastFocusTestAt: rep.lastFocusTestAt ? new Date(rep.lastFocusTestAt) : null,
        lastFocusTestPassed: rep.lastFocusTestPassed,
        policyVersionApplied: parsed.data.appliedPolicyVersion,
        policyChecksumApplied: parsed.data.appliedPolicyChecksum,
      })
      .where(eq(s.devices.id, device.id));

    // Evidence-gated command acknowledgements (OTA installed, wipe done, …).
    for (const ack of parsed.data.commandAcks ?? []) {
      await applyCommandAck(db, device, ack);
    }

    const active = await activeFocusSession(db, device);
    const linkedLearner = await activeLinkedLearnerId(db, device);
    const learnerId = linkedLearner ?? active?.learnerId ?? "";
    const entitlement = await resolveLearnerFocusEntitlement(db, {
      tenantId: device.tenantId,
      learnerId,
      device,
    });
    const policy = await effectiveFocusPolicyForDevice(db, device, { learnerId: learnerId || null });

    // Release commands + recovery channel ALWAYS stay live, even when Focus is
    // disabled or globally killed, so no device is ever left locked.
    const releaseCommands: FocusDeviceCommand[] = await deliverReleaseCommands(db, device);

    // If managed Android lock-task is disabled or killed while an Android
    // device reports LOCK_TASK_MODE_LOCKED, immediately instruct the agent to
    // release lock task and fall back to guard_only.
    if (
      deviceKind !== "aivo_pad" &&
      !rollout.focusManagedAndroid &&
      rep.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
    ) {
      releaseCommands.push({
        id: `managed-android-clamp-release:${device.id}`,
        kind: "focus_release",
        state: "delivered",
        issuedAt: now.toISOString(),
        payload: {
          sessionId: active?.id ?? null,
          reason: "managed_android_disabled",
        },
      });
    }

    const rawAgentRows = await deliverAgentCommands(db, device);
    const allowedAgentRows: s.DeviceCommandRow[] = [];
    for (const cmd of rawAgentRows) {
      if (deviceKind !== "aivo_pad" && !rollout.focusManagedAndroid && isManagedAndroidLockCommand(cmd.command)) {
        await db
          .update(s.deviceCommands)
          .set({ status: "cancelled", detail: "managed_android_disabled" })
          .where(eq(s.deviceCommands.id, cmd.id));
        await appendAudit(db, {
          tenantId: device.tenantId,
          actorId: "system",
          actorRole: "system",
          action: "mdm_dispatch",
          resource: `device/${device.id}/command/${cmd.id}`,
          subjectId: device.id,
          outcome: "Blocked",
          details: { command: cmd.command, reason: "managed_android_disabled" },
        });
        continue;
      }
      allowedAgentRows.push(cmd);
    }

    const effectiveEnforcementTier: EffectiveEnforcementTier =
      clampedCap.capability === "unavailable"
        ? (policy?.effectiveEnforcementTier ?? "guard_only")
        : clampedCap.effectiveEnforcementTier;

    const response: FocusSyncResponse & {
      effectiveCapability: FocusCapability;
      effectiveEnforcementTier: EffectiveEnforcementTier;
      agentCommands: unknown[];
    } = {
      protocolVersion: FOCUS_PROTOCOL_VERSION,
      serverTime: now.toISOString(),
      entitlement,
      policy,
      effectiveCapability: clampedCap.capability,
      effectiveEnforcementTier,
      activeSession: active
        ? {
            serverSessionId: active.id,
            clientOperationId: active.clientOperationId,
            state: active.state,
            localDeadline: active.localDeadline,
          }
        : null,
      commands: releaseCommands,
      commandCursor: now.toISOString(),
      // The recovery queue rides every sync: a device that died past its own
      // record still learns which operations the server holds unverified,
      // and the agent resumes the matching settlement.
      awaitingRecovery: (await focusSessionsAwaitingRecovery(db, device)).map((row) => ({
        serverSessionId: row.id,
        clientOperationId: row.clientOperationId,
        settledAt: row.settledAt,
      })),
      // Additive envelope extension: fleet commands riding the agent channel
      // (provider "none"); acknowledged via commandAcks with evidence.
      agentCommands: allowedAgentRows.map((c) => ({
        id: c.id,
        command: c.command,
        state: c.status,
        payload: c.payload ?? null,
        issuedAt: new Date(c.createdAt).toISOString(),
      })),
    };
    return ok(response);
  });
}
