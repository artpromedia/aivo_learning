/**
 * Signed service-to-service tokens (SEC-2).
 *
 * The old internal auth is one static secret shared by every service, plus
 * caller-stated `x-internal-service` / `x-tenant-id` headers the receiver
 * has to trust. Anyone holding the secret can act as any service in any
 * tenant. This module replaces that with a short-lived JWT signed by the
 * CALLER's own Ed25519 key:
 *
 *   header   { alg: "EdDSA", typ: "JWT", kid: "<caller>" }
 *   payload  { iss: "aivo-svc:<caller>", sub: "<caller>", aud: "aivo:<callee>",
 *              tenantId?, jti, iat, exp, token_use: "service" }
 *
 * Transport: the compact JWT rides its own header, `x-aivo-service-token`
 * (SIGNED_SERVICE_TOKEN_HEADER). A dedicated header (not `authorization`)
 * keeps it apart from a forwarded user bearer, and every existing receiver
 * that parses `authorization: Bearer …` keeps working unchanged.
 *
 * Configuration (all per service):
 *   SERVICE_NAME              this service's own name, e.g. "learning-svc".
 *   SERVICE_SIGNING_KEY       this service's Ed25519 private key, PKCS8 PEM
 *                             (secret; only this service holds it).
 *   SERVICE_PUBLIC_KEYS_JSON  non-secret map of every caller this service
 *                             accepts: { "<service-name>": "<SPKI PEM>" }.
 *                             A value may also be an array of PEMs so a
 *                             rotated key can be published before the
 *                             caller switches to it.
 *   AIVO_SERVICE_AUTH_MODE    "accept" (default): the legacy static secret
 *                             is still accepted (constant time) so nothing
 *                             breaks while keys are distributed.
 *                             "enforce": only signed tokens are accepted.
 *
 * Rollout order: publish every caller's public key to its callees, then give
 * each caller its signing key, then switch receivers to enforce. A receiver
 * refuses a signed token it cannot verify (unknown caller, bad signature,
 * wrong audience, expired) — it never falls back to the static secret.
 *
 * Signing and verification are synchronous (node:crypto) so receivers can
 * resolve a caller in a synchronous auth hook.
 */
import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from "node:crypto";

export const SIGNED_SERVICE_TOKEN_HEADER = "x-aivo-service-token";
export const SERVICE_TOKEN_USE = "service";
export const SERVICE_TOKEN_ISSUER_PREFIX = "aivo-svc:";
export const SERVICE_TOKEN_AUDIENCE_PREFIX = "aivo:";
export const SERVICE_TOKEN_DEFAULT_TTL_SECONDS = 60;
/** A token may never live longer than this, whatever the signer asked for. */
export const SERVICE_TOKEN_MAX_TTL_SECONDS = 300;
/** Tolerated clock difference between caller and callee. */
export const SERVICE_TOKEN_CLOCK_SKEW_SECONDS = 30;
/** Structured log event for a tenant taken from an unverified header. */
export const SERVICE_TENANT_HEADER_UNVERIFIED_EVENT = "service_tenant_header_unverified";

const MAX_TOKEN_LENGTH = 4096;
const SERVICE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,62}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

export type ServiceAuthMode = "accept" | "enforce";

/**
 * The rollout mode for internal service authentication. Unset or "accept"
 * keeps the legacy static secret working; "enforce" accepts only signed
 * tokens. Any other non-empty value is treated as "enforce" so a typo fails
 * closed rather than silently leaving the static secret accepted.
 */
export function serviceAuthMode(env: NodeJS.ProcessEnv = process.env): ServiceAuthMode {
  const raw = (env.AIVO_SERVICE_AUTH_MODE ?? "").trim().toLowerCase();
  if (raw === "" || raw === "accept") return "accept";
  return "enforce";
}

export type ServiceTokenErrorCode =
  | "signing_key_missing"
  | "signing_key_invalid"
  | "invalid_service_name"
  | "invalid_ttl"
  | "malformed"
  | "unsupported_alg"
  | "unknown_issuer"
  | "public_keys_invalid"
  | "bad_signature"
  | "wrong_token_use"
  | "wrong_audience"
  | "subject_mismatch"
  | "expired"
  | "not_yet_valid"
  | "ttl_too_long"
  | "missing_jti"
  | "invalid_tenant";

