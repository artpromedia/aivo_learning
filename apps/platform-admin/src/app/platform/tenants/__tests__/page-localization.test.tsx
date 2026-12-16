import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { renderServerMarkup } from "@/test-utils/render-server";
import { createTranslator, NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import de from "../../../../../messages/de.json";
const mock = vi.hoisted(() => ({ read: vi.fn(), manage: true }));
vi.mock("@/lib/auth/console", () => ({
  requireConsole: async () => ({}), mayManage: () => mock.manage, operatorOf: () => ({}),
}));
vi.mock("@/lib/platform-api/server", () => ({ readTenantsSource: mock.read }));
vi.mock("../TenantsClient", () => ({ TenantsClient: () => null }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace = "tenants") => createTranslator({ locale: "de", messages: de, namespace: namespace as "tenants" }),
}));
import TenantsPage from "../page";
beforeEach(() => { mock.manage = true; });
async function render(data: unknown[] | null) {
  mock.read.mockResolvedValue({
    state: data == null ? "unavailable" : data.length ? "ok" : "empty",
    data, source: "admin-svc", readAt: "2026-01-01T00:00:00Z",
  });
  return renderServerMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(de, []) as AbstractIntlMessages}>
      {await TenantsPage({})}
    </NextIntlClientProvider>,
  );
}
describe("tenant server page", () => {
  it("translates headings, provisioning action, and summary labels", async () => {
    const html = await render([{ status: "active" }, { status: "trial" }, { status: "suspended" }]);
    for (const text of Object.values(de.tenants.page)) expect(html).toContain(text.replace("&", "&amp;"));
    expect(html).toContain(de.tenants.active);
    expect(html).toContain(de.tenants.suspended);
    expect(html).toContain('href="/platform/provision"');
    expect(html).toContain(">3<");
    expect(html).toContain(de.platformOverview.readFromSource.replace("{time}", `00:00:00 ${de.platformOverview.utc}`));
    expect(html).not.toContain("Tenants &amp; districts");
  });
  it("retains a real empty summary and hides provisioning for a read-only operator", async () => {
    mock.manage = false;
    const html = await render([]);
    expect(html).toContain(">0<");
    expect(html).toContain(de.platformB.common.readOnly);
    expect(html).not.toContain('href="/platform/provision"');
  });
  it("does not turn an unavailable summary into zero tenants", async () => {
    const html = await render(null);
    expect(html).toContain(de.platformOverview.kpiUnavailable);
    expect(html).not.toContain(">0<");
  });
  // The control plane (AIVO_PLATFORM_CONTROL_PLANE_V2) adds the records link,
  // an async server component; the page renders with it on and off.
  describe("with the control plane", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("on: links to the tenant records", async () => {
      vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
      const html = await render([{ status: "active" }]);
      expect(html).toContain('href="/platform/tenants?records=1"');
      expect(html).toContain(de.platformB.controlRecords.records);
    });
    it("off: no records link", async () => {
      vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "false");
      const html = await render([{ status: "active" }]);
      expect(html).not.toContain("?records=1");
    });
  });
});
