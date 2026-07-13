import { desc } from "drizzle-orm";
import { oidcSigningKeys } from "@aivo/db";
import type { LtiDb } from "./persistence.js";

/**
 * Public JWK set for AIVO's tool-side LTI messages (deep-linking responses,
 * AGS client assertions). Backed by the `oidc_signing_keys` table
 * (migration 0044) — the same key store identity-svc's OIDC provider
 * publishes at /oidc/jwks.json (services/identity-svc/src/routes/
 * oidc-provider.ts owns key creation + rotation via POST /oidc/rotate).
 *
 * Rotation contract: the ACTIVE row signs new messages; rotated (inactive)
 * rows stay published for {@link ROTATION_GRACE_MS} after `rotated_at` so a
 * platform can still verify messages signed just before a rotation. Only the
 * `public_jwk` column is ever served — private material never leaves the row.
 */
export const ROTATION_GRACE_MS = 30 * 24 * 3_600_000;

export interface PublicJwk {
  kty?: string;
  kid?: string;
  use?: string;
  alg?: string;
  [claim: string]: unknown;
}

/**
 * List the publishable public JWKs: every active key plus rotated keys still
 * inside the grace window. Rows without a `public_jwk` are skipped rather
 * than leaking the private `jwk`.
 *
 * The eligibility filter runs in code (the key table stays a handful of rows
 * by construction — rotation retires, it doesn't accumulate) so the grace
 * rule is directly unit-testable.
 */
export async function listPublicSigningJwks(
  db: LtiDb,
  now: Date = new Date(),
): Promise<PublicJwk[]> {
  const graceCutoff = now.getTime() - ROTATION_GRACE_MS;
  const rows = await db
    .select({
      publicJwk: oidcSigningKeys.publicJwk,
      active: oidcSigningKeys.active,
      rotatedAt: oidcSigningKeys.rotatedAt,
    })
    .from(oidcSigningKeys)
    .orderBy(desc(oidcSigningKeys.createdAt));
  return rows
    .filter((r) => {
      if (r.active) return true;
      const rotatedAt =
        r.rotatedAt instanceof Date ? r.rotatedAt.getTime() : r.rotatedAt ? Date.parse(String(r.rotatedAt)) : NaN;
      return Number.isFinite(rotatedAt) && rotatedAt > graceCutoff;
    })
    .map((r) => r.publicJwk as PublicJwk | null)
    .filter((jwk): jwk is PublicJwk => Boolean(jwk && typeof jwk === "object"));
}
