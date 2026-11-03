// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../messages/en.json";
import de from "../../../../../../../messages/de.json";
import { scopedClientMessages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({
  getProvider: vi.fn(),
  listProviders: vi.fn(),
  patchProvider: vi.fn(),
  publishProvider: vi.fn(),
  testProvider: vi.fn(),
  transitionProvider: vi.fn(),
}));
vi.mock("../../providers-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../providers-api")>()),
  ...api,
}));

import { ProviderEditor } from "../ProviderEditor";

let root: Root | null = null;
let container: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

describe("provider secret references", () => {
  it("never pre-fills the write-only secret reference field", async () => {
    api.getProvider.mockResolvedValue({
      status: "success",
      data: {
        provider: {
          id: "provider-1", canonicalId: "lms-1", displayName: "LMS", adapterFamily: "lms",
          adapterVersion: "1", authType: "api_token", configSchema: [], capabilities: [],
          requiredScopes: [], approvedOrigins: ["https://lms.example"], secretRefs: ["vault://stored-secret"],
          availability: { mode: "all", tenantIds: [] }, lifecycle: "VALIDATED", version: 1,
          builtin: false, updatedAt: "2026-08-13T10:00:00Z",
        },
        receipts: [],
      },
    });
    api.listProviders.mockResolvedValue({ status: "success", data: [] });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" messages={messages}>
          <ProviderEditor providerId="provider-1" operator={{ name: "Test Operator", email: "operator@example.test", initials: "TO" }} />
        </NextIntlClientProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    const textareas = [...container.querySelectorAll("textarea")];
    expect(textareas[1]?.value).toBe("");
    expect(container.innerHTML).not.toContain("vault://stored-secret");
  });
});

describe("provider localized technical labels", () => {
  async function mount(receipts: unknown[], failure = false) {
    api.getProvider.mockResolvedValue(failure ? { status: "error", httpStatus: 503 } : {
      status: "success",
      data: {
        provider: {
          id: "provider-1", canonicalId: "raw-provider", displayName: "Raw provider", adapterFamily: "raw-family",
          adapterVersion: "1", authType: "api_token", configSchema: [], capabilities: [],
          requiredScopes: [], approvedOrigins: [], availability: { mode: "all", tenantIds: [] },
          lifecycle: "VALIDATED", version: 7, builtin: false, updatedAt: "2026-08-13T10:00:00Z",
        },
        receipts,
      },
    });
    api.listProviders.mockResolvedValue({ status: "success", data: [] });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(de, ["providerDetail"]) as AbstractIntlMessages}>
          <ProviderEditor providerId="provider-1" operator={{ name: "Test Operator", email: "operator@example.test", initials: "TO" }} />
        </NextIntlClientProvider>,
      );
    });
  }
  it("translates adapter and correlation labels while preserving identifiers and receipt evidence", async () => {
    await mount([{
      id: "receipt-1", outcome: "passed", version: 7, correlationId: "abcdefgh-more",
      checks: [{ key: "raw-check", ok: true, detail: "raw-service-detail" }],
    }]);
    expect(container!.textContent).toContain(de.platformB.providerDetail.adapterFamily.replace("{family}", "raw-family"));
    expect(container!.textContent).toContain(de.platformB.providerDetail.correlationReference.replace("{id}", "abcdefgh"));
    expect(container!.textContent).toContain("raw-provider");
    expect(container!.textContent).toContain("v7");
    expect(container!.textContent).toContain("raw-check");
    expect(container!.textContent).toContain("raw-service-detail");
    expect(container!.textContent).not.toContain("corr abcdefgh");
  });
  it("keeps the translated empty-receipts state", async () => {
    await mount([]);
    expect(container!.textContent).toContain(de.platformB.providerDetail.noTestRun);
    expect(container!.textContent).not.toContain(de.platformB.providerDetail.correlationReference.split("{id}")[0]);
  });
  it("keeps failed reads distinct from an empty receipt history", async () => {
    await mount([], true);
    expect(container!.textContent).toContain(de.platformB.providerDetail.readFailure);
    expect(container!.textContent).not.toContain(de.platformB.providerDetail.noTestRun);
    expect(container!.textContent).not.toContain("raw-provider");
  });
});
