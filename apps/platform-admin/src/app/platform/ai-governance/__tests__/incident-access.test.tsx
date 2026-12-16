import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { permissionsForRole, Permission } from "@aivo/security/permissions";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import AiGovernancePage from "../page";

const reads = vi.hoisted(() => ({
  session: vi.fn(),
  cost: vi.fn(async () => ({ data: [] })),
  incidents: vi.fn(async () => ({ data: [] })),
  grid: vi.fn(() => async () => ({})),
}));
vi.mock("@/lib/auth/console", () => ({ requireConsole: reads.session }));
vi.mock("@/lib/platform-api/server", () => ({
  readAiCostsSource: reads.cost,
  readSafetyIncidentsSource: reads.incidents,
}));
vi.mock("@/lib/platform-api/grid", () => ({ cursorFetcher: reads.grid }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string) => key }));
vi.mock("@/components/platform-admin-a/UnavailablePanel", () => ({ UnavailablePanel: () => null }));
vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({ heading }: { heading: string }) => <section>{heading}</section>,
}));
vi.mock("@/components/ui/StatStrip", () => ({
  ReadOnlyPill: () => null,
  StatStrip: ({ sourceId }: { sourceId: string }) => <div>{sourceId}</div>,
}));

describe("governance reads follow the operator's effective capabilities", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each([
    ["MARKETING", permissionsForRole("MARKETING")],
    ["PLATFORM_ADMIN", [Permission.AiRead]],
  ] as const)("keeps spend but omits moderation for %s without content.manage", async (wireRole, permissions) => {
    reads.session.mockResolvedValue({ wireRole, permissions });
    const html = renderToStaticMarkup(await AiGovernancePage());
    expect(reads.session).toHaveBeenCalledWith("ai-governance");
    expect(reads.cost).toHaveBeenCalledOnce();
    expect(reads.incidents).not.toHaveBeenCalled();
    expect(reads.grid).toHaveBeenCalledTimes(1);
    expect(reads.grid).toHaveBeenCalledWith("admin/api/admin-svc/platform/ai-costs", expect.any(Function));
    expect(html).toContain(SOURCE_IDS.aiCosts);
    expect(html).toContain("usageHeading");
    expect(html).not.toContain(SOURCE_IDS.moderation);
    expect(html).not.toContain("incidentsHeading");
  });

  it("keeps both the moderation counts and grid for an authorized operator", async () => {
    reads.session.mockResolvedValue({ wireRole: "PLATFORM_ADMIN", permissions: permissionsForRole("PLATFORM_ADMIN") });
    const html = renderToStaticMarkup(await AiGovernancePage());
    expect(reads.incidents).toHaveBeenCalledOnce();
    expect(reads.grid).toHaveBeenCalledWith("admin/api/admin-svc/moderation", expect.any(Function));
    expect(html).toContain(SOURCE_IDS.moderation);
    expect(html).toContain("incidentsHeading");
    expect(html).toContain("usageHeading");
  });
});
