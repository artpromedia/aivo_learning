/**
 * B01: the platform BFF forwards only allowlisted (svc, method, path) tuples
 * (lib/platform-api/bff-allowlist.ts). Pinned here:
 *   - every console call site in apps/platform-admin/src matches the allowlist
 *     (the same extractor CI runs with --check);
 *   - an off-list path or verb is a 404 and never reaches the upstream;
 *   - an allowlisted call still proxies with the server-side identity;
 *   - model-serving stays delegated to its own C02 allowlist.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { isAllowed, PLATFORM_BFF_ALLOWLIST } from "@/lib/platform-api/bff-allowlist";

vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: vi.fn(),
  writePlatformSession: vi.fn(),
}));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(() => false),
  mintPlatformServiceToken: vi.fn(),
  mintHumanDelegation: vi.fn(),
}));

import { readPlatformSession } from "@/lib/auth/session";
import { GET, POST, DELETE } from "../route";

const SESSION_FIXTURE = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  email: "ops@aivolearning.com",
  accessToken: "tok_live",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
};

const REPO_ROOT = resolve(__dirname, "../../../../../../../../..");

function request(method: string, svc: string, path: string[], body?: unknown) {
  const req = new NextRequest(`http://admin.local/api/bff/${svc}/${path.join("/")}`, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  return [req, { params: Promise.resolve({ svc, path }) }] as const;
}

const fetchSpy = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADMIN_SVC_URL = "http://admin-svc.test:3000";
  process.env.BILLING_SVC_URL = "http://billing-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION_FIXTURE as never);
  fetchSpy.mockResolvedValue(new Response(JSON.stringify({ tenants: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchSpy);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("platform BFF allowlist covers every console call site", () => {
  it("passes the extractor's coverage check", () => {
    const out = execFileSync(
      process.execPath,
      [resolve(REPO_ROOT, "apps/web/scripts/extract-bff-calls.mjs"), "--check", "--target", "platform-admin"],
      { encoding: "utf8" },
    );
    expect(out).toMatch(/\[platform-admin\] ok: \d+ BFF call sites/);
  }, 120_000);

  it("does not repeat the delegated model-serving routes", () => {
    expect(PLATFORM_BFF_ALLOWLIST["model-serving"]).toBeUndefined();
    expect(isAllowed("model-serving", "POST", ["internal", "model-program", "sources"])).toBe(true);
  });
});

describe("platform BFF proxy", () => {
  it("forwards an allowlisted call with the session identity", async () => {
    const res = await GET(...request("GET", "admin", ["api", "admin-svc", "tenants"]));
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://admin-svc.test:3000/api/admin-svc/tenants");
    const headers = init.headers as Headers;
    expect(headers.get("x-aivo-user")).toBe("op_1");
    expect(headers.get("authorization")).toBe("Bearer tok_live");
  });

  it("refuses an off-list path with 404 and no upstream request", async () => {
    const res = await GET(...request("GET", "admin", ["api", "admin-svc", "internal", "secrets"]));
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "NOT_FOUND", code: "NOT_FOUND" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses an unknown verb on a known path", async () => {
    const res = await DELETE(...request("DELETE", "admin", ["api", "admin-svc", "tenants"]));
    expect(res.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses traversal segments", async () => {
    for (const bad of ["..", "%2e%2e"]) {
      const res = await POST(...request("POST", "billing", ["api", "billing", "admin", "coupons", bad, "bulk"], {}));
      expect(res.status).toBe(404);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
