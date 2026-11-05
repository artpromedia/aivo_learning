import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { sign as rawSign } from "node:crypto";
import {
  SIGNED_SERVICE_TOKEN_HEADER,
  SERVICE_TOKEN_MAX_TTL_SECONDS,
  ServiceTokenError,
  generateServiceKeyPair,
  serviceAuthMode,
  signServiceToken,
  verifyServiceToken,
} from "../src/service-token.js";
import {
  callInternalService,
  internalServiceHeaders,
  isSignedTokenRolloutGap,
  resolveServiceIdentity,
} from "../src/service-client.js";

const ENV_KEYS = [
  "SERVICE_SIGNING_KEY",
  "SERVICE_NAME",
  "SERVICE_PUBLIC_KEYS_JSON",
  "AIVO_SERVICE_AUTH_MODE",
  "INTERNAL_SERVICE_TOKEN",
  "INTERNAL_SERVICE_KEY",
  "NODE_ENV",
] as const;
const SAVED: Record<string, string | undefined> = {};
for (const k of ENV_KEYS) SAVED[k] = process.env[k];

const A = generateServiceKeyPair(); // learning-svc
const B = generateServiceKeyPair(); // tutor-svc

function restoreEnv() {
  for (const k of ENV_KEYS) {
    if (SAVED[k] === undefined) delete process.env[k];
    else process.env[k] = SAVED[k];
  }
}

function configure(opts: { mode?: string; signer?: "A" | "B" | null; publish?: Record<string, string> } = {}) {
  for (const k of ENV_KEYS) delete process.env[k];
  process.env.NODE_ENV = "production";
  process.env.INTERNAL_SERVICE_TOKEN = "legacy-shared-secret";
  if (opts.mode) process.env.AIVO_SERVICE_AUTH_MODE = opts.mode;
  process.env.SERVICE_PUBLIC_KEYS_JSON = JSON.stringify(
    opts.publish ?? { "learning-svc": A.publicKeyPem, "tutor-svc": B.publicKeyPem },
  );
  if (opts.signer === "A") {
    process.env.SERVICE_SIGNING_KEY = A.privateKeyPem;
    process.env.SERVICE_NAME = "learning-svc";
  } else if (opts.signer === "B") {
    process.env.SERVICE_SIGNING_KEY = B.privateKeyPem;
    process.env.SERVICE_NAME = "tutor-svc";
  }
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof ServiceTokenError, `expected ServiceTokenError, got ${String(err)}`);
    return err.code;
  }
  return "no_error";
}

