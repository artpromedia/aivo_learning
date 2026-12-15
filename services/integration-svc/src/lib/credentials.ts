/**
 * Sprint 2 — SIS credential envelope encryption (KMS-backed at rest).
 *
 * SIS connector secrets (OneRoster client_secret, Clever token, ClassLink
 * client_secret) are encrypted with `@aivo/security` before they touch
 * `sis_configs`. That module wraps an AES-256-GCM envelope whose data key is
 * sourced from KMS / the secrets manager in production (and a local key in
 * dev), producing `v1:iv:tag:ct` envelopes. Plaintext secrets never persist
 * and are redacted from logs — only a non-secret hint (provider + masked id)
 * is stored alongside.
 */
import crypto from "node:crypto";
import { encryptSecret, decryptSecret } from "@aivo/security";

export interface SisCredentials {
  /** OneRoster / ClassLink OAuth2 client id. */
  clientId?: string;
  /** OneRoster / ClassLink OAuth2 client secret. */
  clientSecret?: string;
  /** OAuth2 token endpoint. */
  tokenUrl?: string;
  /** Clever district bearer token. */
  cleverToken?: string;
}

/** What we persist: every secret field as an encrypted envelope + a hint. */
export interface StoredSisCredentials {
  clientId?: string;
  tokenUrl?: string;
  clientSecretEnvelope?: string;
  cleverTokenEnvelope?: string;
  /** Non-secret, log-safe summary, e.g. "client_id ····a1b2". */
  hint: string;
}

function mask(value: string | undefined): string {
  if (!value) return "n/a";
  const tail = value.slice(-4);
  return `····${tail}`;
}

export function encryptSisCredentials(creds: SisCredentials): StoredSisCredentials {
  const out: StoredSisCredentials = { hint: "" };
  if (creds.clientId) out.clientId = creds.clientId; // id is not secret
  if (creds.tokenUrl) out.tokenUrl = creds.tokenUrl;
  if (creds.clientSecret) out.clientSecretEnvelope = encryptSecret(creds.clientSecret);
  if (creds.cleverToken) out.cleverTokenEnvelope = encryptSecret(creds.cleverToken);
  out.hint = creds.clientId
    ? `client_id ${mask(creds.clientId)}`
    : creds.cleverToken
      ? `clever token ${mask(creds.cleverToken)}`
      : "configured";
  return out;
}

export function decryptSisCredentials(stored: StoredSisCredentials): SisCredentials {
  const out: SisCredentials = {};
  if (stored.clientId) out.clientId = stored.clientId;
  if (stored.tokenUrl) out.tokenUrl = stored.tokenUrl;
  if (stored.clientSecretEnvelope) out.clientSecret = decryptSecret(stored.clientSecretEnvelope);
  if (stored.cleverTokenEnvelope) out.cleverToken = decryptSecret(stored.cleverTokenEnvelope);
  return out;
}

/** Redact secrets from any object before logging. */
export function redactCredentials<T extends Record<string, unknown>>(obj: T): T {
  const SECRET_KEYS = /secret|token|password|client_secret|clientsecret/i;
  const clone: Record<string, unknown> = Array.isArray(obj)
    ? ([...(obj as unknown[])] as never)
    : { ...obj };
  for (const k of Object.keys(clone)) {
    if (SECRET_KEYS.test(k)) clone[k] = "[REDACTED]";
    else if (clone[k] && typeof clone[k] === "object") {
      clone[k] = redactCredentials(clone[k] as Record<string, unknown>);
    }
  }
  return clone as T;
}

// ---------------------------------------------------------------------------
// Connector credential envelope (PR3 consolidation + D20 Phase B Proposal 7).
//
// Provider OAuth tokens persist as AES-256-GCM envelopes encrypted under a
// dedicated key (`INTEGRATION_TOKEN_ENCRYPTION_KEY` / keyring with `kid`
// rotation) separate from `AUTH_SECRET` / `SECRET_ENCRYPTION_KEY`.
//
// - `v2`: `{ enc: "v2", kid: "<kid>", envelope: "v2:<kid>:<iv>:<tag>:<ct>" }`
// - `v1`: legacy `@aivo/security` envelope (still decrypted transparently)
// - plaintext: legacy rows (passed through until rotated)
// ---------------------------------------------------------------------------

