import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { buildViewModel } from "@/lib/dashboard/registry";
import type { SourceBag } from "@/lib/dashboard/types";
import PlatformOverviewPage from "../page";

const hooks = vi.hoisted(() => ({
  session: vi.fn(), workforce: vi.fn(), build: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readWorkforceSession: hooks.workforce }));
vi.mock("@/lib/auth/console", () => ({ requireConsole: hooks.session }));
vi.mock("@/lib/dashboard/build-dashboard", () => ({ buildDashboard: hooks.build }));
vi.mock("@/components/dashboard/CommandHome", () => ({
  CommandHome: () => <div data-command-home /> ,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({ locale: "en", messages, namespace }),
}));

const readAt = "2026-12-15T12:00:00Z";
const operator = { operatorId: "test-operator", email: "operator@example.invalid" };
const model = (role: "super" | "care", bag: SourceBag) =>
  buildViewModel({ role, bag, period: "7d", operator, readAt });

async function render(home: boolean, plane: boolean, period = "7d") {
  vi.stubEnv("AIVO_PLATFORM_HOME_V3", String(home));
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", String(plane));
  const result = await PlatformOverviewPage({ searchParams: Promise.resolve({ period }) });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {result}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hooks.session.mockResolvedValue({ role: "super" });
  hooks.workforce.mockResolvedValue(null);
  hooks.build.mockResolvedValue(model("super", {}));
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("platform overview selection", () => {
  it.each([[false, false], [false, true], [true, false], [true, true]])(
    "home=%s plane=%s respects the independent switches",
    async (home, plane) => {
      const html = await render(home, plane);
      expect(hooks.session).toHaveBeenCalledWith("overview");
      expect(html.includes("data-platform-home")).toBe(home);
      expect(html.includes("data-command-home")).toBe(!home && plane);
      expect(html.includes(messages.platformOverview.subtitle)).toBe(!home && !plane);
      expect(hooks.build).toHaveBeenCalledTimes(plane && !home ? 0 : 1);
    },
  );

  it("keeps the workforce exit before either dashboard read", async () => {
    hooks.workforce.mockResolvedValue({ active: true });
    expect(await render(true, true)).toBe("");
    expect(hooks.session).not.toHaveBeenCalled();
    expect(hooks.build).not.toHaveBeenCalled();
  });

  it("keeps a failed source out of the all-clear and defaults a bad period", async () => {
    hooks.build.mockResolvedValue(model("super", {
      metrics: { data: null, state: "unavailable", source: "metrics", readAt },
    }));
    const html = await render(true, false, "forever");
    expect(hooks.build).toHaveBeenCalledWith({ role: "super" }, "30d");
    expect(html).toContain(messages.platformOverview.kpiUnavailable);
    expect(html).not.toContain("All clear");
    expect(html).not.toMatch(/<strong[^>]*>0<\/strong>/);
  });

  it("does not expose a support subject in a home row, alert or accessible name", async () => {
    hooks.session.mockResolvedValue({ role: "care" });
    hooks.build.mockResolvedValue(model("care", {
      support: { state: "ok", source: "support", readAt, data: [{
        id: "case-1", subject: "PRIVATE_LEARNER", priority: "urgent", assigneeId: null,
        tenant: "Tenant", tenantId: "tenant-1", status: "open", updatedAt: readAt,
      }] },
    }));
    const html = await render(true, false);
    expect(html).not.toContain("PRIVATE_LEARNER");
    expect(html).toContain("/platform/support");
    expect(html).not.toContain("/platform/impersonation");
  });
});
