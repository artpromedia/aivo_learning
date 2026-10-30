import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import { readContentLifecycleSource } from "../content-lifecycle-server";

afterEach(() => vi.clearAllMocks());
describe("CMS source outcomes", () => {
  it("reads and adapts the actual packs envelope", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: { packs: [{ id: "p", title: "P", status: "published" }], count: 1 } });
    expect(await readContentLifecycleSource()).toMatchObject({ state: "ok", data: [{ id: "p", lifecycle: "Published" }] });
    expect(svcJsonMeta).toHaveBeenCalledWith("admin", "/api/admin/content-cms/packs");
  });
  it("preserves a real empty list", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: { packs: [], count: 0 } });
    expect(await readContentLifecycleSource()).toMatchObject({ state: "empty", data: [] });
  });
  it("rejects malformed successful responses instead of claiming empty", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: {} });
    expect(await readContentLifecycleSource()).toMatchObject({ state: "unavailable", data: null, reasonCode: "invalid_response" });
  });
  it.each([["forbidden", "permission_limited"], ["network", "unavailable"], ["unconfigured", "not_configured"]] as const)("preserves %s", async (reason, state) => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: false, reason });
    expect(await readContentLifecycleSource()).toMatchObject({ state, data: null });
  });
});