export interface EncryptedConnectionCredentialsV1 {
  enc: "v1";
  envelope: string;
}

export interface EncryptedConnectionCredentialsV2 {
  enc: "v2";
  kid: string;
  envelope: string;
}

export type EncryptedConnectionCredentials =
  | EncryptedConnectionCredentialsV1
  | EncryptedConnectionCredentialsV2;

function parseKeyMaterial(raw: string, label: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const b64 = Buffer.from(trimmed, "base64");
  if (b64.length === 32) return b64;
  throw new Error(
    `integration-svc: ${label} must be 32 bytes (64 hex chars or 44-char base64)`,
  );
}

export interface ProviderTokenKeyring {
  activeKid: string;
  keys: Map<string, Buffer>;
}

/**
 * Resolve the dedicated provider-token keyring from env.
 * Returns null in non-production when no dedicated key is configured (falling back to v1).
 */
export function resolveProviderTokenKeyring(
  env: NodeJS.ProcessEnv = process.env,
): ProviderTokenKeyring | null {
  const keys = new Map<string, Buffer>();
  const activeKid = (env.INTEGRATION_TOKEN_ENCRYPTION_KID?.trim() || "k1");

  const ringRaw = env.INTEGRATION_TOKEN_ENCRYPTION_KEYRING?.trim();
  if (ringRaw) {
    let parsed: Record<string, string>;
    if (ringRaw.startsWith("{")) {
      parsed = JSON.parse(ringRaw) as Record<string, string>;
    } else {
      parsed = {};
      for (const pair of ringRaw.split(",")) {
        const idx = pair.indexOf("=");
        if (idx > 0) {
          parsed[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
        }
      }
    }
    for (const [kid, val] of Object.entries(parsed)) {
      if (kid && val) {
        keys.set(kid, parseKeyMaterial(val, `INTEGRATION_TOKEN_ENCRYPTION_KEYRING[${kid}]`));
      }
    }
  }

  const singleRaw = env.INTEGRATION_TOKEN_ENCRYPTION_KEY?.trim();
  if (singleRaw) {
    keys.set(activeKid, parseKeyMaterial(singleRaw, "INTEGRATION_TOKEN_ENCRYPTION_KEY"));
  }

  if (keys.size === 0) return null;
  if (!keys.has(activeKid)) {
    throw new Error(
      `integration-svc: active INTEGRATION_TOKEN_ENCRYPTION_KID=${activeKid} is not present in the keyring`,
    );
  }
  return { activeKid, keys };
}

/**
 * D20 Phase B Proposal 7 fail-closed production boot guard.
 * Refuses to boot in production if the dedicated provider-token encryption key is
 * missing, malformed, or reuses AUTH_SECRET / SECRET_ENCRYPTION_KEY.
 */
export function assertProviderTokenEncryptionReady(
  env: NodeJS.ProcessEnv = process.env,
): void {
  const isProd = env.NODE_ENV === "production";
  const ring = resolveProviderTokenKeyring(env);
  if (!ring) {
    if (isProd) {
      throw new Error(
        "integration-svc: INTEGRATION_TOKEN_ENCRYPTION_KEY (or INTEGRATION_TOKEN_ENCRYPTION_KEYRING) is required in production",
      );
    }
    return;
  }

  const forbidden = [env.AUTH_SECRET?.trim(), env.SECRET_ENCRYPTION_KEY?.trim()].filter(
    (v): v is string => Boolean(v && v.length > 0),
  );
  const rawSingle = env.INTEGRATION_TOKEN_ENCRYPTION_KEY?.trim();
  if (rawSingle && forbidden.includes(rawSingle)) {
    throw new Error(
      "integration-svc: INTEGRATION_TOKEN_ENCRYPTION_KEY must be distinct from AUTH_SECRET and SECRET_ENCRYPTION_KEY",
    );
  }
}

function encryptV2Envelope(plaintext: string, kid: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(`v2:${kid}`, "utf8");
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${kid}:${iv.toString("base64url")}:${tag.toString("base64url")}:${ct.toString("base64url")}`;
}

function decryptV2Envelope(envelope: string, expectedKid: string, ring: ProviderTokenKeyring): string {
  const parts = envelope.split(":");
  if (parts.length !== 5 || parts[0] !== "v2") {
    throw new Error("integration-svc: malformed v2 credential envelope");
  }
  const [, kid, ivB64, tagB64, ctB64] = parts;
  if (kid !== expectedKid) {
    throw new Error("integration-svc: credential envelope kid mismatch");
  }
  const key = ring.keys.get(kid);
  if (!key) {
    throw new Error(`integration-svc: unknown provider-token encryption kid=${kid}`);
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAAD(Buffer.from(`v2:${kid}`, "utf8"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const pt = Buffer.concat([
    decipher.update(Buffer.from(ctB64, "base64url")),
    decipher.final(),
  ]);
  return pt.toString("utf8");
}

export function encryptConnectionCredentials(
  creds: Record<string, unknown>,
  env: NodeJS.ProcessEnv = process.env,
): EncryptedConnectionCredentials {
  const ring = resolveProviderTokenKeyring(env);
  if (ring) {
    const key = ring.keys.get(ring.activeKid)!;
    return {
      enc: "v2",
      kid: ring.activeKid,
      envelope: encryptV2Envelope(JSON.stringify(creds ?? {}), ring.activeKid, key),
    };
  }
  return { enc: "v1", envelope: encryptSecret(JSON.stringify(creds ?? {})) };
}

export function isEncryptedConnectionCredentials(
  value: unknown,
): value is EncryptedConnectionCredentials {
  if (!value || typeof value !== "object") return false;
  const v = value as { enc?: unknown; kid?: unknown; envelope?: unknown };
  if (v.enc === "v1" && typeof v.envelope === "string") return true;
  if (v.enc === "v2" && typeof v.kid === "string" && typeof v.envelope === "string") return true;
  return false;
}

export function decryptConnectionCredentials(
  stored: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  if (isEncryptedConnectionCredentials(stored)) {
    if (stored.enc === "v2") {
      const ring = resolveProviderTokenKeyring(env);
      if (!ring) {
        throw new Error(
          `integration-svc: cannot decrypt v2 credential (kid=${stored.kid}) without INTEGRATION_TOKEN_ENCRYPTION_KEY`,
        );
      }
      return JSON.parse(decryptV2Envelope(stored.envelope, stored.kid, ring)) as Record<string, unknown>;
    }
    return JSON.parse(decryptSecret(stored.envelope)) as Record<string, unknown>;
  }
  // Legacy plaintext row — pass through (rotated to an envelope on re-auth).
  return (stored ?? {}) as Record<string, unknown>;
}

/**
 * Rotate a stored credential envelope (plaintext, v1, or older v2 kid) onto the active v2 kid.
 */
export function reencryptConnectionCredentials(
  stored: unknown,
  env: NodeJS.ProcessEnv = process.env,
): { rotated: boolean; credentials: EncryptedConnectionCredentials } {
  const ring = resolveProviderTokenKeyring(env);
  if (!ring) {
    throw new Error("integration-svc: dedicated provider-token encryption key required for rotation");
  }
  if (
    isEncryptedConnectionCredentials(stored) &&
    stored.enc === "v2" &&
    stored.kid === ring.activeKid
  ) {
    return { rotated: false, credentials: stored };
  }
  const plain = decryptConnectionCredentials(stored, env);
  return { rotated: true, credentials: encryptConnectionCredentials(plain, env) };
}
