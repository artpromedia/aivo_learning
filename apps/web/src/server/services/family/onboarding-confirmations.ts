/**
 * The welcome screen's confirmations: the terms and the guardian attestation,
 * each its OWN versioned record (never one checkbox standing in for both).
 *
 * identity-svc owns them (`POST/GET /api/users/me/onboarding-confirmations`,
 * one `{ kind, documentVersion }` per call) whenever it is configured; the
 * web's local table (0071) holds them only in the identity-unconfigured
 * development and e2e topology. Recording the same kind and version twice is
 * idempotent, so a retried save never creates a duplicate.
 */
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { userOnboardingConfirmations } from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";

export const CONFIRMATION_KINDS = ["terms", "guardian_attestation"] as const;
export type ConfirmationKind = (typeof CONFIRMATION_KINDS)[number];

export interface ConfirmationInput {
  kind: ConfirmationKind;
  documentVersion: string;
}

export interface ConfirmationRecord {
  kind: ConfirmationKind;
  documentVersion: string;
  /** ISO timestamp; null only when identity-svc accepted without returning one. */
  acceptedAt: string | null;
}

/** identity-svc's rule (routes/onboarding-confirmations.ts), so both stores accept the same versions. */
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/;

export type ConfirmationRefusal = {
  code: "INVALID_CONFIRMATION_KIND" | "INVALID_DOCUMENT_VERSION";
  message: string;
  /** Only for the BFF-only list shape: the same kind twice in one request. */
  detail?: "duplicate";
};

export type ParsedConfirmations = { ok: true; items: ConfirmationInput[] } | ({ ok: false } & ConfirmationRefusal);

const KIND_MESSAGE = `kind must be one of ${CONFIRMATION_KINDS.join(", ")}.`;
const VERSION_MESSAGE = "documentVersion is required: up to 64 letters, digits, dots, dashes, underscores, colons or pluses.";

function isKind(v: unknown): v is ConfirmationKind {
  return typeof v === "string" && (CONFIRMATION_KINDS as readonly string[]).includes(v);
}

/**
 * `{ kind, documentVersion }` (identity-svc's shape) or `{ confirmations:
 * [{ kind, documentVersion }, …] }`. Refusals use identity-svc's codes,
 * INVALID_CONFIRMATION_KIND and INVALID_DOCUMENT_VERSION.
 */
export function parseConfirmations(body: unknown): ParsedConfirmations {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const raw = Array.isArray(b.confirmations) ? b.confirmations : [b];
  if (raw.length === 0) return { ok: false, code: "INVALID_CONFIRMATION_KIND", message: KIND_MESSAGE };
  const items: ConfirmationInput[] = [];
  for (const entry of raw) {
    const e = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    if (!isKind(e.kind)) return { ok: false, code: "INVALID_CONFIRMATION_KIND", message: KIND_MESSAGE };
    const version = typeof e.documentVersion === "string" ? e.documentVersion.trim() : "";
    if (!VERSION.test(version)) return { ok: false, code: "INVALID_DOCUMENT_VERSION", message: VERSION_MESSAGE };
    if (items.some((i) => i.kind === e.kind)) {
      return { ok: false, code: "INVALID_CONFIRMATION_KIND", message: "Send each kind once per request.", detail: "duplicate" };
    }
    items.push({ kind: e.kind, documentVersion: version });
  }
  return { ok: true, items };
}

/** Normalize identity-svc's record (`{ confirmation: {...} }` or the record itself). */
export function readIdentityConfirmation(json: unknown, requested?: ConfirmationInput): ConfirmationRecord | null {
  const body = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const rec = body.confirmation && typeof body.confirmation === "object" ? (body.confirmation as Record<string, unknown>) : body;
  const kind = isKind(rec.kind) ? rec.kind : requested?.kind;
  const documentVersion = typeof rec.documentVersion === "string" ? rec.documentVersion : requested?.documentVersion;
  if (!kind || !documentVersion) return null;
  const acceptedAt = typeof rec.acceptedAt === "string" ? rec.acceptedAt : null;
  return { kind, documentVersion, acceptedAt };
}

export function readIdentityConfirmationList(json: unknown): ConfirmationRecord[] | null {
  const body = json && typeof json === "object" ? (json as Record<string, unknown>) : null;
  const list = Array.isArray(body?.confirmations) ? body!.confirmations : Array.isArray(json) ? (json as unknown[]) : null;
  if (!list) return null;
  return list.map((r) => readIdentityConfirmation(r)).filter((r): r is ConfirmationRecord => r !== null);
}

const toRecord = (row: { kind: string; documentVersion: string; acceptedAt: Date }): ConfirmationRecord => ({
  kind: row.kind as ConfirmationKind,
  documentVersion: row.documentVersion,
  acceptedAt: row.acceptedAt.toISOString(),
});

/** Local store (identity-svc unconfigured): one row per kind and version, idempotent. */
export async function recordLocalConfirmations(
  db: Db,
  actor: { id: string; role: string; tenantId: string },
  items: ConfirmationInput[],
): Promise<ConfirmationRecord[]> {
  const out: ConfirmationRecord[] = [];
  for (const item of items) {
    const inserted = await db
      .insert(userOnboardingConfirmations)
      .values({ tenantId: actor.tenantId, userId: actor.id, kind: item.kind, documentVersion: item.documentVersion })
      .onConflictDoNothing()
      .returning();
    const [row] = inserted.length
      ? inserted
      : await db
        .select()
        .from(userOnboardingConfirmations)
        .where(and(
          eq(userOnboardingConfirmations.tenantId, actor.tenantId),
          eq(userOnboardingConfirmations.userId, actor.id),
          eq(userOnboardingConfirmations.kind, item.kind),
          eq(userOnboardingConfirmations.documentVersion, item.documentVersion),
        ))
        .limit(1);
    if (inserted.length) {
      await appendAudit(db, {
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "onboarding_confirmation_recorded",
        resource: `onboarding-confirmation/${row.id}`,
        subjectId: actor.id,
        details: { kind: item.kind, documentVersion: item.documentVersion },
      });
    }
    out.push(toRecord(row));
  }
  return out;
}

export async function listLocalConfirmations(db: Db, actor: { id: string; tenantId: string }): Promise<ConfirmationRecord[]> {
  const rows = await db
    .select()
    .from(userOnboardingConfirmations)
    .where(and(eq(userOnboardingConfirmations.tenantId, actor.tenantId), eq(userOnboardingConfirmations.userId, actor.id)))
    .orderBy(asc(userOnboardingConfirmations.acceptedAt));
  return rows.map(toRecord);
}
