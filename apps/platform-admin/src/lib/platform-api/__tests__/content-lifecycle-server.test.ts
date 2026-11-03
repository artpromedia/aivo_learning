import { afterEach, describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import messages from "../../../../messages/de.json";
import { getTranslations } from "next-intl/server";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => createTranslator({ locale: "de", messages, namespace: "paA.content" })),
}));
import { svcJsonMeta } from "../server";
import { readContentLifecycleSource } from "../content-lifecycle-server";

afterEach(() => vi.clearAllMocks());
describe("CMS source outcomes", () => {
  it("reads and adapts the actual packs envelope", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: { packs: [{ id: "p", title: "P", status: "published" }], count: 1 } });
    expect(await readContentLifecycleSource()).toMatchObject({ state: "ok", data: [{ id: "p", lifecycle: "Published" }] });
    expect(svcJsonMeta).toHaveBeenCalledWith("admin", "/api/admin/content-cms/packs");
    expect(getTranslations).toHaveBeenCalledWith("paA.content");
  });
  it("localizes absent display metadata without changing backend content or lifecycle values", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: { packs: [
      { id: "p", title: "Published course", status: "published" },
      { id: "q", title: "Draft course", status: "draft", version: "v2", subject: "math", gradeBand: "3", updatedAt: "2026-11-01" },
    ] } });
    expect(await readContentLifecycleSource()).toMatchObject({ state: "ok", data: [
      { id: "p", title: "Published course", lifecycle: "Published", version: messages.paA.content.notRecorded, subject: messages.paA.content.notRecorded, gradeBand: messages.paA.content.notRecorded, updatedAt: messages.paA.content.unavailable },
      { id: "q", title: "Draft course", lifecycle: "Draft", version: "v2", subject: "math", gradeBand: "3", updatedAt: "2026-11-01" },
    ] });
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
