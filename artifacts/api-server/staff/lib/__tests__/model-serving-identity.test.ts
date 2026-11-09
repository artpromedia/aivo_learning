/**
 * CC-05 — console proxy workload identity for model-serving-svc.
 *
 * The gateway verifies audience-bound projected service-account tokens per
 * scope instead of the static INTERNAL_SERVICE_TOKEN. These tests pin the
 * proxy-side contract:
 *   · token file present → `Authorization: Bearer <file contents, trimmed>`,
 *     re-read on every call (kubelet rotation needs no restart);
 *   · env var unset / file missing / file empty → null, and the server read
 *     path keeps the session bearer (the pre-CC-05 behaviour: ignored by the
 *     gateway on static-mode open reads, rejected in dual / identity);
 *   · the token value is NEVER written to any console channel;
 *   · server reads present the `read` token even when the govern token is
 *     also mounted, and other services are untouched.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// server.ts is a server-only module; neutralize the Next.js guard and the
// cookie-backed session / mint modules so the read path runs under vitest.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn() }));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(() => false),
  mintPlatformServiceToken: vi.fn(async () => null),
}));

import {
  MODEL_SERVING_TOKEN_FILE_ENV,
  modelServingAuthorization,
  modelServingScopeFor,
  readModelServingWorkloadToken,
  type ModelServingScope,
} from "@/lib/platform-api/model-serving-identity";
import { svcJsonMeta } from "@/lib/platform-api/server";
import { readPlatformSession } from "@/lib/auth/session";

const SESSION = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
  accessToken: "tok_session",
};

// Shapes only — nothing here is a real credential.
const READ_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-read-projected-token.sig";
const GOVERN_TOKEN = "eyJhbGciOiJSUzI1NiJ9.cc05-govern-projected-token.sig";

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace"] as const;

let dir: string;
let consoleSpies: MockInstance[];

function writeToken(scope: ModelServingScope, value: string): string {
  const file = path.join(dir, scope);
  writeFileSync(file, value, "utf8");
  process.env[MODEL_SERVING_TOKEN_FILE_ENV[scope]] = file;
  return file;
}

function loggedText(): string {
  return consoleSpies
    .flatMap((s) => s.mock.calls.flat())
    .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
    .join("\n");
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "aivo-cc05-token-"));
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.read];
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern];
  process.env.MODEL_SERVING_SVC_URL = "http://model-serving-svc.test:3000";
  process.env.ADMIN_SVC_URL = "http://admin-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION as never);
  consoleSpies = CONSOLE_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.read];
  delete process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("readModelServingWorkloadToken", () => {
  it("returns the trimmed file contents when the projected token is mounted", () => {
    writeToken("read", `  ${READ_TOKEN}\n`);
    expect(readModelServingWorkloadToken("read")).toBe(READ_TOKEN);
    expect(modelServingAuthorization("read")).toBe(`Bearer ${READ_TOKEN}`);
  });

  it("re-reads the file on every call — a kubelet rotation needs no restart", () => {
    const file = writeToken("govern", GOVERN_TOKEN);
    expect(readModelServingWorkloadToken("govern")).toBe(GOVERN_TOKEN);
    writeFileSync(file, `${GOVERN_TOKEN}.rotated\n`, "utf8");
    expect(readModelServingWorkloadToken("govern")).toBe(`${GOVERN_TOKEN}.rotated`);
  });

  it("returns null when the env var is unset", () => {
    expect(readModelServingWorkloadToken("read")).toBeNull();
    expect(modelServingAuthorization("read")).toBeNull();
  });

  it("returns null when the file is missing, unreadable or empty", () => {
    process.env[MODEL_SERVING_TOKEN_FILE_ENV.read] = path.join(dir, "does-not-exist");
    expect(readModelServingWorkloadToken("read")).toBeNull();

    writeToken("read", "   \n");
    expect(readModelServingWorkloadToken("read")).toBeNull();

    // A directory is unreadable as a file (EISDIR) — still a clean null.
    process.env[MODEL_SERVING_TOKEN_FILE_ENV.read] = dir;
    expect(readModelServingWorkloadToken("read")).toBeNull();

    if (typeof process.getuid === "function" && process.getuid() !== 0) {
      const file = writeToken("govern", GOVERN_TOKEN);
      chmodSync(file, 0o000);
      expect(readModelServingWorkloadToken("govern")).toBeNull();
    }
  });

  it("reads each scope from its own file", () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", GOVERN_TOKEN);
    expect(readModelServingWorkloadToken("read")).toBe(READ_TOKEN);
    expect(readModelServingWorkloadToken("govern")).toBe(GOVERN_TOKEN);
  });

  it("never writes the token to any console channel — present, missing or empty", () => {
    writeToken("read", READ_TOKEN);
    readModelServingWorkloadToken("read");
    process.env[MODEL_SERVING_TOKEN_FILE_ENV.govern] = path.join(dir, "missing");
    readModelServingWorkloadToken("govern");
    writeToken("govern", "");
    readModelServingWorkloadToken("govern");
    const text = loggedText();
    expect(text).not.toContain(READ_TOKEN);
    expect(text).not.toContain(GOVERN_TOKEN);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("modelServingScopeFor", () => {
  it("maps reads to the read scope and every mutation to program.govern", () => {
    expect(modelServingScopeFor("GET")).toBe("read");
    expect(modelServingScopeFor("get")).toBe("read");
    expect(modelServingScopeFor("HEAD")).toBe("read");
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) expect(modelServingScopeFor(m)).toBe("govern");
  });
});

describe("svcJsonMeta('model-serving') — server-component reads", () => {
  function stubFetch(body: unknown = { deployments: [] }) {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    return fetchSpy;
  }
  const sentHeaders = (fetchSpy: ReturnType<typeof vi.fn>): Record<string, string> =>
    (fetchSpy.mock.calls[0][1] as { headers: Record<string, string> }).headers;

  it("sends the projected read token as the bearer and keeps the session-derived actor headers", async () => {
    writeToken("read", `${READ_TOKEN}\n`);
    const fetchSpy = stubFetch();

    const meta = await svcJsonMeta("model-serving", "/api/model-serving/readiness");

    expect(meta.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe("http://model-serving-svc.test:3000/api/model-serving/readiness");
    const h = sentHeaders(fetchSpy);
    expect(h.authorization).toBe(`Bearer ${READ_TOKEN}`);
    expect(h["x-aivo-user"]).toBe("op_1");
    expect(h["x-aivo-active-role"]).toBe("PLATFORM_ADMIN");
    expect(h["x-aivo-surface"]).toBe("platform-admin");
    expect(loggedText()).not.toContain(READ_TOKEN);
  });

  it("falls back to the session bearer when no token file is configured (legacy behaviour)", async () => {
    const fetchSpy = stubFetch();
    const meta = await svcJsonMeta("model-serving", "/deployments");
    expect(meta.ok).toBe(true);
    expect(sentHeaders(fetchSpy).authorization).toBe("Bearer tok_session");
  });

  it("falls back to the session bearer when the configured file is absent", async () => {
    process.env[MODEL_SERVING_TOKEN_FILE_ENV.read] = path.join(dir, "not-mounted");
    const fetchSpy = stubFetch();
    await svcJsonMeta("model-serving", "/deployments");
    expect(sentHeaders(fetchSpy).authorization).toBe("Bearer tok_session");
  });

  it("presents the READ token for reads even when the govern token is also mounted", async () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubFetch();
    await svcJsonMeta("model-serving", "/model-program/source-cards");
    expect(sentHeaders(fetchSpy).authorization).toBe(`Bearer ${READ_TOKEN}`);
    expect(loggedText()).not.toContain(GOVERN_TOKEN);
  });

  it("picks up a rotated token on the next read without a restart", async () => {
    const file = writeToken("read", READ_TOKEN);
    const fetchSpy = stubFetch();
    await svcJsonMeta("model-serving", "/deployments");
    writeFileSync(file, `${READ_TOKEN}.rotated`, "utf8");
    await svcJsonMeta("model-serving", "/deployments");
    expect((fetchSpy.mock.calls[1][1] as { headers: Record<string, string> }).headers.authorization).toBe(
      `Bearer ${READ_TOKEN}.rotated`,
    );
  });

  it("leaves other services on the session bearer even with token files mounted", async () => {
    writeToken("read", READ_TOKEN);
    writeToken("govern", GOVERN_TOKEN);
    const fetchSpy = stubFetch({ tenants: [] });
    await svcJsonMeta("admin", "/api/admin-svc/tenants");
    expect(sentHeaders(fetchSpy).authorization).toBe("Bearer tok_session");
  });
});
