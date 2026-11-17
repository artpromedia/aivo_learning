// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";

const cs = vi.hoisted(() => ({
  getIntegrationPosture: vi.fn(),
  listLtiPlatforms: vi.fn(),
  getLtiToolConfiguration: vi.fn(),
  createLtiPlatform: vi.fn(),
  deleteLtiPlatform: vi.fn(),
  mintLtiDynamicRegistrationToken: vi.fn(),
}));

vi.mock("@/lib/platform-api/cross-service-reads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform-api/cross-service-reads")>()),
  getIntegrationPosture: cs.getIntegrationPosture,
  listLtiPlatforms: cs.listLtiPlatforms,
  getLtiToolConfiguration: cs.getLtiToolConfiguration,
  createLtiPlatform: cs.createLtiPlatform,
  deleteLtiPlatform: cs.deleteLtiPlatform,
  mintLtiDynamicRegistrationToken: cs.mintLtiDynamicRegistrationToken,
}));

vi.mock("@/components/platform-admin-b/CrossServiceRead", () => ({
  CrossServiceRead: () => null,
}));

import { IntegrationsClient } from "../IntegrationsClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

const FLEET = {
  source: "admin-svc · integrations fleet",
  readAt: "2026-08-13T10:00:00Z",
  state: "ok" as const,
  data: [{
    providerId: "clever", provider: "Clever", kind: "rostering" as const, connections: 3,
    statusCounts: { connected: 3 }, health: "connected" as const, lastSuccessfulSync: null,
    freshCount: undefined, staleCount: undefined, neverSyncedCount: undefined,
  }],
};

describe("integrations fleet & posture", () => {
  it("renders provider health without emoji", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <IntegrationsClient fleet={FLEET} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Clever");
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("renders multi-authority posture cards and tenant LTI setup/dynamic registration flow when canManageProviders is true", async () => {
    cs.getIntegrationPosture.mockResolvedValue({
      state: "ok",
      data: {
        contract: "integration-posture/v1",
        scope: "fleet",
        tenantId: null,
        lti: { platforms: 2, tenantsWithPlatform: 2, deployments: 4, registeredDeployments: 3, lastLaunchAt: null, passbackAttempts: { total: 10, pending: 1, posted: 8, failed: 1 } },
        sso: { samlEnabledTenants: 5, oidcEnabledTenants: 3, enforcedTenants: 4 },
        scim: { activeTokens: 6, lastUsedAt: null, unresolvedGroups: 2 },
        sisImport: { totalJobs: 12, succeeded: 11, withErrors: 1, lastRunAt: null },
        edfiSedm: { featureEnabled: true, availability: "configured", exportRuns: 4, completedRuns: 3, failedRuns: 1, lastExportAt: null },
        readAt: "2026-08-13T10:00:00Z",
      },
    });
    cs.mintLtiDynamicRegistrationToken.mockResolvedValue({
      status: "success",
      data: {
        registrationUrl: "https://api.aivo.test/lti/dynamic-registration?token=tok123",
        expiresAt: "2026-08-13T10:30:00Z",
        tenantId: "tenant-123",
      },
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
          <IntegrationsClient fleet={FLEET} canManageProviders={true} />
        </NextIntlClientProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    // Multi-authority posture cards (I02/I04)
    expect(container.textContent).toContain("LTI 1.3 LMS");
    expect(container.textContent).toContain("SSO & SCIM");
    expect(container.textContent).toContain("SIS & CSV Imports");
    expect(container.textContent).toContain("Ed-Fi / SEDM");
    expect(container.textContent).toContain("SAML: 5");

    // Tenant LTI setup form
    const tenantInput = container.querySelector('input[placeholder="00000000-0000-0000-0000-000000000000"]') as HTMLInputElement;
    expect(tenantInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(tenantInput, "tenant-123");
      tenantInput.dispatchEvent(new Event("input", { bubbles: true }));
      tenantInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const mintBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes(messages.platformB.integrations.ltiMintDynReg),
    );
    expect(mintBtn).toBeTruthy();
    await act(async () => {
      mintBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(cs.mintLtiDynamicRegistrationToken).toHaveBeenCalledWith({ tenantId: "tenant-123" });
    expect(container.textContent).toContain("https://api.aivo.test/lti/dynamic-registration?token=tok123");
  });
});
