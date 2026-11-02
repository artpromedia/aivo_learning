// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../messages/en.json";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({
  getProvider: vi.fn(),
  listProviders: vi.fn(),
  patchProvider: vi.fn(),
  publishProvider: vi.fn(),
  testProvider: vi.fn(),
  transitionProvider: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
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
