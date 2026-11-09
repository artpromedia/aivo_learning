import { afterEach, describe, expect, it, vi } from "vitest";

// G-085: NEXT_PUBLIC_* is inlined at build time, so a mis-set flag in a production
// build must still never render fabricated control-plane data in the browser.
async function loadClient(nodeEnv: string, flag: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("NEXT_PUBLIC_PLATFORM_FIXTURES", flag ?? "");
  return import("../client");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const fixture = () => [{ id: "fx-1", name: "Fixture tenant" }];

describe("platform-admin browser fixture guard", () => {
  it("production + flag true → a 503 stays an error, no fixture data", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const { bffGet } = await loadClient("production", "true");
    const r = await bffGet("admin/api/admin-svc/tenants", fixture);
    expect(r.status).toBe("error");
    expect("data" in r).toBe(false);
  });

  it("production + flag true → a network failure stays an error, no fixture data", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const { bffGet } = await loadClient("production", "true");
    const r = await bffGet("admin/api/admin-svc/tenants", fixture);
    expect(r).toEqual({ status: "error", error: "NETWORK" });
  });

  it("development + flag true → fixtures still render for local previews", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const { bffGet } = await loadClient("development", "true");
    const r = await bffGet("admin/api/admin-svc/tenants", fixture);
    expect(r).toEqual({ status: "success", data: fixture() });
  });

  it("development + flag true → a null fixture preserves the 503 as an unavailable read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const { bffGet } = await loadClient("development", "true");
    const r = await bffGet("admin/api/admin-svc/leads", () => null);
    expect(r).toEqual({ status: "error", error: "HTTP_503" });
  });

  it("development + flag unset → no fixtures", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const { bffGet } = await loadClient("development", undefined);
    const r = await bffGet("admin/api/admin-svc/tenants", fixture);
    expect(r.status).toBe("error");
  });
});