export class ServiceTokenError extends Error {
  readonly code: ServiceTokenErrorCode;
  constructor(code: ServiceTokenErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ServiceTokenError";
    this.code = code;
  }
}

/** Env PEMs are often stored with literal "\n" sequences; normalize them. */
function normalizePem(pem: string): string {
  return pem.includes("\\n") ? pem.replace(/\\n/g, "\n") : pem;
}

function b64urlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function stripAudiencePrefix(audience: string): string {
  return audience.startsWith(SERVICE_TOKEN_AUDIENCE_PREFIX)
    ? audience.slice(SERVICE_TOKEN_AUDIENCE_PREFIX.length)
    : audience;
}

function assertServiceName(name: unknown, what: string): asserts name is string {
  if (typeof name !== "string" || !SERVICE_NAME_RE.test(name)) {
    throw new ServiceTokenError("invalid_service_name", `${what} is not a valid service name`);
  }
}

// ── Key material ──────────────────────────────────────────────────────────

let signingKeyCache: { raw: string; key: KeyObject } | null = null;

function loadSigningKey(raw: string): KeyObject {
  if (signingKeyCache?.raw === raw) return signingKeyCache.key;
  let key: KeyObject;
  try {
    key = createPrivateKey({ key: normalizePem(raw), format: "pem" });
  } catch {
    throw new ServiceTokenError("signing_key_invalid", "SERVICE_SIGNING_KEY is not a PKCS8 PEM private key");
  }
  if (key.asymmetricKeyType !== "ed25519") {
    throw new ServiceTokenError("signing_key_invalid", "SERVICE_SIGNING_KEY must be an Ed25519 key");
  }
  signingKeyCache = { raw, key };
  return key;
}

/** True when this process has a signing key configured (SERVICE_SIGNING_KEY). */
export function hasServiceSigningKey(env: NodeJS.ProcessEnv = process.env): boolean {
  return typeof env.SERVICE_SIGNING_KEY === "string" && env.SERVICE_SIGNING_KEY.trim().length > 0;
}

/** This service's own name for signing: SERVICE_NAME, else the given fallback. */
export function signingServiceName(fallback?: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const configured = env.SERVICE_NAME?.trim();
  return configured || fallback;
}

let publicKeysCache: { raw: string; keys: Map<string, KeyObject[]> } | null = null;

function parsePublicKeys(raw: string): Map<string, KeyObject[]> {
  if (publicKeysCache?.raw === raw) return publicKeysCache.keys;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ServiceTokenError("public_keys_invalid", "SERVICE_PUBLIC_KEYS_JSON is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ServiceTokenError("public_keys_invalid", "SERVICE_PUBLIC_KEYS_JSON must be an object");
  }
  const keys = new Map<string, KeyObject[]>();
  for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!SERVICE_NAME_RE.test(name)) {
      throw new ServiceTokenError("public_keys_invalid", `SERVICE_PUBLIC_KEYS_JSON has an invalid service name`);
    }
    const pems = Array.isArray(value) ? value : [value];
    const objects: KeyObject[] = [];
    for (const pem of pems) {
      if (typeof pem !== "string" || pem.trim().length === 0) {
        throw new ServiceTokenError("public_keys_invalid", `SERVICE_PUBLIC_KEYS_JSON[${name}] is not a PEM string`);
      }
      let key: KeyObject;
      try {
        key = createPublicKey({ key: normalizePem(pem), format: "pem" });
      } catch {
        throw new ServiceTokenError("public_keys_invalid", `SERVICE_PUBLIC_KEYS_JSON[${name}] is not an SPKI PEM`);
      }
      if (key.asymmetricKeyType !== "ed25519") {
        throw new ServiceTokenError("public_keys_invalid", `SERVICE_PUBLIC_KEYS_JSON[${name}] must be an Ed25519 key`);
      }
      objects.push(key);
    }
    keys.set(name, objects);
  }
  publicKeysCache = { raw, keys };
  return keys;
}

