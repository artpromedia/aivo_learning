/**
 * Device-token store for user-addressed push.
 *
 * Resolves a userId to the FCM/APNs `PushTarget`s the push-router needs,
 * upserts on (re-)registration, and prunes tokens the provider reports as
 * invalid. Backed by the `device_tokens` Postgres table.
 */
import { and, eq, inArray } from "drizzle-orm";
import { deviceTokens } from "@aivo/db";
import type { PushTarget, DeviceTokenKind } from "../providers/push-router.js";

export interface RegisterDeviceInput {
  userId: string;
  token: string;
  kind: DeviceTokenKind;
  platform?: string | null;
  topic?: string | null;
}

/** Register or refresh a device token (upsert by the globally-unique token). */
export async function registerDeviceToken(db: any, input: RegisterDeviceInput): Promise<void> {
  await db
    .insert(deviceTokens)
    .values({
      userId: input.userId,
      token: input.token,
      kind: input.kind,
      platform: input.platform ?? null,
      topic: input.topic ?? null,
      lastSeenAt: new Date(),
    })
    .onConflictDoUpdate({
      target: deviceTokens.token,
      set: {
        userId: input.userId,
        kind: input.kind,
        platform: input.platform ?? null,
        topic: input.topic ?? null,
        lastSeenAt: new Date(),
      },
    });
}

/** Resolve a user's registered devices into push-router targets. */
export async function listDeviceTargets(db: any, userId: string): Promise<PushTarget[]> {
  const rows = await db.select().from(deviceTokens).where(eq(deviceTokens.userId, userId));
  return rows.map((r: any) => ({
    token: r.token as string,
    kind: r.kind as DeviceTokenKind,
    ...(r.topic ? { topic: r.topic as string } : {}),
  }));
}

/** Unregister a token, but only if it belongs to the caller. Returns true if removed. */
export async function deleteDeviceToken(db: any, userId: string, token: string): Promise<boolean> {
  const removed = await db
    .delete(deviceTokens)
    .where(and(eq(deviceTokens.token, token), eq(deviceTokens.userId, userId)))
    .returning({ id: deviceTokens.id });
  return removed.length > 0;
}

/** Prune tokens the provider reported as invalid (revoked/expired). */
export async function deleteInvalidTokens(db: any, tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await db.delete(deviceTokens).where(inArray(deviceTokens.token, tokens));
}

export interface PushMessage {
  title: string;
  body?: string;
  /** String-valued payload (push providers require string data). Used for the
   *  deep-link target + event metadata on tap. */
  data?: Record<string, string>;
}

/**
 * Fan a notification out to all of a user's registered devices, pruning any
 * tokens the provider reports invalid. Best-effort + safe: returns `{sent:0,
 * devices:0}` when the user has no devices (e.g. push not yet enabled on the
 * client), and never throws — callers (e.g. the in-app-notify chokepoint) push
 * alongside email/in-app as an enhancement, never a dependency.
 */
export async function pushToUser(
  db: any,
  userId: string,
  msg: PushMessage,
): Promise<{ sent: number; devices: number; pruned: number }> {
  try {
    const targets = await listDeviceTargets(db, userId);
    if (targets.length === 0) return { sent: 0, devices: 0, pruned: 0 };
    const { defaultPushRouter } = await import("../providers/push-router.js");
    const results = await defaultPushRouter.send(targets, {
      title: msg.title,
      body: msg.body,
      data: msg.data,
    });
    const invalid = results.filter((r) => r.invalidToken).map((r) => r.token);
    if (invalid.length) await deleteInvalidTokens(db, invalid);
    return { sent: results.filter((r) => r.ok).length, devices: targets.length, pruned: invalid.length };
  } catch {
    return { sent: 0, devices: 0, pruned: 0 };
  }
}
