/**
 * The ONE signer-policy evaluator.
 *
 * Staff signature status, the activation gate, the activation commit and the
 * amendment saga's `signature_wait` all answer "is this exact content signed
 * by everyone who must sign it?" — they used to answer it four different
 * ways (any one valid signature at initial activation; person-only matching
 * in the saga and the status route). They now share this evaluator.
 *
 * A required signer is satisfied only by a signature that is, all at once:
 *   - `valid` (never voided / superseded);
 *   - on this exact version AND bound to its CURRENT content hash — a
 *     signature captured before an edit names content that no longer exists;
 *   - captured by that person, in the role their membership still holds.
 *
 * "Required" is read from the plan's ACTIVE team memberships at evaluation
 * time, so a signer who left the team stops being required and a signature
 * captured under a role the person no longer holds stops counting. Captured
 * receipts are never rewritten by this module: a signature that was valid at
 * capture stays on the record with the hash it was captured against; it
 * simply no longer satisfies the current content.
 */
import { and, eq } from "drizzle-orm";
import { spedSignatures, spedTeamMemberships } from "@aivo/db";

export interface SignerPolicyDbLike {
  select: (...args: never[]) => unknown;
}

export interface RequiredSigner {
  personId: string;
  role: string;
  signed: boolean;
  /** The satisfying signature, when `signed`. */
  signatureId: string | null;
  /** True when the person has a valid signature on this version for OTHER content — they must sign again. */
  resignRequired: boolean;
}

export interface SignerPolicyResult {
  versionId: string;
  contentHash: string;
  required: RequiredSigner[];
  /** Every required signer is satisfied on the exact current content. */
  complete: boolean;
  /** Valid signatures bound to the exact current content hash (any signer). */
  currentValidCount: number;
  /** Valid signatures on this version bound to an earlier content hash. */
  staleValidCount: number;
}

export interface SignatureFact {
  id: string;
  signerPersonId: string;
  signerRole: string;
  validity: string;
  versionHash: string;
}

export interface MembershipFact {
  personId: string;
  role: string;
}

/** Pure core — exported so the rule is unit-testable without a database. */
export function evaluateSignerFacts(
  versionId: string,
  contentHash: string,
  requiredMemberships: readonly MembershipFact[],
  signatures: readonly SignatureFact[],
): SignerPolicyResult {
  const valid = signatures.filter((s) => s.validity === "valid");
  const current = valid.filter((s) => s.versionHash === contentHash);
  const stale = valid.filter((s) => s.versionHash !== contentHash);
  const required: RequiredSigner[] = requiredMemberships.map((m) => {
    const match = current.find((s) => s.signerPersonId === m.personId && s.signerRole === m.role);
    return {
      personId: m.personId,
      role: m.role,
      signed: !!match,
      signatureId: match?.id ?? null,
      resignRequired: !match && stale.some((s) => s.signerPersonId === m.personId),
    };
  });
  return {
    versionId,
    contentHash,
    required,
    complete: required.every((r) => r.signed),
    currentValidCount: current.length,
    staleValidCount: stale.length,
  };
}

/**
 * Evaluate the signer policy for `versionId` against `contentHash`. Pass the
 * hash the caller is acting on (the one it validated / is about to commit),
 * not a fresh read, so the verdict is about that exact content.
 */
export async function evaluateSignerPolicy(
  db: SignerPolicyDbLike,
  input: { planId: string; versionId: string; contentHash: string },
): Promise<SignerPolicyResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const memberships: MembershipFact[] = await dbAny
    .select({ personId: spedTeamMemberships.personId, role: spedTeamMemberships.role })
    .from(spedTeamMemberships)
    .where(and(eq(spedTeamMemberships.planId, input.planId), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true)));
  const signatures: SignatureFact[] = await dbAny
    .select({
      id: spedSignatures.id,
      signerPersonId: spedSignatures.signerPersonId,
      signerRole: spedSignatures.signerRole,
      validity: spedSignatures.validity,
      versionHash: spedSignatures.versionHash,
    })
    .from(spedSignatures)
    .where(eq(spedSignatures.versionId, input.versionId));
  return evaluateSignerFacts(input.versionId, input.contentHash, memberships, signatures);
}

/**
 * Activation's signature verdict: every required signer satisfied AND at
 * least one valid signature on the exact content (a plan with no required
 * signer on its roster is still never activated unsigned).
 */
export function signerPolicyAllowsActivation(result: SignerPolicyResult): { ok: boolean; finding?: string } {
  if (result.currentValidCount === 0) {
    return {
      ok: false,
      finding:
        result.staleValidCount > 0
          ? "Signatures on this version were captured against earlier content — the current content must be signed again."
          : "No valid signature bound to this exact version's content hash.",
    };
  }
  const missing = result.required.filter((r) => !r.signed);
  if (missing.length > 0) {
    const resign = missing.filter((r) => r.resignRequired).length;
    return {
      ok: false,
      finding: `${missing.length} required signer(s) have not signed this exact content (${missing.map((r) => r.role).join(", ")})${resign > 0 ? ` — ${resign} signed earlier content and must sign again` : ""}.`,
    };
  }
  return { ok: true };
}
