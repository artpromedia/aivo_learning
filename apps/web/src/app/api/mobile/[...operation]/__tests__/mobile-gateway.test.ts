import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "../route";

const call = (path: string, method: "GET" | "POST" | "DELETE" = "GET", token?: string, body?: object) => {
  const req = new Request("https://app.example/api/mobile/" + path, {
    method, headers: { cookie: "unused=fixture", ...(token ? {authorization: token} : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return ({ GET, POST, DELETE }[method] ?? GET)(req, { params: Promise.resolve({ operation: path.split("/") }) });
};
describe("native account gateway", () => {
  const upstream = vi.fn();
  beforeEach(() => {
    vi.stubEnv("AUTH_PROVIDER", "dual");
    vi.stubEnv("AIVO_AUTH_ENTRY_V2", "true");
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.test");
    vi.stubGlobal("fetch", upstream);
    upstream.mockReset().mockResolvedValue(Response.json({ phone: null }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("gates routes, rejects unknown targets and requires a native bearer", async () => {
    expect((await call("recovery-contact")).status).toBe(401);
    expect((await call("invitations/accept", "POST", undefined, { token: "link" })).status).toBe(401);
    expect((await call("somewhere/else", "POST", "Bearer proof")).status).toBe(404);
    vi.stubEnv("AIVO_AUTH_ENTRY_V2", "false");
    expect((await call("recovery-contact", "GET", "Bearer proof")).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });
  it("forwards the exact contact proof without cookies or identity hints", async () => {
    await call("recovery-contact/phone", "POST", "Bearer device-proof", { phoneNumber: "+12025550123", userId: "ignored" });
    const [url, options] = upstream.mock.calls[0]!;
    expect(url).toBe("https://identity.test/api/account/recovery-contact/phone");
    expect(options.headers.get("authorization")).toBe("Bearer device-proof");
    expect(options.headers.has("cookie")).toBe(false);
    expect(JSON.parse(options.body)).toEqual({phoneNumber: "+12025550123"});
  });
  it("looks up only the invitation context before sign-in", async () => {
    const reply = await call("invitations/context", "POST", undefined, { token: "opaque-link" });
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expect(upstream.mock.calls[0]?.[0]).toBe("https://identity.test/api/auth/invitations/context");
    expect(upstream.mock.calls[0]?.[1].headers.has("authorization")).toBe(false);
  });
  it("preserves step-up instructions, provider status and retry information", async () => {
    upstream.mockResolvedValueOnce(Response.json({error:"reverification_required"}, {status:403, headers:{"retry-after":"10", "set-cookie":"never=relay"}}));
    const reply = await call("recovery-contact/phone", "DELETE", "Bearer device-proof");
    expect(reply.status).toBe(403);
    expect(await reply.json()).toEqual({error:"reverification_required"});
    expect(reply.headers.get("retry-after")).toBe("10");
    expect(reply.headers.has("set-cookie")).toBe(false);
  });
});
