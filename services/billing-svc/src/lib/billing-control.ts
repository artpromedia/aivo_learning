import { createHash } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import {
  platformNoQuerySchema, platformProofHeadersSchema, platformMutationOutcomeFor,
  type PlatformProofHeaders,
} from "@aivo/admin-contracts";
import { Permission, hasEffectivePermission } from "@aivo/security/permissions";
import type { JWTPayload } from "@aivo/security";

export type Store = { execute(query: SQL): Promise<unknown> };
export async function rows<T>(db: Store, query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  const list = Array.isArray(result) ? result : (result as { rows?: unknown })?.rows;
  if (!Array.isArray(list)) throw new Error("invalid_owner_response");
  return list as T[];
}
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function permitted(user: JWTPayload, permissions: readonly Permission[]) {
  return user.role === "PLATFORM_ADMIN" && !!user.sub && !!user.sid &&
    !user.imp && !user.impersonatedBy && !user.act &&
    (user.permissions === undefined || (Array.isArray(user.permissions) &&
      user.permissions.every((p) => typeof p === "string"))) &&
    permissions.every((p) => hasEffectivePermission(user.role, user.permissions ?? null, p));
}

export function parseHeaders(headers: Record<string, unknown>) {
  const raw = headers["if-match"];
  const expectedVersion = typeof raw === "string" && /^"[^"]+"$/.test(raw) ? raw.slice(1, -1) : raw;
  return platformProofHeadersSchema.safeParse({ expectedVersion, idempotencyKey: headers["idempotency-key"] });
}
export function validQuery(query: unknown) {
  return platformNoQuerySchema.safeParse(query).success;
}
export function readEnvelope(source: string, state: "ok" | "empty" | "not_configured" | "permission_limited" | "unavailable",
  data: unknown = null, reasonCode: string | null = null) {
  return { source, state, readAt: new Date().toISOString(), sourceAsOf: null, data, reasonCode, missingSources: [] };
}
export type Refusal = { status: number; code: string };
export type CommandContext = {
  actor: JWTPayload; proof: PlatformProofHeaders; action: string; fingerprint: string;
};
export function replay(ctx: CommandContext, record: { request_digest: string; receipt: unknown }, resourceRef?: string) {
  if (record.request_digest !== ctx.fingerprint) return { status: 409, code: "idempotency_conflict" };
  const wire = platformMutationOutcomeFor({
    actionKey: ctx.action, actorId: ctx.actor.sub, impersonatorId: null, resourceRef,
  }).safeParse(record.receipt);
  if (!wire.success) return { status: 503, code: "invalid_receipt" };
  return { status: 200, code: "replayed", body: wire.data };
}
