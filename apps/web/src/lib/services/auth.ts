/**
 * BFF service-token minting (M4 auth).
 *
 * Mirrors `@aivo/security` `signJWT` EXACTLY — RS256, issuer "aivo:identity-svc", claims
 * {sub, tenantId, role, availableRoles} — so the migrated services' `verifyJWT` accepts tokens the
 * BFF mints on behalf of the logged-in session. We sign with `jose` directly rather than importing
 * @aivo/security to keep its AWS SDK dependency out of the web bundle; parity is proven by booting a
 * real service against the shared keypair (see docs/migration/WIRING-REPORT.md).
 *
 * Keys are shared with the services via JWT_PRIVATE_KEY (this side) / JWT_PUBLIC_KEY (services),
 * or a common JWT_KEY_DIR. With no signing key configured we mint nothing — public routes still
 * work and authenticated ones get a clean 401, exactly as before.
 *
 * Until real login lands (identity-svc/sso), tenantId is resolved from the mock user directory.
 */
import * as jose from "jose";
import { MOCK_USERS } from "@/lib/auth/users";
import type { SessionData } from "@/lib/auth/session";

let cachedKey: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPrivateKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedKey !== undefined) return cachedKey;
  const pem = process.env.JWT_PRIVATE_KEY;
  cachedKey = pem ? await jose.importPKCS8(pem, "RS256") : null;
  return cachedKey;
}

export async function mintServiceToken(session: SessionData): Promise<string | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  const user = MOCK_USERS[session.userId];
  const tenantId = user?.tenantId ?? process.env.AIVO_DEFAULT_TENANT ?? "family";
  return new jose.SignJWT({
    sub: session.userId,
    tenantId,
    role: session.role,
    availableRoles: [session.role],
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}
