import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import de from "../../../../../messages/de.json";
const mock = vi.hoisted(() => ({ feed: vi.fn() }));
vi.mock("@/lib/auth/console", () => ({ requireConsole: async () => ({}), mayManage: () => false }));
vi.mock("@/lib/platform-api/curriculum-ops", () => ({ getCurriculumOpsFeed: mock.feed }));
vi.mock("../SourceRegistryClient", () => ({ SourceRegistryClient: () => null }));
vi.mock("@/components/platform-admin-a/CurriculumOpsGrid", () => ({ CurriculumOpsGrid: () => null }));
vi.mock("@/components/platform-admin-a/ReadSourceStatus", () => ({ ReadSourceStatus: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: de as AbstractIntlMessages, namespace }),
}));
import CurriculumOpsPage from "../page";
async function render(staleSources: unknown[], ok = true) {
  mock.feed.mockResolvedValue({
    ok, jobs: { byStatus: {}, problems: [] }, versions: { byStatus: {} }, assignments: [],
    coverage: { learners: null, covered: null, fallback: null }, staleSources, lowConfidenceVersions: [],
  });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(de, []) as AbstractIntlMessages}>
      {await CurriculumOpsPage()}
    </NextIntlClientProvider>,
  );
}
describe("curriculum source scope", () => {
  it("translates the platform scope without changing authority and tenant data", async () => {
    const base = { authorityName: "Authority raw", authorityType: "state", verificationStatus: "verified", updatedAt: null };
    const html = await render([{ ...base, id: "1", tenantId: null }, { ...base, id: "2", tenantId: "tenant-raw" }]);
    expect(html).toContain(de.paA.curriculumOps.platformScope);
    expect(html).toContain("Authority raw");
    expect(html).toContain("tenant-raw");
    expect(html).not.toContain(">platform<");
  });
  it("keeps the translated empty source state", async () => {
    expect(await render([])).toContain(de.paA.curriculumOps.noStaleSources);
  });
  it("does not describe an unavailable source as empty", async () => {
    const html = await render([], false);
    expect(html).toContain(de.paA.curriculumOps.theCurriculumOpsFeedIsUnavailableIdentity);
    expect(html).not.toContain(de.paA.curriculumOps.noStaleSources);
  });
});