function publicKeysFor(serviceName: string, env: NodeJS.ProcessEnv): KeyObject[] {
  const raw = env.SERVICE_PUBLIC_KEYS_JSON;
  if (typeof raw !== "string" || raw.trim().length === 0) return [];
  return parsePublicKeys(raw).get(serviceName) ?? [];
}

/**
 * Generate a fresh Ed25519 key pair as PEM strings (PKCS8 private, SPKI
 * public). For tests and for the operator key-generation step; never call
 * this at service start-up.
 */
export function generateServiceKeyPair(): { privateKeyPem: string; publicKeyPem: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

// ── Sign ──────────────────────────────────────────────────────────────────

export interface SignServiceTokenInput {
  /** The calling service (the key owner), e.g. "learning-svc". */
  caller: string;
  /** The service being called, e.g. "recommendation-svc" (or "aivo:recommendation-svc"). */
  audience: string;
  /** Tenant the call acts in, carried as a signed claim. */
  tenantId?: string;
  /** Lifetime; default 60 s, at most SERVICE_TOKEN_MAX_TTL_SECONDS. */
  ttlSeconds?: number;
  /** Test seam: unix seconds. */
  now?: number;
  /** Test seam / explicit key: PKCS8 PEM. Defaults to SERVICE_SIGNING_KEY. */
  privateKeyPem?: string;
  env?: NodeJS.ProcessEnv;
}

/** Sign a compact service JWT with this service's Ed25519 key. Throws ServiceTokenError. */
export function signServiceToken(input: SignServiceTokenInput): string {
  const env = input.env ?? process.env;
  assertServiceName(input.caller, "caller");
  const callee = stripAudiencePrefix(input.audience ?? "");
  assertServiceName(callee, "audience");
  const ttl = input.ttlSeconds ?? SERVICE_TOKEN_DEFAULT_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl <= 0 || ttl > SERVICE_TOKEN_MAX_TTL_SECONDS) {
    throw new ServiceTokenError("invalid_ttl", `ttlSeconds must be an integer in 1..${SERVICE_TOKEN_MAX_TTL_SECONDS}`);
  }
  if (input.tenantId !== undefined && (typeof input.tenantId !== "string" || input.tenantId.length === 0)) {
    throw new ServiceTokenError("invalid_tenant", "tenantId must be a non-empty string when given");
  }
  const raw = input.privateKeyPem ?? env.SERVICE_SIGNING_KEY;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new ServiceTokenError("signing_key_missing", "SERVICE_SIGNING_KEY is not configured");
  }
  const key = loadSigningKey(raw);
  const iat = Math.floor(input.now ?? Date.now() / 1000);
  const payload: Record<string, unknown> = {
    iss: `${SERVICE_TOKEN_ISSUER_PREFIX}${input.caller}`,
    sub: input.caller,
    aud: `${SERVICE_TOKEN_AUDIENCE_PREFIX}${callee}`,
    jti: randomUUID(),
    iat,
    exp: iat + ttl,
    token_use: SERVICE_TOKEN_USE,
  };
  if (input.tenantId) payload.tenantId = input.tenantId;
  const signingInput = `${b64urlJson({ alg: "EdDSA", typ: "JWT", kid: input.caller })}.${b64urlJson(payload)}`;
  const signature = cryptoSign(null, Buffer.from(signingInput, "utf8"), key).toString("base64url");
  return `${signingInput}.${signature}`;
}

// ── Verify ────────────────────────────────────────────────────────────────

export interface VerifyServiceTokenOptions {
  /** This (receiving) service's name, e.g. "recommendation-svc" (or "aivo:recommendation-svc"). */
  expectedAudience: string;
  /** Test seam: unix seconds. */
  now?: number;
  env?: NodeJS.ProcessEnv;
}

export interface VerifiedServiceToken {
  /** Verified calling service (from the signature, not a header). */
  serviceName: string;
  /** Verified tenant claim, when the caller acts in one tenant. */
  tenantId?: string;
  jti: string;
  issuedAt: number;
  expiresAt: number;
}

