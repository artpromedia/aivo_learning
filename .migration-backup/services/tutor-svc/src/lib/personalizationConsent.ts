/**
 * Optional-memory (ai_personalization) consent resolver — A07.
 *
 * Tutor memory MUST be gated on a CURRENT server decision from the canonical
 * purpose-specific consent ledger (`consents`, data-governance), never on a
 * client-declared session-body boolean. This resolves the latest
 * `ai_personalization` decision for the learner and applies both gates the
 * ledger models: `granted` AND not revoked AND inside its effective window.
 *
 * Fail-closed: no record, declined, expired, revoked, or a lookup error all
 * yield `allowed: false`. This is separate from the core learning-profile
 * permission — absent optional-memory consent still leaves ordinary
 * profile-based practice working; it only turns off memory reads/writes.
 */
import { and, desc, eq } from "drizzle-orm";
import { consents } from "@aivo/db";

export interface MemoryConsentDecision {
  allowed: boolean;
  recordId: string | null;
  grantedAt: Date | null;
  effectiveUntil: Date | null;
  reason: "granted" | "revoked" | "expired" | "declined" | "not_yet_effective" | "no_record" | "no_learner" | "error";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveMemoryConsent(args: {
  db: any;
  learnerId: string;
  tenantId?: string;
  now?: Date;
}): Promise<MemoryConsentDecision> {
  const base = { recordId: null, grantedAt: null, effectiveUntil: null } as const;
  if (!args.learnerId || !UUID_RE.test(args.learnerId)) {
    return { allowed: false, ...base, reason: "no_learner" };
  }
  const now = args.now ?? new Date();
  try {
    // The LATEST decision wins — a later revoke/decline supersedes an earlier
    // grant. subject_id is a learner uuid (globally unique), so it is already
    // tenant-scoped without a tenant filter.
    const rows = await args.db
      .select()
      .from(consents)
      .where(and(eq(consents.subjectId, args.learnerId), eq(consents.consentType, "ai_personalization")))
      .orderBy(desc(consents.createdAt))
      .limit(1);
    const row = rows[0];
    if (!row) return { allowed: false, ...base, reason: "no_record" };

    const revoked = row.revokedAt != null;
    const expired = row.effectiveUntil != null && new Date(row.effectiveUntil).getTime() <= now.getTime();
    const notYet = row.effectiveFrom != null && new Date(row.effectiveFrom).getTime() > now.getTime();
    const allowed = row.granted === true && !revoked && !expired && !notYet;
    const reason: MemoryConsentDecision["reason"] = allowed
      ? "granted"
      : revoked
        ? "revoked"
        : expired
          ? "expired"
          : notYet
            ? "not_yet_effective"
            : row.granted === true
              ? "no_record"
              : "declined";
    return {
      allowed,
      recordId: row.id ?? null,
      grantedAt: row.createdAt ? new Date(row.createdAt) : null,
      effectiveUntil: row.effectiveUntil ? new Date(row.effectiveUntil) : null,
      reason,
    };
  } catch {
    // Fail closed — a governance-ledger read error never enables memory.
    return { allowed: false, ...base, reason: "error" };
  }
}
