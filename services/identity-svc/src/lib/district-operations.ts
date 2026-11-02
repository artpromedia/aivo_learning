/**
 * identity-svc glue for district/school admin mutations that return an
 * OperationReceipt (redesign addendum C2, workstream WS4).
 *
 * Each mutation runs through @aivo/db `runAdminOperation`, so the state
 * change, its hash-chained admin_audit_log row and the operation_receipts
 * row commit in ONE transaction (an audit failure rolls the mutation back).
 * The response keeps its existing fields and gains, additively:
 *
 *   - `operation`: the AdminOperationSummary (same as other identity-svc
 *     lifecycle mutations), and
 *   - `receipt`:   `{ operationId, actor:{id,displayName}, at, result,
 *                    auditStatus, auditRef, … }` — displayName is a name or
 *                    email, or null, never an id.
 */
import type { AdminOperationActor } from "@aivo/admin-contracts";

/** Both principals from the verified claims (impersonation never collapses
 *  into the subject). */
export function districtOperationActors(user: {
  sub: string;
  role: string;
  email?: string;
  name?: string;
  impersonatedBy?: string;
}): { actor: AdminOperationActor; impersonator: AdminOperationActor | null } {
  return {
    actor: {
      id: user.sub,
      role: user.role,
      name: user.name ?? null,
      email: user.email ?? null,
    },
    impersonator: user.impersonatedBy ? { id: user.impersonatedBy, role: "PLATFORM_ADMIN" } : null,
  };
}

/** Bounded Idempotency-Key header, when the client sent one. */
export function idempotencyKeyFrom(req: { headers: Record<string, unknown> }): string | null {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

/** A replayed idempotent response marks its operation summary. */
export function replayWithFlag(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const b = body as Record<string, unknown>;
  const operation = b.operation;
  if (!operation || typeof operation !== "object") return body;
  return { ...b, operation: { ...(operation as Record<string, unknown>), replayed: true } };
}
