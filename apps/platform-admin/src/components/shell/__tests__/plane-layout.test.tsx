import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformLayout from "@/app/platform/layout";
import { ControlPlaneShell } from "../ControlPlaneShell";
import { PlatformShell } from "../PlatformShell";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import { WorkforceConsole } from "@/components/workforce/console";

const deps = vi.hoisted(() => ({
  enabled: vi.fn(),
  workforce: vi.fn(),
  authenticate: vi.fn(),
  feed: vi.fn(),
}));
vi.mock("@/lib/control-plane", () => ({ controlPlaneEnabled: deps.enabled }));
vi.mock("@/lib/auth/session", () => ({ readWorkforceSession: deps.workforce }));
vi.mock("@/lib/auth/console", () => ({ requirePlatformView: deps.authenticate }));
vi.mock("@/lib/platform-api/server", () => ({ getPlatformNotifications: deps.feed }));
vi.mock("@/components/shell/ControlPlaneShell", () => ({ ControlPlaneShell: vi.fn() }));
vi.mock("@/components/shell/PlatformShell", () => ({ PlatformShell: vi.fn() }));
vi.mock("@/i18n/ScopedClientMessages", () => ({ ScopedClientMessages: vi.fn() }));
vi.mock("@/components/workforce/console", () => ({ WorkforceConsole: vi.fn() }));
vi.mock("@/i18n/announcements", () => ({ languageAnnouncements: vi.fn() }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

beforeEach(() => {
  vi.resetAllMocks();
  deps.enabled.mockReturnValue(true);
});

describe("platform layout isolation", () => {
  it("authenticates before loading v2 and skips the legacy feed", async () => {
    const result = await PlatformLayout({ children: "page" });
    expect(deps.authenticate).toHaveBeenCalledOnce();
    expect(result.type).toBe(ControlPlaneShell);
    expect(deps.feed).not.toHaveBeenCalled();
  });
  it("fails closed on authentication failure", async () => {
    deps.authenticate.mockRejectedValue(new Error("unauthorized"));
    await expect(PlatformLayout({ children: "page" })).rejects.toThrow("unauthorized");
    expect(deps.feed).not.toHaveBeenCalled();
  });
  it("preserves legacy behavior with the flag disabled", async () => {
    deps.enabled.mockReturnValue(false);
    const result = await PlatformLayout({ children: "page" });
    expect(result.type).toBe(PlatformShell);
    expect(deps.feed).toHaveBeenCalledOnce();
  });
  it.each([true, false])("isolates workforce sessions with flag %s", async (enabled) => {
    deps.enabled.mockReturnValue(enabled);
    deps.workforce.mockResolvedValue({ authenticated: true });
    const result = await PlatformLayout({ children: "sensitive" });
    expect(result.type).toBe(ScopedClientMessages);
    expect(result.props.namespaces.includes("controlRecords")).toBe(enabled);
    expect(result.props.children.type).toBe(WorkforceConsole);
    expect(result.props.children.props.controlRecords).toBe(enabled);
    expect(deps.authenticate).not.toHaveBeenCalled();
    expect(deps.feed).not.toHaveBeenCalled();
  });
});
