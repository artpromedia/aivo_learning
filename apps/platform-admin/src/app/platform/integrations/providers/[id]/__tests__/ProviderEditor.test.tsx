// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../messages/en.json";
import de from "../../../../../../../messages/de.json";
import { scopedClientMessages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/platform-admin-b/CrossServiceRead", () => ({
  CrossServiceRead: () => null,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({
  getProvider: vi.fn(),
  listProviders: vi.fn(),
  patchProvider: vi.fn(),
  preflightProvider: vi.fn(),
  publishProvider: vi.fn(),
  rollbackProvider: vi.fn(),
  testProvider: vi.fn(),
  transitionProvider: vi.fn(),
  stepUpRun: vi.fn(),
}));
vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({ run: api.stepUpRun, node: null }),
}));
vi.mock("../../providers-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../providers-api")>()),
  getProvider: api.getProvider,
  listProviders: api.listProviders,
  patchProvider: api.patchProvider,
  preflightProvider: api.preflightProvider,
  publishProvider: api.publishProvider,
  rollbackProvider: api.rollbackProvider,
  testProvider: api.testProvider,
  transitionProvider: api.transitionProvider,
}));

import { ProviderEditor } from "../ProviderEditor";

const operator = { name: "Test Operator", email: "operator@example.test", initials: "TO" };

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
          <ProviderEditor providerId="provider-1" operator={operator} />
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
          <ProviderEditor providerId="provider-1" operator={operator} />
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

describe("I02/I03 provider 409 draft preservation, preflight impact, and rollback step-up", () => {
  it("preserves local draft edits when save returns 409 version_conflict and refreshes server version", async () => {
    api.getProvider
      .mockResolvedValueOnce({
        status: "success",
        data: {
          provider: {
            id: "provider-1", canonicalId: "lms-1", displayName: "LMS v1", adapterFamily: "lms",
            adapterVersion: "1", authType: "api_token", configSchema: [], capabilities: ["roster"],
            requiredScopes: [], approvedOrigins: ["https://lms.example"], secretRefs: [],
            availability: { mode: "all", tenantIds: [] }, lifecycle: "VALIDATED", version: 1,
            builtin: false, updatedAt: "2026-08-13T10:00:00Z",
          },
          receipts: [],
          versions: [],
        },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          provider: {
            id: "provider-1", canonicalId: "lms-1", displayName: "Server Concurrent Edit", adapterFamily: "lms",
            adapterVersion: "1", authType: "api_token", configSchema: [], capabilities: ["roster"],
            requiredScopes: [], approvedOrigins: ["https://lms.example"], secretRefs: [],
            availability: { mode: "all", tenantIds: [] }, lifecycle: "VALIDATED", version: 2,
            builtin: false, updatedAt: "2026-08-13T10:05:00Z",
          },
          receipts: [],
          versions: [],
        },
      });
    api.listProviders.mockResolvedValue({ status: "success", data: [] });
    api.patchProvider.mockResolvedValue({ status: "error", httpStatus: 409, code: "version_conflict", error: "version_conflict" });

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
          <ProviderEditor providerId="provider-1" operator={operator} />
        </NextIntlClientProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const nameInput = [...container.querySelectorAll("input")].find(
      (i) => i.type === "text" && i.value === "LMS v1",
    ) as HTMLInputElement;
    expect(nameInput).toBeTruthy();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(nameInput, "Operator Unsaved Draft");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
      nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const saveBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes(messages.platformB.providerDetail.saveVersion.replace("{from}", "1").replace("{to}", "2")),
    );
    expect(saveBtn).toBeTruthy();

    await act(async () => {
      saveBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(api.patchProvider).toHaveBeenCalledWith("provider-1", expect.objectContaining({ version: 1, displayName: "Operator Unsaved Draft" }));
    expect(nameInput.value).toBe("Operator Unsaved Draft");
    expect(container.textContent).toContain("Someone saved a newer revision while you were editing");
    expect(container.textContent).toContain("v2");
  });

  it("renders preflight impact and executes rollback with integration.provider.publish step-up & receipt", async () => {
    api.getProvider.mockResolvedValue({
      status: "success",
      data: {
        provider: {
          id: "provider-1", canonicalId: "lms-1", displayName: "LMS Prod", adapterFamily: "lms",
          adapterVersion: "1", authType: "oauth2", configSchema: [], capabilities: ["roster"],
          requiredScopes: ["roster.read"], approvedOrigins: ["https://lms.example"], secretRefs: [],
          availability: { mode: "all", tenantIds: [] }, lifecycle: "PUBLISHED", version: 3,
          publishedVersion: 3, builtin: false, updatedAt: "2026-08-13T10:00:00Z",
        },
        receipts: [],
        versions: [
          { id: "ver-2", version: 2, publishedAt: "2026-08-12T00:00:00Z", capabilities: ["roster"], requiredScopes: [], approvedOrigins: [] },
        ],
      },
    });
    api.listProviders.mockResolvedValue({ status: "success", data: [] });
    api.preflightProvider.mockResolvedValue({
      status: "success",
      data: {
        providerId: "provider-1",
        canonicalId: "lms-1",
        lifecycle: "PUBLISHED",
        currentVersion: 3,
        publishedVersion: 3,
        draftValidated: true,
        affectedConnections: 12,
        connectionStatuses: { connected: 12 },
        pendingSyncJobs: 1,
        scopeDelta: { added: ["assignments.write"], removed: [] },
        capabilityDelta: { added: [], removed: [] },
        originsDelta: { added: [], removed: [] },
        reauthorizationRequired: true,
      },
    });
    api.stepUpRun.mockImplementation(async (_op, _title, fn) => {
      const r = await fn("stepup-rb-tok");
      return { status: "succeeded", data: r.data };
    });
    api.rollbackProvider.mockResolvedValue({
      status: "success",
      data: {
        provider: { id: "provider-1", version: 4 },
        rolledBackToVersion: 2,
        affectedConnections: 12,
        receipt: {
          operationId: "rcpt-rb-1",
          actionKey: "integration.provider.publish",
          actor: { id: "op-1", displayName: "Test Operator" },
          at: "2026-08-13T10:15:00Z",
          result: "ok",
          auditStatus: "confirmed",
          deliveryStatus: "none",
        },
      },
    });

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
          <ProviderEditor providerId="provider-1" operator={operator} />
        </NextIntlClientProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const preflightBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes(messages.platformB.providerDetail.checkPreflight),
    );
    expect(preflightBtn).toBeTruthy();
    await act(async () => {
      preflightBtn!.click();
      await Promise.resolve();
    });

    expect(api.preflightProvider).toHaveBeenCalledWith("provider-1");
    expect(container.textContent).toContain("12 connection(s) affected");
    expect(container.textContent).toContain("Added OAuth scopes will require district admins to reauthorize active connections");
    expect(container.textContent).toContain("scope + assignments.write");

    const rollbackBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes(messages.platformB.providerDetail.rollback),
    );
    expect(rollbackBtn).toBeTruthy();
    await act(async () => {
      rollbackBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(api.stepUpRun).toHaveBeenCalledWith("integration.provider.publish", expect.any(String), expect.any(Function));
    expect(api.rollbackProvider).toHaveBeenCalledWith(
      "provider-1",
      expect.objectContaining({ targetVersion: 2 }),
      "stepup-rb-tok",
      expect.any(String),
    );
    expect(container.textContent).toContain("rcpt-rb-1");
  });
});
