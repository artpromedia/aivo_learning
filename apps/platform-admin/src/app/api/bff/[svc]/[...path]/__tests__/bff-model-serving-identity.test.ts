/**
 * CC-05 — the BFF presents WORKLOAD identity to model-serving-svc.
 *
 * Governance mutations (source-card decide / revoke, …) carry the projected
 * `model-serving:program.govern` token; reads through the BFF carry the
 * `model-serving:read` token; both are re-read from their files per request,
 * never logged, and a browser-supplied Authorization header can never win.
 * Without the mount the session bearer goes instead (the pre-CC-05 behaviour:
 * ignored by the gateway on static-mode open reads, rejected in dual /
 * identity — a visible failure, never a silent one). Other services are
 * untouched.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NextRequest } from "next/server";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: vi.fn(),
  writePlatformSession: vi.fn(),
}));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(),
  mintPlatformServiceToken: vi.fn(),
  // C02: every allowlisted governance mutation carries a per-request human
  // delegation minted from the validated session (bff-model-serving-allowlist
  // .test.ts verifies the real JWS); here the minter is a shape-only stub.
  mintHumanDelegation: vi.fn(async () => "delegation.jws"),
}));

import { readPlatformSession } from "@/lib/auth/session";
import { isJwtExpired } from "@/lib/auth/mint";
import { MODEL_SERVING_TOKEN_FILE_ENV, type ModelServingScope } from "@/lib/platform-api/model-serving-identity";
import { POST, GET } from "../route";

const SESSION_FIXTURE = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  email: "ops@aivolearning.com",
  accessToken: "tok_session",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
};

// Shapes only — nothing here is a real credential.
const READ_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-read-projected-token.sig";
const GOVERN_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-govern-projected-token.sig";
const CARD = "11111111-1111-4111-8111-111111111111";
const DECIDE_PATH = ["internal", "model-program", "source-cards", CARD, "decide"];
const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace"] as const;

let dir: string;
let consoleSpies: MockInstance[];

function writeToken(scope: ModelServingScope, value: string): string {
  const file = path.join(dir, scope);
  writeFileSync(file, value, "utf8");
  process.env[MODEL_SERVING_TOKEN_FILE_ENV[scope]] = file;
  return file;
}

// source-card decide is a step-up operation (model_program.approve): the fixture
// presents the identity-issued grant the console would forward verbatim.
function decideRequest(extraHeaders: Record<string, string> = {}) {
  const req = new NextRequest(`http://admin.local/api/bff/model-serving/${DECIDE_PATH.join("/")}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-step-up-token": "grant", ...extraHeaders },
    body: JSON.stringify({ classification: "TRAINING_CANDIDATE", actorId: "op_1", reason: "licence verified" }),
  });
  return [req, { params: Promise.resolve({ svc: "model-serving", path: DECIDE_PATH }) }] as const;
}

function readRequest() {
  const req = new NextRequest("http://admin.local/api/bff/model-serving/model-program/source-cards", { method: "GET" });
  return [req, { params: Promise.resolve({ svc: "model-serving", path: ["model-program", "source-cards"] }) }] as const;
}

function stubUpstream(status = 200) {
  const fetchSpy = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ ok: true }), { status, headers: { "content-type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fetchSpy);
  return fetchSpy;
}

const upstreamHeaders = (fetchSpy: ReturnType<typeof vi.fn>): Headers =>
  (fetchSpy.mock.calls[0][1] as { headers: Headers }).headers;

function loggedText(): string {
  return consoleSpies
    .flatMap((s) => s.mock.calls.flat())
    .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
    .join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
  dir = mkdtempSync(path.join(tmpdir(), "aivo-cc05-bff-"));
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.read];
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern];
  process.env.MODEL_SERVING_SVC_URL = "http://model-serving-svc.test:3000";
  process.env.BILLING_SVC_URL = "http://billing-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION_FIXTURE as never);
  vi.mocked(isJwtExpired).mockReturnValue(false);
  consoleSpies = CONSOLE_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.read];
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("BFF → model-serving-svc governance mutations (CC-05)", () => {
  it("presents the projected program.govern token and keeps the human actor headers", async () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", `${GOVERN_TOKEN}\n`);
    const fetchSpy = stubUpstream();

    const [req, ctx] = decideRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      `http://model-serving-svc.test:3000/internal/model-program/source-cards/${CARD}/decide`,
    );
    const h = upstreamHeaders(fetchSpy);
    expect(h.get("authorization")).toBe(`Bearer ${GOVERN_TOKEN}`);
    expect(h.get("x-aivo-user")).toBe("op_1");
    expect(h.get("x-aivo-active-role")).toBe("PLATFORM_ADMIN");
    expect(h.get("x-aivo-surface")).toBe("platform-admin");
    // C02: the human delegation rides with the mutation and the forwarded body is
    // the canonical JSON the delegation digest covers.
    expect(h.get("x-aivo-human-delegation")).toBe("delegation.jws");
    expect(h.get("x-step-up-token")).toBe("grant");
    expect((fetchSpy.mock.calls[0][1] as { body: unknown }).body).toBe(
      '{"actorId":"op_1","classification":"TRAINING_CANDIDATE","reason":"licence verified"}',
    );
    expect(loggedText()).not.toContain(GOVERN_TOKEN);
    expect(loggedText()).not.toContain(READ_TOKEN);
  });

  it("presents the read token for a GET through the BFF", async () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubUpstream();

    const [req, ctx] = readRequest();
    const res = await GET(req, ctx);

    expect(res.status).toBe(200);
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe(`Bearer ${READ_TOKEN}`);
  });

  it("falls back to the session bearer when the govern token file is not mounted (legacy behaviour)", async () => {
    const fetchSpy = stubUpstream();
    const [req, ctx] = decideRequest();
    await POST(req, ctx);
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe("Bearer tok_session");
  });

  it("falls back to the session bearer when the configured file is absent or empty", async () => {
    process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern] = path.join(dir, "not-mounted");
    let fetchSpy = stubUpstream();
    await POST(...decideRequest());
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe("Bearer tok_session");

    writeToken("govern", "\n");
    fetchSpy = stubUpstream();
    await POST(...decideRequest());
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe("Bearer tok_session");
  });

  it("a browser-supplied Authorization header never reaches the gateway", async () => {
    writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubUpstream();
    await POST(...decideRequest({ authorization: "Bearer attacker-chosen" }));
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe(`Bearer ${GOVERN_TOKEN}`);
  });

  it("re-reads the govern token per request — a rotation lands on the next mutation", async () => {
    const file = writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubUpstream();
    await POST(...decideRequest());
    writeFileSync(file, `${GOVERN_TOKEN}.rotated`, "utf8");
    await POST(...decideRequest());
    const second = (fetchSpy.mock.calls[1][1] as { headers: Headers }).headers;
    expect(second.get("authorization")).toBe(`Bearer ${GOVERN_TOKEN}.rotated`);
  });

  it("leaves other services on the session bearer even with token files mounted", async () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubUpstream(201);
    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "100OFF" }),
    });
    const res = await POST(req, { params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }) });
    expect(res.status).toBe(201);
    expect(upstreamHeaders(fetchSpy).get("authorization")).toBe("Bearer tok_session");
  });
});