describe("signed service tokens", () => {
  beforeEach(() => configure());
  afterEach(restoreEnv);

  it("round-trips: verified caller, tenant and claims", () => {
    const token = signServiceToken({
      caller: "learning-svc",
      audience: "recommendation-svc",
      tenantId: "tenant-1",
      privateKeyPem: A.privateKeyPem,
    });
    const verified = verifyServiceToken(token, { expectedAudience: "recommendation-svc" });
    assert.equal(verified.serviceName, "learning-svc");
    assert.equal(verified.tenantId, "tenant-1");
    assert.equal(verified.expiresAt - verified.issuedAt, 60);
    const payload = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
    assert.equal(payload.iss, "aivo-svc:learning-svc");
    assert.equal(payload.sub, "learning-svc");
    assert.equal(payload.aud, "aivo:recommendation-svc");
    assert.equal(payload.token_use, "service");
    assert.equal(typeof payload.jti, "string");
    // The aivo: prefixed form of the audience is accepted too.
    assert.equal(verifyServiceToken(token, { expectedAudience: "aivo:recommendation-svc" }).serviceName, "learning-svc");
  });

  it("refuses a token for a different audience", () => {
    const token = signServiceToken({ caller: "learning-svc", audience: "tutor-svc", privateKeyPem: A.privateKeyPem });
    assert.equal(codeOf(() => verifyServiceToken(token, { expectedAudience: "family-svc" })), "wrong_audience");
  });

  it("refuses an expired token (beyond the clock skew) and one issued in the future", () => {
    const now = Math.floor(Date.now() / 1000);
    const old = signServiceToken({
      caller: "learning-svc",
      audience: "tutor-svc",
      ttlSeconds: 60,
      now: now - 600,
      privateKeyPem: A.privateKeyPem,
    });
    assert.equal(codeOf(() => verifyServiceToken(old, { expectedAudience: "tutor-svc" })), "expired");
    const future = signServiceToken({
      caller: "learning-svc",
      audience: "tutor-svc",
      now: now + 600,
      privateKeyPem: A.privateKeyPem,
    });
    assert.equal(codeOf(() => verifyServiceToken(future, { expectedAudience: "tutor-svc" })), "not_yet_valid");
  });

  it("refuses a TTL over five minutes on both sides", () => {
    assert.equal(
      codeOf(() =>
        signServiceToken({
          caller: "learning-svc",
          audience: "tutor-svc",
          ttlSeconds: SERVICE_TOKEN_MAX_TTL_SECONDS + 1,
          privateKeyPem: A.privateKeyPem,
        }),
      ),
      "invalid_ttl",
    );
    // Hand-forged long-lived token, correctly signed: still refused.
    const now = Math.floor(Date.now() / 1000);
    const head = Buffer.from(JSON.stringify({ alg: "EdDSA", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({
        iss: "aivo-svc:learning-svc",
        sub: "learning-svc",
        aud: "aivo:tutor-svc",
        jti: "j",
        iat: now,
        exp: now + 3600,
        token_use: "service",
      }),
    ).toString("base64url");
    const sig = rawSign(null, Buffer.from(`${head}.${body}`), A.privateKeyPem).toString("base64url");
    assert.equal(codeOf(() => verifyServiceToken(`${head}.${body}.${sig}`, { expectedAudience: "tutor-svc" })), "ttl_too_long");
  });

  it("refuses a token signed with service A's key that claims to be service B", () => {
    const forged = signServiceToken({ caller: "tutor-svc", audience: "family-svc", privateKeyPem: A.privateKeyPem });
    assert.equal(codeOf(() => verifyServiceToken(forged, { expectedAudience: "family-svc" })), "bad_signature");
  });

  it("refuses an unknown caller, a tampered payload and alg confusion", () => {
    const unknown = signServiceToken({ caller: "rogue-svc", audience: "family-svc", privateKeyPem: A.privateKeyPem });
    assert.equal(codeOf(() => verifyServiceToken(unknown, { expectedAudience: "family-svc" })), "unknown_issuer");

    const token = signServiceToken({ caller: "learning-svc", audience: "family-svc", tenantId: "t1", privateKeyPem: A.privateKeyPem });
    const [h, p, s] = token.split(".");
    const payload = JSON.parse(Buffer.from(p!, "base64url").toString());
    payload.tenantId = "t2";
    const tampered = `${h}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${s}`;
    assert.equal(codeOf(() => verifyServiceToken(tampered, { expectedAudience: "family-svc" })), "bad_signature");

    const none = `${Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url")}.${p}.${s}`;
    assert.equal(codeOf(() => verifyServiceToken(none, { expectedAudience: "family-svc" })), "unsupported_alg");
    assert.equal(codeOf(() => verifyServiceToken("not-a-jwt", { expectedAudience: "family-svc" })), "malformed");
  });

  it("accepts a rotated key published as an array", () => {
    const next = generateServiceKeyPair();
    configure({ publish: { "learning-svc": [A.publicKeyPem, next.publicKeyPem] as unknown as string } });
    const token = signServiceToken({ caller: "learning-svc", audience: "tutor-svc", privateKeyPem: next.privateKeyPem });
    assert.equal(verifyServiceToken(token, { expectedAudience: "tutor-svc" }).serviceName, "learning-svc");
  });

  it("rollout mode: default accept, enforce on request, unknown values fail closed", () => {
    assert.equal(serviceAuthMode({}), "accept");
    assert.equal(serviceAuthMode({ AIVO_SERVICE_AUTH_MODE: "accept" }), "accept");
    assert.equal(serviceAuthMode({ AIVO_SERVICE_AUTH_MODE: " Enforce " }), "enforce");
    assert.equal(serviceAuthMode({ AIVO_SERVICE_AUTH_MODE: "enforced" }), "enforce");
  });
});

describe("resolveServiceIdentity with signed tokens", () => {
  beforeEach(() => configure());
  afterEach(restoreEnv);

  function signedHeaders(tenantId?: string, audience = "tutor-svc"): Record<string, string> {
    return {
      [SIGNED_SERVICE_TOKEN_HEADER]: signServiceToken({
        caller: "learning-svc",
        audience,
        tenantId,
        privateKeyPem: A.privateKeyPem,
      }),
    };
  }

  it("takes caller and tenant from the verified claims", () => {
    const r = resolveServiceIdentity(signedHeaders("tenant-1"), { audience: "tutor-svc" });
    assert.equal(r.kind, "service");
    if (r.kind !== "service") return;
    assert.equal(r.identity.serviceName, "learning-svc");
    assert.equal(r.identity.tenantId, "tenant-1");
    assert.equal(r.identity.credential, "signed_token");
    assert.equal(r.identity.tenantVerified, true);
  });

  it("ignores a matching x-tenant-id and refuses one that disagrees with the signed tenant", () => {
    const same = resolveServiceIdentity({ ...signedHeaders("tenant-1"), "x-tenant-id": "tenant-1" }, { audience: "tutor-svc" });
    assert.equal(same.kind, "service");
    const spoofed = resolveServiceIdentity({ ...signedHeaders("tenant-1"), "x-tenant-id": "tenant-2" }, { audience: "tutor-svc" });
    assert.deepEqual(spoofed, { kind: "invalid", reason: "service_tenant_mismatch" });
    // A tenant the token does not vouch for at all is refused, never adopted.
    const unvouched = resolveServiceIdentity({ ...signedHeaders(undefined), "x-tenant-id": "tenant-2" }, { audience: "tutor-svc" });
    assert.deepEqual(unvouched, { kind: "invalid", reason: "service_tenant_mismatch" });
  });

  it("refuses a stated service name that disagrees with the signed caller", () => {
    const r = resolveServiceIdentity({ ...signedHeaders("t"), "x-internal-service": "admin-svc" }, { audience: "tutor-svc" });
    assert.deepEqual(r, { kind: "invalid", reason: "service_name_mismatch" });
  });

  it("refuses a signed token for another audience and never falls back to the legacy secret", () => {
    const r = resolveServiceIdentity(
      { ...signedHeaders("t", "family-svc"), "x-service-token": "legacy-shared-secret", "x-internal-service": "learning-svc" },
      { audience: "tutor-svc" },
    );
    assert.deepEqual(r, { kind: "invalid", reason: "service_token_wrong_audience" });
  });

  it("key distribution: a signed token this receiver cannot verify yet falls back to the legacy secret in accept mode only", () => {
    // The integration rollout ships SERVICE_SIGNING_KEY to callers before
    // SERVICE_PUBLIC_KEYS_JSON is filled in (an empty placeholder).
    for (const placeholder of ["", "{}"]) {
      configure();
      process.env.SERVICE_PUBLIC_KEYS_JSON = placeholder;
      const headers = {
        ...signedHeaders("tenant-1"),
        "x-service-token": "legacy-shared-secret",
        "x-internal-service": "learning-svc",
        "x-tenant-id": "tenant-1",
      };
      const r = resolveServiceIdentity(headers, { audience: "tutor-svc" });
      assert.equal(r.kind, "service", `placeholder ${JSON.stringify(placeholder)}`);
      if (r.kind === "service") {
        assert.equal(r.identity.credential, "legacy_secret");
        assert.equal(r.identity.tenantVerified, false);
        assert.equal(r.identity.signedTokenUnverifiable, "service_token_unknown_issuer");
      }
      // Without the legacy secret alongside, or when the receiver opts out, it is refused.
      const { "x-service-token": _legacy, ...signedOnly } = headers;
      assert.deepEqual(resolveServiceIdentity(signedOnly, { audience: "tutor-svc" }), {
        kind: "invalid",
        reason: "service_token_unknown_issuer",
      });
      assert.equal(resolveServiceIdentity(headers, { audience: "tutor-svc", legacyFallback: false }).kind, "invalid");
      // Enforce mode never falls back.
      process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
      assert.deepEqual(resolveServiceIdentity(headers, { audience: "tutor-svc" }), {
        kind: "invalid",
        reason: "service_token_unknown_issuer",
      });
    }
    // A token the receiver CAN check and that fails (bad signature) never falls back.
    configure();
    const forged = {
      [SIGNED_SERVICE_TOKEN_HEADER]: signServiceToken({ caller: "tutor-svc", audience: "tutor-svc", privateKeyPem: A.privateKeyPem }),
      "x-service-token": "legacy-shared-secret",
      "x-internal-service": "tutor-svc",
    };
    assert.deepEqual(resolveServiceIdentity(forged, { audience: "tutor-svc" }), {
      kind: "invalid",
      reason: "service_token_bad_signature",
    });
    assert.equal(isSignedTokenRolloutGap("service_token_unknown_issuer"), true);
    assert.equal(isSignedTokenRolloutGap("service_token_bad_signature"), false);
  });

  it("legacy secret: accepted in accept mode (tenant unverified), refused in enforce mode", () => {
    const legacy = { "x-service-token": "legacy-shared-secret", "x-internal-service": "learning-svc", "x-tenant-id": "t9" };
    const accepted = resolveServiceIdentity(legacy, { audience: "tutor-svc" });
    assert.equal(accepted.kind, "service");
    if (accepted.kind === "service") {
      assert.equal(accepted.identity.credential, "legacy_secret");
      assert.equal(accepted.identity.tenantVerified, false);
      assert.equal(accepted.identity.tenantId, "t9");
    }
    assert.deepEqual(resolveServiceIdentity({ ...legacy, "x-service-token": "wrong" }, { audience: "tutor-svc" }), {
      kind: "invalid",
      reason: "service_token_mismatch",
    });

    configure({ mode: "enforce" });
    assert.deepEqual(resolveServiceIdentity(legacy, { audience: "tutor-svc" }), {
      kind: "invalid",
      reason: "legacy_service_token_refused",
    });
    // Enforce mode still accepts a signed token.
    assert.equal(resolveServiceIdentity(signedHeaders("t9"), { audience: "tutor-svc" }).kind, "service");
  });
});

describe("internalServiceHeaders / callInternalService signing", () => {
  afterEach(restoreEnv);

  it("sends a signed token plus the legacy secret in accept mode", () => {
    configure({ signer: "A" });
    const headers = internalServiceHeaders({ serviceName: "learning-svc", audience: "tutor-svc", tenantId: "t1" });
    assert.equal(headers["x-service-token"], "legacy-shared-secret");
    const r = resolveServiceIdentity(headers, { audience: "tutor-svc" });
    assert.equal(r.kind, "service");
    if (r.kind === "service") {
      assert.equal(r.identity.credential, "signed_token");
      assert.equal(r.identity.tenantId, "t1");
    }
  });

  it("sends only the signed token in enforce mode, and only the legacy secret without a key", () => {
    configure({ signer: "A", mode: "enforce" });
    const enforced = internalServiceHeaders({ serviceName: "learning-svc", audience: "tutor-svc" });
    assert.equal(enforced["x-service-token"], undefined);
    assert.equal(typeof enforced[SIGNED_SERVICE_TOKEN_HEADER], "string");

    configure({});
    const legacyOnly = internalServiceHeaders({ serviceName: "learning-svc", audience: "tutor-svc" });
    assert.equal(legacyOnly[SIGNED_SERVICE_TOKEN_HEADER], undefined);
    assert.equal(legacyOnly["x-service-token"], "legacy-shared-secret");
  });

  it("callInternalService presents a verifiable signed token", async () => {
    configure({ signer: "A" });
    let seen: Record<string, string> = {};
    const fetchImpl = (async (_url: string, init: { headers: Record<string, string> }) => {
      seen = init.headers;
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const result = await callInternalService({
      serviceName: "learning-svc",
      audience: "tutor-svc",
      tenantId: "t7",
      url: "http://tutor-svc/x",
      fetchImpl,
    });
    assert.equal(result.ok, true);
    const verified = verifyServiceToken(seen[SIGNED_SERVICE_TOKEN_HEADER]!, { expectedAudience: "tutor-svc" });
    assert.equal(verified.serviceName, "learning-svc");
    assert.equal(verified.tenantId, "t7");
  });
});
