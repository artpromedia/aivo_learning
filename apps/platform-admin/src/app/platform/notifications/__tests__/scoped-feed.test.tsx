import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requireConsole } from "@/lib/auth/console";
import { svcJsonMeta, getPlatformNotifications } from "@/lib/platform-api/server";
import { controlPlaneEnabled } from "@/lib/control-plane";
import NotificationsPage from "../page";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/console", () => ({
  requireConsole: vi.fn(async () => ({
    operatorId: "me",
    role: "engineering",
    wireRole: "ENGINEERING",
    mfaVerified: true,
    permissions: ["platform:read", "audit:read"],
  })),
}));
vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: async () => ({ userId: "me", role: "ENGINEERING", mfa: true }),
}));
vi.mock("@/components/primitives", () => ({ PageHeader: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/lib/platform-api/server", () => ({
  getPlatformNotifications: vi.fn(async () => ({})),
  svcJsonMeta: vi.fn(async () => ({ ok: false, reason: "unconfigured" })),
}));
vi.mock("../NotificationsPageClient", () => ({ NotificationsPageClient: () => <div>Legacy</div> }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("server rollout and notification scope", () => {
  it.each([undefined, "", "1", "yes", "TRUE", "false"])("keeps the existing route for %s", async (value) => {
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

it("renders only the authorized source, never a raw event or receipt action", async () => {
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
  const at = "2024-01-01T00:00:00.000Z";
  const audit = {
    source: "admin.audit",
    state: "ok",
    data: [{ ref: "aud_1", at, tone: "warn", messageKey: "audit.review", read: false, target: null }],
    readAt: at,
    sourceAsOf: null,
    missingSources: [],
    reasonCode: null,
  };
  const read = () => NotificationsPage({ searchParams: Promise.resolve({ filter: "unread" }) });
  vi.mocked(svcJsonMeta).mockResolvedValueOnce({ ok: true, body: { audit, nextCursor: "more" } });
  const html = renderToStaticMarkup(await read());
  expect(svcJsonMeta).toHaveBeenCalledWith(
    "admin",
    "/api/admin-svc/platform/notifications?filter=unread&limit=20",
  );
  expect(html).toContain("reviewAudit");
  expect(html).toContain("cursor=more");
  expect(html).not.toMatch(/incidentOpen|markRead|dismiss|aud_1/);
  vi.mocked(svcJsonMeta).mockResolvedValueOnce({
    ok: true,
    body: { audit, incidents: { ...audit, state: "empty", data: [] }, nextCursor: null },
  });
  expect(renderToStaticMarkup(await read())).not.toContain("reviewAudit");
});
