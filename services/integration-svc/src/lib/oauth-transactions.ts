import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { integrationOauthTransactions } from "@aivo/db";
import {
  decryptConnectionCredentials,
  encryptConnectionCredentials,
} from "./credentials.js";

const OAUTH_TTL_MS = 10 * 60_000;

export function sha256Base64Url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

export function createPkceMaterial(): { verifier: string; challenge: string } {
  const verifier = randomBytes(64).toString("base64url");
  return { verifier, challenge: sha256Base64Url(verifier) };
}

export function oauthCallbackUrl(): string {
  const appUrl = process.env.APP_URL || "http://localhost:5000";
  return (
    process.env.INTEGRATION_OAUTH_CALLBACK_URL ||
    `${appUrl.replace(/\/$/, "")}/api/integrations/oauth/callback`
  );
}

/**
 * Provider redirects are an exact allowlist, never an arbitrary URL supplied
 * by a caller. This prevents authorization-code exfiltration.
 */
export function isAllowedOAuthRedirectUri(value: string): boolean {
  const allowed = new Set([
    oauthCallbackUrl(),
    ...(process.env.INTEGRATION_OAUTH_REDIRECT_URIS || "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  ]);
  return allowed.has(value);
}

export async function createOAuthTransaction(
  db: any,
  input: {
    tenantId: string;
    connectorId: string;
    initiatedBy: string;
    authorization: string;
    redirectUri: string;
    clientConnectionId?: string;
  },
): Promise<{ state: string; codeChallenge: string; expiresAt: Date }> {
  if (!db) throw new Error("OAuth transaction storage is unavailable");
  if (!input.initiatedBy || !input.authorization) {
    throw new Error("OAuth transaction requires an authenticated initiating session");
  }
  if (!isAllowedOAuthRedirectUri(input.redirectUri)) {
    throw new Error("OAuth redirect URI is not allowlisted");
  }

  const state = randomBytes(32).toString("base64url");
  const { verifier, challenge } = createPkceMaterial();
  const expiresAt = new Date(Date.now() + OAUTH_TTL_MS);

  await db.insert(integrationOauthTransactions).values({
    stateHash: sha256Base64Url(state),
    tenantId: input.tenantId,
    connectorId: input.connectorId,
    initiatedBy: input.initiatedBy,
    sessionBindingHash: sha256Base64Url(input.authorization),
    redirectUri: input.redirectUri,
    clientConnectionId: input.clientConnectionId || null,
    pkceVerifierEncrypted: encryptConnectionCredentials({ verifier }),
    expiresAt,
  });

  return { state, codeChallenge: challenge, expiresAt };
}

/**
 * Atomically consumes a transaction before exchanging the provider code.
 * Concurrent callbacks and replayed states therefore cannot both succeed.
 */
export async function consumeOAuthTransaction(
  db: any,
  state: string,
): Promise<{
  tenantId: string;
  connectorId: string;
  initiatedBy: string;
  sessionBindingHash: string;
  redirectUri: string;
  clientConnectionId: string | null;
  verifier: string;
} | null> {
  if (!db || !state) return null;
  const [transaction] = await db
    .update(integrationOauthTransactions)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(integrationOauthTransactions.stateHash, sha256Base64Url(state)),
        isNull(integrationOauthTransactions.consumedAt),
        gt(integrationOauthTransactions.expiresAt, new Date()),
      ),
    )
    .returning();

  if (!transaction) return null;
  const decrypted = decryptConnectionCredentials(transaction.pkceVerifierEncrypted);
  const verifier = decrypted.verifier;
  if (typeof verifier !== "string" || verifier.length < 43) {
    throw new Error("OAuth PKCE verifier is unavailable");
  }

  return {
    tenantId: transaction.tenantId,
    connectorId: transaction.connectorId,
    initiatedBy: transaction.initiatedBy,
    sessionBindingHash: transaction.sessionBindingHash,
    redirectUri: transaction.redirectUri,
    clientConnectionId: transaction.clientConnectionId,
    verifier,
  };
}
