// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { clientMessages, scopedClientMessages, loadMessages } from "@/i18n/messages";
import { TenantsClient } from "../TenantsClient";
import { SecurityClient } from "../../security/SecurityClient";
import { FocusOpsClient } from "../../focus-ops/FocusOpsClient";
import { createIncident } from "@/lib/platform-api";
import type { GridQueryState } from "@aivo/admin-contracts/grid";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/platform/security" }));
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: vi.fn(), node: null }) }));
vi.mock("@/lib/platform-api", () => ({ createIncident: vi.fn(), resolveIncident: vi.fn(), suspendTenant: vi.fn(), reactivateTenant: vi.fn(), updateTenant: vi.fn(), requestFocusRelease: vi.fn(), setFocusQuarantine: vi.fn() }));
vi.mock("../TenantDrawer", () => ({ TenantDrawer: () => null }));
const capture = vi.hoisted(() => ({ grid: null as any }));
vi.mock("@/components/ui/AdminDataGrid", () => ({ AdminDataGrid: (props: any) => { capture.grid = props; return <p>{props.emptyTitle}</p>; } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const operator = { name: "Operator", email: "op@example.test", initials: "OP" };
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; capture.grid = null; vi.unstubAllGlobals(); vi.clearAllMocks(); });
async function mount(kind: "tenants" | "security" | "focus") {
  const messages = await loadMessages("de") as typeof import("../../../../../messages/en.json");
  const payload = kind === "security" ? scopedClientMessages(messages, ["security"]) : clientMessages(messages);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const node = kind === "tenants" ? <TenantsClient canManage operator={operator} /> : kind === "security" ? <SecurityClient canManage operator={operator} /> : <FocusOpsClient canManage operator={operator} />;
  await act(async () => root!.render(<NextIntlClientProvider locale="de" timeZone="UTC" messages={payload as AbstractIntlMessages} onError={error => { throw error; }}>{node}</NextIntlClientProvider>));
  return { messages, page: host! };
}
async function fetchRows(rows: unknown[]) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ rows })));
  const query: GridQueryState = { search: "", tab: "", cursor: null, pageSize: 25, sort: null, filters: [] };
  return capture.grid.fetcher(query);
}
describe("localized client copy at browser message boundaries", () => {
  it("localizes missing tenant names without replacing backend names or inventing rows", async () => {
    const { messages } = await mount("tenants");
    const result = await fetchRows([{ id: "1" }, { id: "2", name: "Tenant" }]);
    expect(result.rows.map((row: any) => row.name)).toEqual([messages.tenants.tenant, "Tenant"]);
    expect((await fetchRows([])).rows).toEqual([]);
  });
  it("localizes the missing incident title and preserves backend titles", async () => {
    const { messages } = await mount("security");
    const result = await fetchRows([{ id: "1" }, { id: "2", title: "Backend title" }]);
    expect(result.rows.map((row: any) => row.title)).toEqual([messages.platformB.security.incidentFallback, "Backend title"]);
  });
  it("localizes errors thrown by the incident creation handler", async () => {
    const { messages, page } = await mount("security");
    const copy = messages.platformB.security;
    await act(async () => page.querySelector("button")!.click());
    const dialog = page.querySelector('[role="dialog"]')!;
    const title = dialog.querySelector("input")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Backend title"); title.dispatchEvent(new Event("input", { bubbles: true })); });
    vi.mocked(createIncident).mockResolvedValue({ status: "empty" });
    await act(async () => [...dialog.querySelectorAll("button")].find(button => button.textContent === copy.openIncident)!.click());
    expect(dialog.textContent).toContain(copy.createFailed);
    expect(createIncident).toHaveBeenCalledWith({ title: "Backend title", severity: "sev3", summary: undefined });
  });
  it("localizes row names for each focus queue while retaining opaque IDs", async () => {
    const { messages, page } = await mount("focus");
    const copy = messages.paA.focusOps;
    expect(capture.grid.rowName({ id: "opaque-1" })).toBe(copy.sessionRow.replace("{id}", "opaque-1"));
    await act(async () => [...page.querySelectorAll("button")].find(button => button.textContent?.trim() === copy.releaseRail)!.click());
    expect(capture.grid.rowName({ id: "opaque-2" })).toBe(copy.releaseRow.replace("{id}", "opaque-2"));
    await act(async () => [...page.querySelectorAll("button")].find(button => button.textContent?.trim() === copy.entitlements)!.click());
    expect(capture.grid.rowName({ id: "opaque-3" })).toBe(copy.entitlementRow.replace("{id}", "opaque-3"));
  });
});
