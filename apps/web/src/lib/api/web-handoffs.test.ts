import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWebHandoff } from "./web-handoffs";
import { createWebHandoff, getWebHandoff, completeWebHandoff } from "./index";
import { setAuthHeaderProvider } from "./wire/base";
const id = "00000000-0000-4000-8000-000000000001";
const receipt = { id, destination: "/teacher/review-queue?learner=a", status: "pending", issuedAt: "2026-10-01T10:00:00.000Z", expiresAt: "2026-10-01T10:30:00.000Z", completedAt: null };
afterEach(() => { vi.unstubAllGlobals(); setAuthHeaderProvider(() => ({})); });
describe("web handoff wrappers and strict parser", () => {
  it.each(["pending", "expired", "completed"])("accepts a valid %s receipt", (status) => {
    const handoff = { ...receipt, status, completedAt: status === "completed" ? "2026-10-01T10:01:00.000Z" : null };
    expect(parseWebHandoff({ handoff }, id)).toEqual(handoff);
  });
  it.each([null, {}, { handoff: {} }, { handoff: { ...receipt, id: "not-uuid" } }, { handoff: { ...receipt, status: "confirmed" } },
    { handoff: { ...receipt, status: "completed" } }, { handoff: { ...receipt, completedAt: "2026-10-01T10:01:00.000Z" } },
    { handoff: { ...receipt, issuedAt: "yesterday" } }, { handoff: { ...receipt, expiresAt: receipt.issuedAt } },
    { handoff: { ...receipt, destination: "//evil.test" } }])("rejects malformed or contradictory receipts %j", (wire) => {
    expect(parseWebHandoff(wire, id)).toBeNull();
  });
  it("rejects mismatched read identities", () => {
    expect(parseWebHandoff({ handoff: receipt }, "00000000-0000-4000-8000-000000000002")).toBeNull();
  });
  it("uses web-origin paths and the existing native bearer header provider", async () => {
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ status: "success", data: { handoff: receipt } }))));
    vi.stubGlobal("fetch", fetcher);
    setAuthHeaderProvider(() => ({ Authorization: "Bearer test-token" }));
    expect(await createWebHandoff(receipt.destination)).toEqual({ status: "success", data: receipt });
    await getWebHandoff(id);
    await completeWebHandoff(id);
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual(["/api/handoffs", `/api/handoffs/${id}`, `/api/handoffs/${id}/complete`]);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { Authorization: "Bearer test-token" }, body: JSON.stringify({ destination: receipt.destination }) });
  });
  it("rejects successful but invalid payloads", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "success", data: {} }))));
    expect(await getWebHandoff(id)).toMatchObject({ status: "error", error: { code: "INVALID_PAYLOAD" } });
  });
  it("never accepts a success envelope on a failed HTTP response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "success", data: { handoff: receipt } }), { status: 503 })));
    expect(await getWebHandoff(id)).toMatchObject({ status: "error" });
  });
  it("preserves expiry errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "error", error: { code: "handoff_expired" } }), { status: 409 })));
    expect(await completeWebHandoff(id)).toMatchObject({ status: "error", error: { code: "handoff_expired" } });
  });
  it("returns unavailable on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await createWebHandoff(receipt.destination)).toMatchObject({ status: "error" });
  });
});
