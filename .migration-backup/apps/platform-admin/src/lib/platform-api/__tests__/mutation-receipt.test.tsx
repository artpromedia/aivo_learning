import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { readFileSync } from "node:fs";
import path from "node:path";
import messages from "../../../../messages/en.json";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import { parseMutationReceipt } from "../mutation-receipt";
import { setContractCollaborationLimits } from "../index";
import { createProvider, publishProvider } from "@/app/platform/integrations/providers/providers-api";

const receipt = (overrides: Record<string, unknown> = {}) => ({
  operationId: "operation-123", actionKey: "integration.provider.create",
  actor: { id: "private-actor-id", displayName: "Example Operator" }, impersonator: null,
  at: "2026-11-02T11:31:15.046Z", result: "ok", auditStatus: "confirmed",
  deliveryStatus: "none", receiptPath: "/api/admin-svc/platform/receipts/operation-123",
  ...overrides,
});
function render(value: unknown) {
  return renderToStaticMarkup(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
    <MutationReceiptPanel receipt={parseMutationReceipt(value)} />
  </NextIntlClientProvider>);
}
afterEach(() => vi.unstubAllGlobals());

describe("WS1 mutation receipt parser and shared panel", () => {
  it.each(["pending", "confirmed", "delayed", "failed"] as const)("renders audit status %s honestly", (auditStatus) => {
    const html = render(receipt({ auditStatus }));
    expect(html).toContain(messages.mutationReceipts.auditStates[auditStatus]);
    expect(html).toContain("operation-123");
    expect(html).toContain("Example Operator");
    expect(html).toContain('href="/api/admin-svc/platform/receipts/operation-123"');
    expect(html).not.toContain("private-actor-id");
  });
  it.each(["none", "queued", "delivering", "delivered", "partial", "failed"] as const)("renders delivery status %s independently from audit", (deliveryStatus) => {
    const html = render(receipt({ deliveryStatus }));
    expect(html).toContain(messages.mutationReceipts.deliveryStates[deliveryStatus]);
    expect(html.includes(">Delivered<")).toBe(deliveryStatus === "delivered");
  });
  it("uses placeholders rather than ids for null actor and impersonator names", () => {
    const html = render(receipt({ actor: { id: "hidden-id", displayName: null }, impersonator: { id: "another-hidden-id", displayName: null } }));
    expect(html.match(/Actor name not recorded/g)).toHaveLength(2);
    expect(html).not.toContain("hidden-id");
  });
  it.each([undefined, null, "new_status", 1])("keeps unknown or missing enum %s fields unavailable without losing attribution", (status) => {
    const html = render(receipt({ auditStatus: status, deliveryStatus: status, result: status }));
    expect(html).toContain("Audit status unavailable");
    expect(html).toContain("Delivery status unavailable");
    expect(html).toContain("Example Operator");
    expect(html).not.toContain(">Delivered<");
    expect(html).not.toContain("Audit confirmed");
  });
  it.each([null, undefined, {}, { operationId: 42 }, receipt({ actor: null }), receipt({ at: "yesterday" })])("renders malformed receipt as unavailable", (wire) => {
    expect(parseMutationReceipt(wire)).toBeNull();
    expect(render(wire)).toContain("Receipt unavailable");
    expect(render(wire)).not.toContain(">Delivered<");
  });
  it.each(["javascript:alert(1)", "//other.example/receipt", "/\\other.example", "/receipt\nlocation"])("does not link unsafe receipt paths", (receiptPath) => {
    expect(render(receipt({ receiptPath }))).not.toContain("href=");
  });
  it("accepts all three documented server-produced receipts without fabricating omitted delivery fields", () => {
    const document = readFileSync(path.resolve(__dirname, "../../../../../../docs/redesign/addendum/ws1-platform-mutations.md"), "utf8");
    const examples = [...document.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]));
    for (const key of ["contract.collaboration_limits.write", "integration.provider.create", "integration.provider.publish"]) {
      const wire = examples.find((example) => example.receipt?.actionKey === key).receipt;
      expect(parseMutationReceipt(wire)?.actionKey).toBe(key);
      expect(parseMutationReceipt(wire)?.deliveryStatus).toBeNull();
    }
  });
});

describe("three WS1 mutation wrappers", () => {
  it.each(["limits", "create", "publish"] as const)("parses %s receipts and forwards one idempotency key and grant", async (kind) => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ receipt: receipt() })));
    vi.stubGlobal("fetch", fetcher);
    const result = kind === "create" ? await createProvider({ canonicalId: "new", displayName: "New", adapterFamily: "canvas_lms", reason: "Optional note" }, "grant", "same-key")
      : kind === "publish" ? await publishProvider("provider/id", "grant", "same-key", { reason: "Pilot approved" })
      : await setContractCollaborationLimits("contract/id", {
        reason: "Raise caregiver seats", reference: "CHANGE-12",
        limits: { parentsPerLearner: 2, caregiversPerLearner: 3, parentInvitedTherapistsPerLearner: 1, parentInvitedTeachersPerLearner: 1 },
        allow: { allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true },
      }, "grant", "same-key");
    expect(result.status === "success" && result.data.receipt?.actor.displayName).toBe("Example Operator");
    const [url, options] = fetcher.mock.calls[0];
    expect(options.headers).toMatchObject({ "idempotency-key": "same-key", "x-step-up-token": "grant" });
    expect(JSON.parse(options.body).reason).toBeDefined();
    if (kind !== "create") expect(url).toContain("%2Fid");
  });
  it("does not hide a successful mutation when its receipt is malformed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ provider: { id: "created" }, receipt: {} }))));
    expect(await createProvider({ canonicalId: "new", displayName: "New", adapterFamily: "canvas_lms" })).toMatchObject({
      status: "success", data: { provider: { id: "created" }, receipt: null },
    });
  });
});
