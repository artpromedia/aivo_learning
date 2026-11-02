// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RequestDetailClient } from "@/app/platform/privacy/requests/[id]/RequestDetailClient";
import messages from "../../../../messages/en.json";
import { statusMeta } from "@/app/platform/privacy/requests/PrivacyRequestsClient";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let container: HTMLDivElement | undefined;
afterEach(() => { act(() => root?.unmount()); container?.remove(); vi.unstubAllGlobals(); });

async function render(evidence: unknown[], timeline: unknown[] = []) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ request: { id: "request", status: "fulfilled", type: "erasure", evidence }, timeline }))));
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <RequestDetailClient requestId="request" />
      </NextIntlClientProvider>,
    );
  });
  return container.textContent ?? "";
}
describe("request detail completion claims", () => {
  it("does not claim full fulfillment from export cleanup alone", async () => {
    const text = await render([{ exportArtifactsErased: 4, failedArtifactIds: [] }]);
    expect(text).toContain("scoped/unconfirmed");
    expect(text).toContain("full request fulfillment is not confirmed");
    expect(text).not.toContain("Hard deleted");
    expect(text).toContain("Dependency");
    expect(statusMeta("fulfilled")).toMatchObject({ glyph: "✓", labelKey: "fulfilledScoped", tone: "neutral" });
  });
  it("surfaces nested scoped evidence and timeline receipts", async () => {
    const text = await render([{ receipt: { scope: "declared_classes", coverage: "direct_subject_fields", externalOwnersPending: ["json-owner"] } }], [{ id: "event", eventType: "execution", createdAt: "today", detail: { receipt: { fullDsarConfirmed: false } } }]);
    for (const label of ["declared_classes", "direct_subject_fields", "json-owner", "fullDsarConfirmed", "false"]) expect(text).toContain(label);
    expect(text).toContain("full request fulfillment is not confirmed");
  });
  it("only allows explicit true evidence to claim full fulfillment", async () => {
    expect(await render([{ fullDsarConfirmed: true }])).toContain("Full request fulfillment explicitly confirmed");
  });
});
