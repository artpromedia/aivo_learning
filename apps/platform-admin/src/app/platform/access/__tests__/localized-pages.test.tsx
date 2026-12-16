import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { renderServerMarkup } from "@/test-utils/render-server";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import { clientMessages, loadMessages } from "@/i18n/messages";
import AccessPage from "../page";
import FeatureFlagsPage from "../../feature-flags/page";
import { readAccessDirectorySource, readAssignableRolesSource, readFeatureFlagsSource } from "@/lib/platform-api/server";

vi.mock("@/lib/auth/console", () => ({ requireConsole: async () => ({ operatorId: "operator", wireRole: "PLATFORM_ADMIN", permissions: [] }), mayManage: () => false, operatorOf: () => ({}) }));
vi.mock("@/lib/platform-api/server", () => ({ readAccessDirectorySource: vi.fn(), readAssignableRolesSource: vi.fn(), readFeatureFlagsSource: vi.fn() }));
vi.mock("../AccessClient", () => ({ AccessClient: ({ matrix, roleCols }: { matrix: { label: string }[]; roleCols: { key: string; label: string }[] }) => <div>{matrix.map((row) => <p key={row.label}>{row.label}</p>)}{roleCols.map((role) => <p key={role.key}>{role.label}</p>)}</div> }));
vi.mock("../../feature-flags/FeatureFlagsClient", () => ({ FeatureFlagsClient: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: await loadMessages("de"), namespace }) }));
afterEach(() => vi.clearAllMocks());
async function render(page: typeof AccessPage) {
  const messages = await loadMessages("de") as typeof import("../../../../../messages/en.json");
  return { messages, html: await renderServerMarkup(<NextIntlClientProvider locale="de" timeZone="UTC" messages={clientMessages(messages) as AbstractIntlMessages} onError={error => { throw error; }}>{await page({})}</NextIntlClientProvider>) };
}
describe("localized access and feature-flag server pages", () => {
  it("localizes access headings, summary and imported policy display labels", async () => {
    vi.mocked(readAccessDirectorySource).mockResolvedValue({ data: { operators: [{ status: "active", credentialPending: true }] }, state: "ok", readAt: "2026-11-01", source: "identity-svc" } as Awaited<ReturnType<typeof readAccessDirectorySource>>);
    vi.mocked(readAssignableRolesSource).mockResolvedValue({ state: "unavailable", reason: "unavailable" });
    const { html, messages } = await render(AccessPage);
    for (const key of ["description", "operators", "credentialPending", "teamDevops", "teamCare", "areaTenancy", "areaOperations", "areaIntelligence"] as const) expect(html).toContain(messages.platformB.accessPage[key]);
    expect(html).not.toContain("Infrastructure");
    expect(html).not.toContain("Customer Care");
  });
  it("preserves unavailable access counts without fabricating zeros", async () => {
    vi.mocked(readAccessDirectorySource).mockResolvedValue({ data: null, state: "unavailable", readAt: "2026-11-01", source: "identity-svc" } as Awaited<ReturnType<typeof readAccessDirectorySource>>);
    vi.mocked(readAssignableRolesSource).mockResolvedValue({ state: "unavailable", reason: "unavailable" });
    const { html } = await render(AccessPage);
    expect(html).not.toMatch(/>0<\//);
  });
  it("localizes feature-flag headings and real summary counts", async () => {
    vi.mocked(readFeatureFlagsSource).mockResolvedValue({ data: [{ enabled: true, scope: "global" }, { enabled: false, scope: "tenant" }], state: "ok", readAt: "2026-11-01", source: "admin-svc" } as Awaited<ReturnType<typeof readFeatureFlagsSource>>);
    const { html, messages } = await render(FeatureFlagsPage);
    for (const value of Object.values(messages.platformB.featureFlags)) expect(html).toContain(value);
    expect(html).toContain(">2</");
  });
  it("keeps an empty flag catalog distinct from an unavailable source", async () => {
    vi.mocked(readFeatureFlagsSource).mockResolvedValue({ data: [], state: "ok", readAt: "2026-11-01", source: "admin-svc" } as Awaited<ReturnType<typeof readFeatureFlagsSource>>);
    expect((await render(FeatureFlagsPage)).html).toContain(">0</");
    vi.mocked(readFeatureFlagsSource).mockResolvedValue({ data: null, state: "unavailable", readAt: "2026-11-01", source: "admin-svc" } as Awaited<ReturnType<typeof readFeatureFlagsSource>>);
    expect((await render(FeatureFlagsPage)).html).not.toMatch(/>0<\//);
  });
});
