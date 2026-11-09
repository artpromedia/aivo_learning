/**
 * C02 — the BFF's model-serving governance gate over the REAL route handler.
 *
 * A real RSA key signs the human delegation (the same JWT_PRIVATE_KEY the
 * access-token re-mint uses); the upstream is a stubbed fetch, so every
 * assertion below is about what the BFF refused, what it forwarded, and
 * what the delegation it minted binds. SALES / SUPPORT / read-only users
 * calling mutation paths by hand are refused HERE, before any proxying —
 * and the gateway refuses them again (services/model-serving-svc
 * tests/test_bff_governance_separation.py).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as jose from "jose";

vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: vi.fn(),
  writePlatformSession: vi.fn(),
}));

import { readPlatformSession } from "@/lib/auth/session";
import { MODEL_SERVING_TOKEN_FILE_ENV } from "@/lib/platform-api/model-serving-identity";
import { canonicalJson, sha256Digest } from "@/lib/platform-api/model-program-operations";
import {
  HUMAN_DELEGATION_AUDIENCE,
  HUMAN_DELEGATION_HEADER,
  HUMAN_DELEGATION_ISSUER,
  HUMAN_DELEGATION_TTL_SECONDS,
  humanDelegationKid,
} from "@/lib/auth/mint";
import { POST, GET, PUT } from "@/app/api/bff/[svc]/[...path]/route";

// A throwaway RSA key for THIS test process only — nothing here is a real credential.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
delete process.env.PLATFORM_ADMIN_DELEGATION_KID;

const USER = "11111111-1111-4111-8111-111111111111";
const SID_TOKEN = `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify({ sid: "sid-login-9", exp: 4102444800 })).toString("base64url")}.sig`;
const GOVERN_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-govern-projected-token.sig";
const READ_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-read-projected-token.sig";

function session(role: string, extra: Record<string, unknown> = {}) {
  return {
    userId: USER,
    role,
    email: "ops@aivolearning.com",
    accessToken: SID_TOKEN,
    audience: "aivo:platform-admin",
    issuer: "aivo:identity-svc",
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Date.now(),
    ...extra,
  };
}

function request(method: string, segments: string[], body?: unknown, headers: Record<string, string> = {}) {
  const req = new NextRequest(`http://admin.local/api/bff/model-serving/${segments.join("/")}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return [req, { params: Promise.resolve({ svc: "model-serving", path: segments }) }] as const;
}

function stubUpstream(status = 200) {
  const fetchSpy = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ ok: true }), { status, headers: { "content-type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fetchSpy);
  return fetchSpy;
}

function upstream(fetchSpy: ReturnType<typeof vi.fn>, call = 0) {
  const [url, init] = fetchSpy.mock.calls[call] as [string, { headers: Headers; body?: string | ArrayBuffer }];
  const body =
    init.body === undefined ? undefined : typeof init.body === "string" ? init.body : Buffer.from(init.body).toString("utf8");
  return { url, headers: init.headers, body };
}

async function verifyDelegation(token: string) {
  const { payload, protectedHeader } = await jose.jwtVerify(token, publicKey, {
    issuer: HUMAN_DELEGATION_ISSUER,
    audience: HUMAN_DELEGATION_AUDIENCE,
  });
  return { payload, protectedHeader };
}

let dir: string;

beforeEach(() => {
  vi.clearAllMocks();
  dir = mkdtempSync(path.join(tmpdir(), "aivo-c02-bff-"));
  process.env.MODEL_SERVING_SVC_URL = "http://model-serving-svc.test:3000/api/model-serving";
  process.env.BILLING_SVC_URL = "http://billing-svc.test:3000";
  const govern = path.join(dir, "govern");
  const read = path.join(dir, "read");
  writeFileSync(govern, GOVERN_TOKEN, "utf8");
  writeFileSync(read, READ_TOKEN, "utf8");
  process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern] = govern;
  process.env[MODEL_SERVING_TOKEN_FILE_ENV.read] = read;
  vi.mocked(readPlatformSession).mockResolvedValue(session("PLATFORM_ADMIN") as never);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern];
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.read];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("allowlisted mutation → capability → delegation", () => {
  it("forwards canonical JSON and a delegation bound to subject, operation, method, path, body and jti", async () => {
    const fetchSpy = stubUpstream();
    const body = { sourceKey: "repo:x", actorId: USER, nested: { z: 1, a: [2, 1] } };
    const res = await POST(...request("POST", ["internal", "model-program", "sources"], body, {
      [HUMAN_DELEGATION_HEADER]: "attacker.supplied.delegation",
      "x-step-up-token": "unrelated-grant",
    }));
    expect(res.status).toBe(200);
    const up = upstream(fetchSpy);
    expect(up.url).toBe("http://model-serving-svc.test:3000/api/model-serving/internal/model-program/sources");
    expect(up.body).toBe(canonicalJson(body));
    expect(up.body).toBe('{"actorId":"11111111-1111-4111-8111-111111111111","nested":{"a":[2,1],"z":1},"sourceKey":"repo:x"}');
    expect(up.headers.get("authorization")).toBe(`Bearer ${GOVERN_TOKEN}`);
    expect(up.headers.get("x-aivo-user")).toBe(USER);
    expect(up.headers.get("x-aivo-active-role")).toBe("PLATFORM_ADMIN");
    // Not a step-up operation: an unrelated grant is NOT forwarded.
    expect(up.headers.get("x-step-up-token")).toBeNull();
    const token = up.headers.get(HUMAN_DELEGATION_HEADER);
    expect(token).toBeTruthy();
    expect(token).not.toBe("attacker.supplied.delegation");
    const { payload, protectedHeader } = await verifyDelegation(token!);
    expect(protectedHeader.alg).toBe("RS256");
    expect(protectedHeader.kid).toBe(await humanDelegationKid());
    expect(protectedHeader.kid).toBe(
      await jose.calculateJwkThumbprint(await jose.exportJWK(publicKey)),
    );
    expect(payload.sub).toBe(USER);
    expect(payload.act).toBe("model_program.source.register");
    expect(payload.htm).toBe("POST");
    expect(payload.htu).toBe("/api/model-serving/internal/model-program/sources");
    expect(payload.bh).toBe(sha256Digest(up.body!));
    expect(payload.role).toBe("PLATFORM_ADMIN");
    expect(payload.sid).toBe("sid-login-9");
    expect(payload.sut).toBeUndefined();
    expect(typeof payload.jti).toBe("string");
    expect(payload.exp! - payload.iat!).toBe(HUMAN_DELEGATION_TTL_SECONDS);
  });

  it("mints a fresh jti per request (single use downstream)", async () => {
    const fetchSpy = stubUpstream();
    await POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "a" }));
    await POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "a" }));
    const first = jose.decodeJwt(upstream(fetchSpy, 0).headers.get(HUMAN_DELEGATION_HEADER)!);
    const second = jose.decodeJwt(upstream(fetchSpy, 1).headers.get(HUMAN_DELEGATION_HEADER)!);
    expect(first.jti).not.toBe(second.jti);
    expect(first.bh).toBe(second.bh);
  });

  it("hashes an empty body as sha256 of the empty string", async () => {
    const fetchSpy = stubUpstream();
    const req = new NextRequest("http://admin.local/api/bff/model-serving/internal/model-program/sources", {
      method: "POST",
    });
    await POST(req, { params: Promise.resolve({ svc: "model-serving", path: ["internal", "model-program", "sources"] }) });
    const up = upstream(fetchSpy);
    expect(up.body ?? "").toBe("");
    const { payload } = await verifyDelegation(up.headers.get(HUMAN_DELEGATION_HEADER)!);
    expect(payload.bh).toBe("sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("refuses a body that is not JSON before anything is proxied", async () => {
    const fetchSpy = stubUpstream();
    const res = await POST(...request("POST", ["internal", "model-program", "sources"], "{not json"));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "INVALID_JSON" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("step-up gated decisions", () => {
  it("answers the fleet step_up_required marker when no grant is presented", async () => {
    const fetchSpy = stubUpstream();
    const res = await POST(...request("POST", ["internal", "model-program", "manifests", "m1", "decision"], { decision: "approved" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "step_up_required",
      code: "step_up_required",
      scope: "config:update",
      operation: "model_program.manifest.decide",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forwards the presented grant and binds its digest into the delegation (sut)", async () => {
    const fetchSpy = stubUpstream();
    const res = await POST(...request(
      "POST",
      ["internal", "model-program", "campaigns", "c1", "transition"],
      { toStatus: "qualified", scorecard: { scorecardId: "sc" } },
      { "x-step-up-token": "identity-issued-grant" },
    ));
    expect(res.status).toBe(200);
    const up = upstream(fetchSpy);
    expect(up.headers.get("x-step-up-token")).toBe("identity-issued-grant");
    const { payload } = await verifyDelegation(up.headers.get(HUMAN_DELEGATION_HEADER)!);
    expect(payload.act).toBe("model_program.campaign.transition.qualified");
    expect(payload.sut).toBe(sha256Digest("identity-issued-grant"));
  });
});

describe("the role matrix is enforced at the BFF", () => {
  const cases: Array<[string, string[], unknown, number, string?]> = [
    ["SALES", ["internal", "model-program", "sources"], { sourceKey: "x" }, 403, "model_program.author"],
    ["SUPPORT", ["internal", "model-program", "source-cards", "c1", "decide"], { classification: "TRAINING_CANDIDATE" }, 403, "model_program.approve"],
    ["CUSTOMER_CARE", ["internal", "model-program", "campaigns"], { campaignName: "x" }, 403, "model_program.author"],
    ["FINANCE", ["internal", "model-program", "campaigns", "c1", "transition"], { toStatus: "queued" }, 403, "model_program.operate"],
    ["MARKETING", ["internal", "model-program", "manifests"], { datasetName: "d", version: 1 }, 403, "model_program.author"],
    ["ENGINEERING", ["internal", "model-program", "manifests"], { datasetName: "d", version: 1 }, 403, "model_program.author"],
    ["DEVOPS", ["internal", "model-program", "manifests", "m1", "decision"], { decision: "approved" }, 403, "model_program.approve"],
    ["DEVOPS", ["internal", "model-program", "campaigns", "c1", "transition"], { toStatus: "qualified" }, 403, "model_program.qualify"],
    ["SECURITY", ["internal", "model-program", "sources"], { sourceKey: "x" }, 403, "model_program.author"],
  ];
  for (const [role, segments, body, status, capability] of cases) {
    it(`${role} POST /${segments.join("/")} → ${status}`, async () => {
      vi.mocked(readPlatformSession).mockResolvedValue(session(role) as never);
      const fetchSpy = stubUpstream();
      const res = await POST(...request("POST", segments, body, { "x-step-up-token": "grant" }));
      expect(res.status).toBe(status);
      expect(await res.json()).toMatchObject({ code: "capability_denied", capability, reason: "missing_permission" });
      expect(fetchSpy).not.toHaveBeenCalled();
      const denial = vi.mocked(console.warn).mock.calls.map((c) => String(c[0])).find((l) => l.includes("platform_authz_denied"));
      expect(denial).toBeTruthy();
      expect(JSON.parse(denial!)).toMatchObject({ event: "platform_authz_denied", capability, actorRole: role, actorId: USER });
    });
  }

  it("DEVOPS authors and operates; SECURITY revokes with a grant", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue(session("DEVOPS") as never);
    let fetchSpy = stubUpstream();
    expect((await POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "x" }))).status).toBe(200);
    expect((await POST(...request("POST", ["internal", "model-program", "campaigns", "c1", "transition"], { toStatus: "cancelled", reason: "r" }))).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    vi.mocked(readPlatformSession).mockResolvedValue(session("SECURITY") as never);
    fetchSpy = stubUpstream();
    const res = await POST(...request("POST", ["internal", "model-program", "sources", "s1", "revoke"], { reason: "withdrawn" }, { "x-step-up-token": "g" }));
    expect(res.status).toBe(200);
    const { payload } = await verifyDelegation(upstream(fetchSpy).headers.get(HUMAN_DELEGATION_HEADER)!);
    expect(payload.act).toBe("model_program.source.revoke");
    expect(payload.role).toBe("SECURITY");
  });

  it("a narrowed permission bag and an impersonation session are refused", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue(session("PLATFORM_ADMIN", { permissions: ["ai:read"] }) as never);
    const fetchSpy = stubUpstream();
    let res = await POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "x" }));
    expect(res.status).toBe(403);
    vi.mocked(readPlatformSession).mockResolvedValue(
      session("PLATFORM_ADMIN", { impersonator: { userId: "op-2", role: "PLATFORM_ADMIN" } }) as never,
    );
    res = await POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "x" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ reason: "impersonated_token" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("everything outside the allowlist is never proxied", () => {
  const denied: Array<[string, string[], unknown]> = [
    ["POST", ["internal", "deployments"], { stage: "canary" }],
    ["POST", ["internal", "deployments", "dep_1", "rollback"], {}],
    ["POST", ["internal", "kill-switch"], { modelId: "aivo-embed", engaged: true, reason: "x" }],
    ["POST", ["internal", "model-program", "campaigns", "claim"], { runnerId: "r" }],
    ["POST", ["internal", "model-program", "campaigns", "c1", "heartbeat"], { runnerId: "r" }],
    ["POST", ["internal", "model-program", "campaigns", "c1", "complete"], { runnerId: "r" }],
    ["POST", ["internal", "model-program", "campaigns", "c1", "transition"], { toStatus: "production" }],
    ["POST", ["internal", "model-program", "campaigns", "c1", "transition"], { toStatus: "running" }],
    ["POST", ["internal", "model-program", "campaigns", "c1", "transition"], {}],
    ["POST", ["v1", "aivo-embed", "invoke"], { input: "x" }],
    ["PUT", ["internal", "model-program", "sources"], { sourceKey: "x" }],
    ["GET", ["internal", "kill-switch"], undefined],
    ["GET", ["internal", "model-program", "sources"], undefined],
  ];
  for (const [method, segments, body] of denied) {
    it(`${method} /${segments.join("/")} → 404 OPERATION_NOT_ALLOWED`, async () => {
      const fetchSpy = stubUpstream();
      const handler = method === "GET" ? GET : method === "PUT" ? PUT : POST;
      const res = await handler(...request(method, segments, body, { "x-step-up-token": "grant" }));
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: "OPERATION_NOT_ALLOWED" });
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  }
});

describe("reads", () => {
  it("proxies console reads with the read token and no delegation, gated by model_program.read", async () => {
    const fetchSpy = stubUpstream();
    const res = await GET(...request("GET", ["model-program", "campaigns"]));
    expect(res.status).toBe(200);
    const up = upstream(fetchSpy);
    expect(up.headers.get("authorization")).toBe(`Bearer ${READ_TOKEN}`);
    expect(up.headers.get(HUMAN_DELEGATION_HEADER)).toBeNull();
    vi.mocked(readPlatformSession).mockResolvedValue(session("SALES") as never);
    const denied = await GET(...request("GET", ["model-program", "campaigns"]));
    expect(denied.status).toBe(403);
    vi.mocked(readPlatformSession).mockResolvedValue(session("ENGINEERING") as never);
    expect((await GET(...request("GET", ["deployments"]))).status).toBe(200);
  });
});

describe("other services and key absence", () => {
  it("leaves other services on the raw body + session bearer", async () => {
    const fetchSpy = stubUpstream(201);
    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-step-up-token": "g" },
      body: '{"code": "100OFF"}',
    });
    const res = await POST(req, { params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }) });
    expect(res.status).toBe(201);
    const up = upstream(fetchSpy);
    expect(up.headers.get("authorization")).toBe(`Bearer ${SID_TOKEN}`);
    expect(up.headers.get("x-step-up-token")).toBe("g");
    expect(up.headers.get(HUMAN_DELEGATION_HEADER)).toBeNull();
    expect(Buffer.from((fetchSpy.mock.calls[0][1] as { body: ArrayBuffer }).body).toString()).toBe('{"code": "100OFF"}');
  });

  it("refuses every governance mutation with 503 DELEGATION_UNAVAILABLE when no signing key exists", async () => {
    vi.resetModules();
    const saved = process.env.JWT_PRIVATE_KEY;
    delete process.env.JWT_PRIVATE_KEY;
    try {
      const fresh = await import("@/app/api/bff/[svc]/[...path]/route");
      const fetchSpy = stubUpstream();
      const res = await fresh.POST(...request("POST", ["internal", "model-program", "sources"], { sourceKey: "x" }));
      expect(res.status).toBe(503);
      expect(await res.json()).toMatchObject({ code: "DELEGATION_UNAVAILABLE" });
      expect(fetchSpy).not.toHaveBeenCalled();
      // Reads keep working without the key.
      expect((await fresh.GET(...request("GET", ["model-program", "campaigns"]))).status).toBe(200);
    } finally {
      process.env.JWT_PRIVATE_KEY = saved;
      vi.resetModules();
    }
  });
});
