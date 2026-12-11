import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requireConsole } from "@/lib/auth/console";
import { getPlatformNotifications } from "@/lib/platform-api/server";
import { controlPlaneEnabled } from "@/lib/control-plane";
import NotificationsPage from "../page";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/console", () => ({ requireConsole: vi.fn(async () => ({ email: "staff@example.test" })) }));
vi.mock("@/components/primitives", () => ({ PageHeader: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/lib/platform-api/server", () => ({ getPlatformNotifications: vi.fn(async () => ({})) }));
vi.mock("../NotificationsPageClient", () => ({ NotificationsPageClient: () => <div>Legacy</div> }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("server rollout and notification scope", () => {
  it.each([undefined, "", "1", "yes", "TRUE", "false"])("keeps the existing route for %s", async value => {
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", value);
    vi.stubEnv("NEXT_PUBLIC_AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
    expect(controlPlaneEnabled()).toBe(false);
    const page = await NotificationsPage({ searchParams: Promise.resolve({ filter: "unread" }) });
    expect(renderToStaticMarkup(page)).toContain("Legacy");
    expect(getPlatformNotifications).toHaveBeenCalledWith({ filter: "unread", limit: 20, tone: undefined });
  });

  it("requires console access and does not read or mount the unscoped feed on a direct visit", async () => {
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
    const html = renderToStaticMarkup(await NotificationsPage({ searchParams: Promise.resolve({}) }));
    expect(requireConsole).toHaveBeenCalledWith("notifications");
    expect(getPlatformNotifications).not.toHaveBeenCalled();
    expect(html).toContain('data-state="not_configured"');
    expect(html).not.toContain("Legacy");
  });
});
