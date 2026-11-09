// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { ProviderCatalog } from "@/app/platform/integrations/providers/ProviderCatalog";
import { ProviderEditor } from "@/app/platform/integrations/providers/[id]/ProviderEditor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/auth/StepUpDialog", () => ({
  StepUpDialog: ({ onElevated }: { onElevated: (token: string) => void }) => <button onClick={() => onElevated("issued-grant")}>Grant</button>,
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const operator = { name: "Operator", email: "operator@example.test", initials: "OP" };
const provider = {
  id: "provider-1", canonicalId: "canvas", displayName: "Canvas", adapterFamily: "canvas_lms",
  adapterVersion: "1", authType: "none", configSchema: [], capabilities: [], requiredScopes: [],
  approvedOrigins: [], secretRefs: [], availability: { mode: "all", tenantIds: [] },
  lifecycle: "VALIDATED", version: 1, builtin: true, updatedAt: "2026-11-02T00:00:00Z",
};
const receipt = {
  operationId: "operation-1", actionKey: "integration.provider.create",
  actor: { id: "secret-actor-id", displayName: null }, at: "2026-11-02T00:00:00Z",
  auditStatus: "delayed", deliveryStatus: "queued", result: "ok",
};
let root: Root;
let host: HTMLDivElement;
let replies: Array<{ status: number; body: unknown }>;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  replies = [];
  fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const reply = init?.method === "POST" ? replies.shift()!
      : { status: 200, body: url.endsWith("/providers") ? { providers: [provider] } : url.endsWith("/provider-1") ? { provider, receipts: [] } : {} };
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.body };
  });
  vi.stubGlobal("fetch", fetcher);
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove(); vi.unstubAllGlobals(); vi.clearAllMocks();
});
async function mount(node: ReactNode) {
  await act(async () => root.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>{node}</NextIntlClientProvider>));
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === label);
  expect(button, label).toBeDefined();
  await act(async () => button!.click());
}
async function input(label: string, value: string) {
  const element = [...host.querySelectorAll("input, select")].find((item) => item.getAttribute("aria-label") === label)!;
  await act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
async function fillCreate() {
  await mount(<ProviderCatalog operator={operator} />);
  await input(messages.platformB.providerCatalog.canonicalId, "canvas-east");
  await input(messages.platformB.providerCatalog.displayName, "Canvas East");
  await input(messages.platformB.providerCatalog.adapterFamily, "canvas_lms");
}
describe("provider create and publish surfaces", () => {
  it.each(["create", "publish"] as const)("runs %s through existing step-up, reuses idempotency and shows its actual receipt", async (action) => {
    const operation = action === "create" ? "integration.provider.create" : "integration.provider.publish";
    replies.push({ status: 401, body: { code: "step_up_required", operation, scope: "config:update" } },
      { status: 200, body: { provider, receipt: { ...receipt, actionKey: operation }, affectedConnections: 0, scopeDelta: { added: [], removed: [] } } });
    if (action === "create") await fillCreate();
    else await mount(<ProviderEditor providerId="provider-1" operator={operator} />);
    await click(action === "create" ? messages.platformB.providerCatalog.createDraft : messages.platformB.providerDetail.publish);
    expect(host.textContent).not.toContain("operation-1");
    await click("Grant");
    const calls = fetcher.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(calls).toHaveLength(2);
    const [first, retry] = calls.map(([, init]) => init);
    expect(first.headers["idempotency-key"]).toBeTruthy();
    expect(retry.headers["idempotency-key"]).toBe(first.headers["idempotency-key"]);
    expect(first.headers["x-step-up-token"]).toBeUndefined();
    expect(retry.headers["x-step-up-token"]).toBe("issued-grant");
    expect(first.body).toBe(retry.body);
    expect(host.textContent).toContain("operation-1");
    expect(host.textContent).toContain("Actor name not recorded");
    expect(host.textContent).toContain("Audit delayed");
    expect(host.textContent).toContain("Delivery queued");
    expect(host.textContent).not.toContain("secret-actor-id");
    expect(host.textContent).not.toContain("Delivered");
  });
  it("maps canonical_id_taken beside the create form without claiming success", async () => {
    replies.push({ status: 409, body: { code: "canonical_id_taken", error: "canonical_id_taken" } });
    await fillCreate();
    await click(messages.platformB.providerCatalog.createDraft);
    expect(host.querySelector("#provider-create-error")?.textContent).toBe(messages.platformMutations.errors.canonical_id_taken);
    expect(host.querySelector('[aria-label="Operation receipt"]')).toBeNull();
    expect(host.querySelector('[aria-label="' + messages.platformB.providerCatalog.canonicalId + '"]')?.getAttribute("aria-invalid")).toBe("true");
  });
  it("maps not_validated as an inline publish refusal while retaining the editor", async () => {
    replies.push({ status: 409, body: { code: "not_validated", error: "not_validated" } });
    await mount(<ProviderEditor providerId="provider-1" operator={operator} />);
    await click(messages.platformB.providerDetail.publish);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(messages.platformMutations.errors.not_validated);
    expect(host.querySelector('[aria-label="Operation receipt"]')).toBeNull();
    expect(host.textContent).toContain(messages.platformB.providerDetail.runTest);
  });
});
