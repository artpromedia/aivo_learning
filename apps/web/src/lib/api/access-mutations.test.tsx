import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { readFileSync } from "node:fs";
import path from "node:path";
import messages from "../../../messages/en.json";
import { deactivateDistrictStaff, deactivateSchoolTeacher, revokeSchoolTeacherInvite } from "./index";
import { parseMutationReceipt } from "./mutation-receipt";
import { viaServiceWrite } from "./wire/transport";
import { MutationReceiptPanel } from "@/components/admin/MutationReceiptPanel";

const receipt = (overrides: Record<string, unknown> = {}) => ({
  operationId: "operation-1", actionKey: "district.staff.deactivate",
  actor: { id: "hidden-actor", displayName: "Dana District" }, impersonator: null,
  at: "2026-11-02T11:16:19.478Z", result: "ok", auditStatus: "confirmed", deliveryStatus: "none",
  receiptPath: "/admin/receipts/operation-1", ...overrides,
});
const success = (overrides: Record<string, unknown> = {}) => ({
  success: true, user: { id: "staff-1", deactivatedAt: "2026-11-02T11:16:19.478Z" },
  sessionsRevoked: 1, receipt: receipt(), ...overrides,
});
function mockReply(body: unknown, status = 200) {
  const fetcher = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
function panel(wire: unknown) {
  return renderToStaticMarkup(<NextIntlClientProvider locale="en" timeZone="UTC" messages={{ accessMutations: messages.accessMutations }}>
    <MutationReceiptPanel receipt={parseMutationReceipt(wire)} />
  </NextIntlClientProvider>);
}
describe("district/school access wrappers", () => {
  it.each(["district", "school", "invite"] as const)("sends the explicit %s route with encoded ids, grant and idempotency", async (kind) => {
    const fetcher = mockReply(success());
    const options = { reason: "Access ended", stepUpToken: "grant", idempotencyKey: "key-1" };
    const result = kind === "district" ? await deactivateDistrictStaff("staff/id", options)
      : kind === "school" ? await deactivateSchoolTeacher("staff/id", "school/id", options)
      : await revokeSchoolTeacherInvite("invite/id", "school/id", options);
    expect(result).toMatchObject({ status: "success", data: { success: true, receipt: { operationId: "operation-1" } } });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(kind === "district" ? "/api/bff/identity/api/district/staff/staff%2Fid/deactivate"
      : kind === "school" ? "/api/bff/identity/api/school/teachers/staff%2Fid/deactivate?schoolId=school%2Fid"
      : "/api/bff/identity/api/school/teachers/invites/invite%2Fid?schoolId=school%2Fid");
    expect(init.method).toBe(kind === "invite" ? "DELETE" : "POST");
    expect(init.headers).toMatchObject({ "x-step-up-token": "grant", "idempotency-key": "key-1" });
    if (kind === "invite") expect(init.body).toBeUndefined();
    else expect(JSON.parse(init.body)).toEqual({ reason: "Access ended" });
  });
  it.each([401, 403])("normalizes typed refusal case-insensitively on HTTP %s and retains scope", async (status) => {
    mockReply({ code: "step_up_required", error: "Step-up required", scope: "custom:revoke" }, status);
    expect(await deactivateDistrictStaff("staff", { idempotencyKey: "key" })).toMatchObject({
      status: "error", error: { code: "STEP_UP_REQUIRED", details: { scope: "custom:revoke", httpStatus: status } },
    });
  });
  it.each(["staff_not_found", "self_action", "district_admin_protected", "already_deactivated", "invite_not_found", "invite_already_accepted"])("preserves documented refusal %s", async (code) => {
    mockReply({ code }, 403);
    expect(await revokeSchoolTeacherInvite("invite", null, { idempotencyKey: "key" })).toMatchObject({ status: "error", error: { code } });
  });
  it.each([{ code: "SESSION_EXPIRED", error: "session_expired" }, { error: "invalid_token" }])("keeps the existing other-401 Result unchanged: %j", async (body) => {
    mockReply(body, 401);
    const previous = await viaServiceWrite("identity", "/api/school/teachers/invites/id", { method: "DELETE" }, (w) => w, async () => ({ status: "error" }));
    const current = await revokeSchoolTeacherInvite("id", null, { idempotencyKey: "key" });
    expect(current).toEqual(previous);
    expect(current.error?.code).toBe("SVC_401");
  });
  it.each([null, {}, success({ success: false }), success({ user: {} }), success({ sessionsRevoked: -1 })])("fails closed on malformed success bodies", async (body) => {
    mockReply(body);
    expect(await deactivateDistrictStaff("staff", { idempotencyKey: "key" })).toMatchObject({ status: "error", error: { code: "SVC_PARSE" } });
  });
  it("requires an affirmative invite revocation and handles unavailable receipts separately", async () => {
    mockReply({ success: false });
    expect((await revokeSchoolTeacherInvite("invite")).status).toBe("error");
    mockReply({ success: true, receipt: {} });
    expect(await revokeSchoolTeacherInvite("invite")).toMatchObject({ status: "success", data: { receipt: null } });
  });
  it("returns a transport error on network failure instead of fabricating success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    expect((await deactivateDistrictStaff("staff", { idempotencyKey: "key" })).status).toBe("error");
  });
});
describe("web mutation receipt parser and shared panel", () => {
  it("includes every new key in all ten locale catalogs", () => {
    function keys(value: unknown, prefix = ""): string[] {
      return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => typeof v === "string" ? [prefix + k] : keys(v, prefix + k + "."));
    }
    const expected = keys(messages.accessMutations).sort();
    for (const locale of ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"]) {
      const catalog = JSON.parse(readFileSync(path.resolve(process.cwd(), "messages", locale + ".json"), "utf8"));
      expect(keys(catalog.accessMutations).sort(), locale).toEqual(expected);
    }
  });
  it.each(["pending", "confirmed", "delayed", "failed"] as const)("shows independent audit status %s", (auditStatus) => {
    expect(panel(receipt({ auditStatus }))).toContain(messages.accessMutations.receipt.auditStates[auditStatus]);
  });
  it.each(["none", "queued", "delivering", "delivered", "partial", "failed"] as const)("shows delivery status %s without assuming delivery from success", (deliveryStatus) => {
    const html = panel(receipt({ deliveryStatus }));
    expect(html).toContain(messages.accessMutations.receipt.deliveryStates[deliveryStatus]);
    expect(html.includes(">Delivered<")).toBe(deliveryStatus === "delivered");
  });
  it.each([undefined, null, "future", 123])("shows unavailable copy for unknown/missing enums %s", (status) => {
    const html = panel(receipt({ auditStatus: status, deliveryStatus: status }));
    expect(html).toContain("Audit status unavailable");
    expect(html).toContain("Delivery status unavailable");
    expect(html).not.toContain(">Delivered<");
  });
  it("uses a placeholder for a null name, never the actor id, and links the receipt", () => {
    const html = panel(receipt({ actor: { id: "hidden-actor", displayName: null } }));
    expect(html).toContain("Actor name not recorded");
    expect(html).not.toContain("hidden-actor");
    expect(html).toContain('href="/admin/receipts/operation-1"');
    expect(html).toContain("operation-1");
  });
  it.each([null, undefined, {}, receipt({ at: "invalid" }), receipt({ actor: {} })])("renders a malformed receipt as unavailable", (wire) => {
    expect(panel(wire)).toContain("Receipt unavailable");
  });
  it.each(["https://elsewhere.test", "//elsewhere.test", "/\\elsewhere.test", "/receipt\n"])("does not link unsafe receipt paths", (receiptPath) => {
    expect(panel(receipt({ receiptPath }))).not.toContain("href=");
  });
  it("parses the three documented server-produced receipts", () => {
    const doc = readFileSync(path.resolve(process.cwd(), "../../docs/redesign/addendum/ws4-district-school.md"), "utf8");
    const examples = [...doc.matchAll(/```json\n([\s\S]*?)\n```/g)].flatMap((match) => { try { return [JSON.parse(match[1])]; } catch { return []; } });
    for (const key of ["district.staff.deactivate", "school.staff.deactivate", "school.staff.invite.revoke"]) {
      const wire = examples.find((ex) => ex.receipt?.actionKey === key)?.receipt;
      expect(parseMutationReceipt(wire)?.actionKey).toBe(key);
    }
  });
});
