/**
 * Recovery code service: generate / store / verify single-use recovery codes
 * for an MFA-enabled user. Stored as argon2id hashes of the canonical
 * (uppercase, dash-stripped) code. Returns plaintext only at generation.
 */
import { eq, and, isNull } from "drizzle-orm";
import argon2 from "argon2";
import { mfaRecoveryCodes } from "@aivo/db";
import { generateRecoveryCodes, canonicalizeRecoveryCode } from "@aivo/security";

export const RECOVERY_CODE_COUNT = 10;

export async function regenerateRecoveryCodes(db: any, userId: string): Promise<string[]> {
  const { plain, canonical } = generateRecoveryCodes(RECOVERY_CODE_COUNT);
  // Invalidate every existing code (used or not) so we never have two active sets.
  await db.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
  const rows = await Promise.all(
    canonical.map(async (c) => ({
      userId,
      codeHash: await argon2.hash(c),
    })),
  );
  await db.insert(mfaRecoveryCodes).values(rows);
  return plain;
}

export async function countActiveRecoveryCodes(db: any, userId: string): Promise<number> {
  const rows = await db
    .select()
    .from(mfaRecoveryCodes)
    .where(and(eq(mfaRecoveryCodes.userId, userId), isNull(mfaRecoveryCodes.usedAt)));
  return rows.length;
}

/**
 * Phase 1 of redemption: find the active code row matching `rawInput`
 * WITHOUT consuming it. We have to scan-and-verify because argon2 hashes
 * are salted — recovery code volume per user is fixed (10), so the cost is
 * bounded. Returns the row id, or null when nothing matches.
 *
 * Split from consumption (red-team round 5): the MFA mint boundary must
 * burn the code INSIDE the same transaction that re-authorizes the locked
 * user row and mints the session, so a refused or failed mint leaves the
 * code redeemable.
 */
export async function findRedeemableRecoveryCode(
  db: any,
  userId: string,
  rawInput: string,
): Promise<string | null> {
  const canonical = canonicalizeRecoveryCode(rawInput);
  if (canonical.length !== 12) return null;
  const rows = await db
    .select()
    .from(mfaRecoveryCodes)
    .where(and(eq(mfaRecoveryCodes.userId, userId), isNull(mfaRecoveryCodes.usedAt)));
  for (const row of rows) {
    let ok = false;
    try {
      ok = await argon2.verify(row.codeHash, canonical);
    } catch {
      ok = false;
    }
    if (ok) return row.id;
  }
  return null;
}

/**
 * Phase 2: mark a matched code used. Guarded on `usedAt IS NULL` so a
 * concurrent redemption of the same code loses deterministically — returns
 * false when another transaction burned it first.
 */
export async function consumeRecoveryCode(db: any, codeId: string): Promise<boolean> {
  const updated = await db
    .update(mfaRecoveryCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(mfaRecoveryCodes.id, codeId), isNull(mfaRecoveryCodes.usedAt)))
    .returning({ id: mfaRecoveryCodes.id });
  return updated.length > 0;
}

/**
 * One-shot verify-and-consume, composed from the two phases above. Only
 * for callers that have no mint boundary to defer consumption to.
 */
export async function redeemRecoveryCode(
  db: any,
  userId: string,
  rawInput: string,
): Promise<boolean> {
  const codeId = await findRedeemableRecoveryCode(db, userId, rawInput);
  if (!codeId) return false;
  return consumeRecoveryCode(db, codeId);
}