function decodeSegment(segment: string): Record<string, unknown> {
  if (!B64URL_RE.test(segment)) throw new ServiceTokenError("malformed");
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    throw new ServiceTokenError("malformed");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ServiceTokenError("malformed");
  return value as Record<string, unknown>;
}

/**
 * Verify a compact service JWT: Ed25519 signature with the public key
 * published for the CLAIMED issuer (so a token signed by service A that
 * claims to be B fails against B's key), `token_use`, audience, a lifetime
 * of at most five minutes, and expiry with a small clock skew. Throws
 * ServiceTokenError; returns the verified caller and tenant.
 */
export function verifyServiceToken(token: string, options: VerifyServiceTokenOptions): VerifiedServiceToken {
  const env = options.env ?? process.env;
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    throw new ServiceTokenError("malformed");
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) throw new ServiceTokenError("malformed");
  const [headerSegment, payloadSegment, signatureSegment] = parts as [string, string, string];
  const header = decodeSegment(headerSegment);
  if (header.alg !== "EdDSA") throw new ServiceTokenError("unsupported_alg");
  if (header.crit !== undefined) throw new ServiceTokenError("unsupported_alg");
  const payload = decodeSegment(payloadSegment);
  if (!B64URL_RE.test(signatureSegment)) throw new ServiceTokenError("malformed");

  const iss = payload.iss;
  if (typeof iss !== "string" || !iss.startsWith(SERVICE_TOKEN_ISSUER_PREFIX)) {
    throw new ServiceTokenError("unknown_issuer");
  }
  const serviceName = iss.slice(SERVICE_TOKEN_ISSUER_PREFIX.length);
  if (!SERVICE_NAME_RE.test(serviceName)) throw new ServiceTokenError("unknown_issuer");

  const keys = publicKeysFor(serviceName, env);
  if (keys.length === 0) throw new ServiceTokenError("unknown_issuer");
  const signingInput = Buffer.from(`${headerSegment}.${payloadSegment}`, "utf8");
  const signature = Buffer.from(signatureSegment, "base64url");
  let signatureOk = false;
  for (const key of keys) {
    if (cryptoVerify(null, signingInput, key, signature)) signatureOk = true;
  }
  if (!signatureOk) throw new ServiceTokenError("bad_signature");

  // Claims are trusted only after the signature verified.
  if (payload.token_use !== SERVICE_TOKEN_USE) throw new ServiceTokenError("wrong_token_use");
  if (payload.sub !== serviceName) throw new ServiceTokenError("subject_mismatch");
  const expectedCallee = stripAudiencePrefix(options.expectedAudience ?? "");
  if (!expectedCallee || payload.aud !== `${SERVICE_TOKEN_AUDIENCE_PREFIX}${expectedCallee}`) {
    throw new ServiceTokenError("wrong_audience");
  }
  const iat = payload.iat;
  const exp = payload.exp;
  if (typeof iat !== "number" || typeof exp !== "number" || !Number.isFinite(iat) || !Number.isFinite(exp)) {
    throw new ServiceTokenError("malformed");
  }
  if (exp <= iat || exp - iat > SERVICE_TOKEN_MAX_TTL_SECONDS) throw new ServiceTokenError("ttl_too_long");
  const now = Math.floor(options.now ?? Date.now() / 1000);
  if (iat > now + SERVICE_TOKEN_CLOCK_SKEW_SECONDS) throw new ServiceTokenError("not_yet_valid");
  if (now > exp + SERVICE_TOKEN_CLOCK_SKEW_SECONDS) throw new ServiceTokenError("expired");
  const jti = payload.jti;
  if (typeof jti !== "string" || jti.length === 0) throw new ServiceTokenError("missing_jti");
  const tenantId = payload.tenantId;
  if (tenantId !== undefined && (typeof tenantId !== "string" || tenantId.length === 0)) {
    throw new ServiceTokenError("invalid_tenant");
  }
  return {
    serviceName,
    ...(typeof tenantId === "string" ? { tenantId } : {}),
    jti,
    issuedAt: iat,
    expiresAt: exp,
  };
}

/** Test seam: drop cached key material (env changes between tests). */
export function _resetServiceTokenKeyCache(): void {
  signingKeyCache = null;
  publicKeysCache = null;
}
