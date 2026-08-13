/**
 * Signature binding rules (pure core).
 *
 * A signature binds to the EXACT immutable version content: the caller must
 * present the version's current `contentHash` back as `versionHash`, and a
 * mismatch (the version changed since the signer last saw it, or the client
 * is stale) is a hard 409 at the route layer, never a silent bind to
 * whatever the version is now.
 */

/** True when the presented hash no longer matches the version's current content hash. */
export function versionHashMismatch(providedHash: string, currentContentHash: string): boolean {
  return providedHash !== currentContentHash;
}

export interface TeamAuthority {
  role: string;
  relationshipBasis: string;
}

/**
 * Resolve the signer's authority basis from their ACTIVE team membership for
 * the exact role they are signing as. Returns null when no matching active
 * membership exists — the route refuses the signature rather than infer
 * authority from a bare role claim.
 */
export function resolveTeamAuthorityBasis(
  signerRole: string,
  memberships: readonly TeamAuthority[],
): string | null {
  const match = memberships.find((m) => m.role === signerRole);
  return match ? match.relationshipBasis : null;
}

/** Parent/guardian signers derive authority from the verified guardian relationship, not team membership. */
export function guardianAuthorityBasis(): string {
  return "verified guardian relationship";
}
