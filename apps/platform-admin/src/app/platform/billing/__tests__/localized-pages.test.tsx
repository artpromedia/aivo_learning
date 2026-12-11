import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import { clientMessages, loadMessages } from "@/i18n/messages";
import BillingPage from "../page";
import SystemHealthPage from "../../system-health/page";
import { readBillingSource, getPlatformHealth } from "@/lib/platform-api/server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/console", () => ({ requireConsole: async () => ({ role: "platform_super_admin" }), mayManage: () => true }));
vi.mock("@/lib/platform-api/service-cost-access", () => ({ canAccessServiceCost: () => false }));
vi.mock("@/lib/platform-api/server", () => ({ readBillingSource: vi.fn(), getPlatformHealth: vi.fn() }));
vi.mock("../BillingClient", () => ({ BillingClient: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: await loadMessages("de"), namespace }) }));
afterEach(() => vi.clearAllMocks());
async function render(page: typeof BillingPage) {
  const messages = await loadMessages("de") as typeof import("../../../../../messages/en.json");
  return { messages, html: renderToStaticMarkup(<NextIntlClientProvider locale="de" timeZone="UTC" messages={clientMessages(messages) as AbstractIntlMessages} onError={error => { throw error; }}>{await page()}</NextIntlClientProvider>) };
}
describe("localized billing and system-health server pages", () => {
  it("renders real billing values and translated headings", async () => {
    vi.mocked(readBillingSource).mockResolvedValue({ data: [{ mrr: 123, status: "past_due" }], state: "ok", readAt: "2026-11-01", source: "billing-svc" } as Awaited<ReturnType<typeof readBillingSource>>);
    const { html, messages } = await render(BillingPage);
    expect(html).toContain(messages.platformB.billing.title);
    expect(html).toContain(messages.platformB.billing.totalMrr);
    expect(html).toContain("$123");
    expect(html).toContain('href="/platform/billing/recovery"');
  });
  it("keeps unavailable billing values unavailable", async () => {
    vi.mocked(readBillingSource).mockResolvedValue({ data: null, state: "unavailable", readAt: "2026-11-01", source: "billing-svc" } as Awaited<ReturnType<typeof readBillingSource>>);
    const { html, messages } = await render(BillingPage);
    expect(html).toContain(messages.platformB.billing.description);
    expect(html).not.toContain("$0");
  });
  it("localizes the health failure notice rather than claiming a healthy source", async () => {
    vi.mocked(getPlatformHealth).mockResolvedValue([]);
    const { html, messages } = await render(SystemHealthPage);
    expect(html).toContain(messages.platformB.systemHealth.sourceUnavailable);
    expect(html).not.toContain("Service-health probe unavailable");
  });
  it("renders measured latency while keeping missing latency absent", async () => {
    vi.mocked(getPlatformHealth).mockResolvedValue([{ service: "first-svc", status: "ok", latencyMs: 25, uptime: "99%" }, { service: "second-svc", status: "down", latencyMs: null, uptime: "—" }]);
    const { html, messages } = await render(SystemHealthPage);
    expect(html).toContain(messages.platformB.systemHealth.millisecondUnit);
    expect(html).toContain(messages.platformB.systemHealth.uptime);
    expect(html).toContain("25");
    expect(html).not.toContain("0 ms");
  });
});
