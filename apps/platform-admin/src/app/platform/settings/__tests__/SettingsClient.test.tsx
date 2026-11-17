// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../../messages/en.json";
import { settingsReadState } from "../read-state";

const settingsApi = vi.hoisted(() => ({
  revokeSession: vi.fn(),
  createApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  createWebhook: vi.fn(),
  updateWebhookStatus: vi.fn(),
  updateNotificationPrefs: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: settingsApi.refresh, push: vi.fn() }),
}));

vi.mock("@/lib/platform-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform-api")>()),
  revokeSession: settingsApi.revokeSession,
  createApiKey: settingsApi.createApiKey,
  revokeApiKey: settingsApi.revokeApiKey,
  createWebhook: settingsApi.createWebhook,
  updateWebhookStatus: settingsApi.updateWebhookStatus,
  updateNotificationPrefs: settingsApi.updateNotificationPrefs,
}));

import { SettingsClient } from "../SettingsClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

async function mountSettings(overrides: Partial<React.ComponentProps<typeof SettingsClient>> = {}) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <SettingsClient
          operator={{ name: "Admin", email: "admin@aivolearning.com", role: "PLATFORM_ADMIN" }}
          sessions={[]}
          sessionsUnavailable={false}
          keys={[]}
          keysUnavailable={false}
          webhooks={[
            { id: "wh-1", url: "https://hooks.example.com/aivo", events: "audit.*", status: "active", lastDelivery: "2026-08-13T09:00:00Z" },
          ]}
          webhooksUnavailable={false}
          integrations={[
            { provider: "Ed-Fi ODS", kind: "sis", status: "unknown", lastSync: null },
          ]}
          integrationsUnavailable={false}
          prefs={[]}
          prefsUnavailable={false}
          canManageWebhooks={true}
          webhookDeliveries={[
            { id: "del-1", webhookId: "wh-1", event: "audit.login", responseStatus: 204, deliveredAt: "2026-08-13T09:00:00Z" },
          ]}
          {...overrides}
        />
      </NextIntlClientProvider>,
    );
  });
}

describe("settings list read states", () => {
  it.each(["sessions", "keys", "webhooks", "notifications"])(
    "keeps failed %s reads unavailable instead of showing an empty state",
    () => {
      expect(settingsReadState(true, 0)).toBe("unavailable");
    },
  );

  it.each(["sessions", "keys", "webhooks", "notifications"])(
    "shows the true empty state for successful empty %s reads",
    () => {
      expect(settingsReadState(false, 0)).toBe("empty");
    },
  );
});

describe("I10 SettingsClient webhooks & integration truth", () => {
  it("supports webhook pause/resume toggle and renders recent webhook deliveries telemetry", async () => {
    settingsApi.updateWebhookStatus.mockResolvedValue({ status: "success", data: { ok: true } });
    await mountSettings({ canManageWebhooks: true });

    const webhooksTab = [...container!.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === enMessages.settings.tabs.webhooks,
    );
    expect(webhooksTab).toBeTruthy();
    await act(async () => webhooksTab!.click());

    expect(container!.textContent).toContain("https://hooks.example.com/aivo");
    expect(container!.textContent).toContain("audit.login");
    expect(container!.textContent).toContain("204");

    const pauseBtn = [...container!.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === enMessages.settings.webhooks.pauseAction,
    );
    expect(pauseBtn).toBeTruthy();
    await act(async () => {
      pauseBtn!.click();
      await Promise.resolve();
    });

    expect(settingsApi.updateWebhookStatus).toHaveBeenCalledWith("wh-1", false);
    expect(settingsApi.refresh).toHaveBeenCalled();
    expect(container!.textContent).toContain("https://hooks.example.com/aivo");
  });

  it("hides webhook creation and toggle controls when canManageWebhooks is false", async () => {
    await mountSettings({ canManageWebhooks: false });

    const webhooksTab = [...container!.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === enMessages.settings.tabs.webhooks,
    );
    await act(async () => webhooksTab!.click());

    expect(container!.textContent).toContain(enMessages.settings.webhooks.readOnlyIntro);
    const buttons = [...container!.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons).not.toContain(`${enMessages.settings.webhooks.add}…`);
    expect(buttons).not.toContain(enMessages.settings.webhooks.pauseAction);
    expect(buttons).not.toContain(enMessages.settings.webhooks.resumeAction);
  });

  it("renders 'unknown' integration status distinctly without inflating to connected", async () => {
    await mountSettings();

    const intTab = [...container!.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === enMessages.settings.tabs.integrations,
    );
    await act(async () => intTab!.click());

    expect(container!.textContent).toContain("Ed-Fi ODS");
    expect(container!.textContent).toContain(enMessages.settings.integrations.statuses.unknown);
    expect(container!.querySelector('a[href="/platform/integrations"]')).not.toBeNull();
  });
});
