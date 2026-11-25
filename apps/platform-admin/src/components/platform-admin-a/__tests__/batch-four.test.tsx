// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import messages from "../../../../messages/en.json";
import deMessages from "../../../../messages/de.json";
import { clientMessages } from "@/i18n/messages";
import { ContentClient } from "@/app/platform/content/ContentClient";
import { ContentWorkflowClient } from "@/app/platform/content/[packId]/ContentWorkflowClient";
import { ContentSufficiencyDetailClient } from "@/app/platform/content/sufficiency/ContentSufficiencyClient";
import { SourceRegistryClient } from "@/app/platform/curriculum-ops/SourceRegistryClient";
import { CurriculumMappingsClient } from "@/app/platform/curriculum-mappings/CurriculumMappingsClient";
import { SectionStateProvider } from "@/components/ui/SectionState";
import { adaptContentPacks } from "@/lib/platform-api/content-lifecycle";
import { workflowSchema, type ContentDetail } from "@/lib/platform-api/content-lifecycle-workflow";
import type { ContentSufficiencyForecast } from "@/lib/platform-api/content-sufficiency";
import { forecastShortageState, inventoryComplete } from "../forecast-evidence";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/platform-api", () => ({
  importContentPack: vi.fn(), validateContentPack: vi.fn(),
  createJurisdiction: vi.fn(), updateJurisdiction: vi.fn(), deleteJurisdiction: vi.fn(), previewJurisdiction: vi.fn(),
}));
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove(); host = null; root = null;
  window.localStorage.clear(); window.sessionStorage.clear();
  vi.unstubAllGlobals();
});
async function mount(node: ReactNode, locale = "en", catalog: AbstractIntlMessages = messages) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={catalog}><SectionStateProvider>{node}</SectionStateProvider></NextIntlClientProvider>));
  return host;
}
const at = "2026-05-01T12:00:00Z", digest = "a".repeat(64);
const detail: ContentDetail = { id: "synthetic-pack", title: "Synthetic pack", version: "1", status: "published", contentDigest: digest, review: null };
const workflow = () => workflowSchema.parse({
  contract: "content-workflow/v1", packId: detail.id, version: detail.version, contentDigest: digest, tasks: [], reviews: [], publication: null, serving: null,
  caller: { id: "synthetic-operator", capabilities: ["content.withdraw"] }, allowedActions: ["withdraw"], asOf: at,
});
function forecast(coverage: "complete" | "partial", unavailable = false, shortage = false) {
  return { coverage, inventorySources: [{ status: unavailable ? "unavailable" : "available" }], firstShortage: shortage ? { day: 8 } : null } as unknown as ContentSufficiencyForecast;
}
describe("Batch 4 evidence boundaries", () => {
  it.each([null, undefined])("missing forecast is unknown, never no-shortage (%s)", (value) => {
    expect(forecastShortageState(value)).toBe("unknown");
    expect(inventoryComplete(value)).toBe(false);
  });
  it("partial or unavailable inventory cannot confirm no shortage", () => {
    expect(forecastShortageState(forecast("partial"))).toBe("unknown");
    expect(forecastShortageState(forecast("complete", true))).toBe("unknown");
    expect(forecastShortageState(forecast("partial", false, true))).toBe("unknown");
  });
  it("complete inventory distinguishes a shortage from a confirmed no-shortage forecast", () => {
    expect(forecastShortageState(forecast("complete", false, true))).toBe("shortage");
    expect(forecastShortageState(forecast("complete"))).toBe("none");
  });
  it("pins content provenance identities", () => {
    expect(CONTENT_SOURCE_IDS).toEqual({
      packs: "admin-svc · /content-cms/packs", pack: "content-cms · pack", workflow: "content-cms · workflow",
      sufficiency: "admin-svc · content-sufficiency", ops: "identity-svc · /platform/curriculum-ops",
      metrics: "learning-svc · metrics", backlog: "learning-svc · backlog",
    });
  });
  it.each(["partial", "complete", "empty", "unavailable"])("renders inventory evidence without inferred zeros (%s)", async (state) => {
    const scenario = { learners: 10, sessionsPerWeek: 3, itemsPerSession: { teaching: 1, practice: 2, independent_check: 1, delayed_transfer_probe: 0 }, maxExposuresPerItem: 3, spacedRepetitionShare: .2, confidence: "low" };
    const scope = { id: "synthetic-scope", scopeKey: "synthetic-scope", name: "Synthetic scope", tenantId: null, targetSkills: [], prerequisiteBand: null, language: "en", responseModes: ["text"], requiredAccommodations: [], scenario, status: "active", version: 1, createdBy: "synthetic-operator", createdAt: at, updatedAt: at };
    const row = { id: "synthetic-forecast", scopeId: scope.id, scopeVersion: 1, runNo: 1, asOf: null, coverage: state === "complete" ? "complete" : "partial", inventorySources: [], cells: [], firstShortage: null, assumptions: [], unknowns: [], confidence: "low", risks: [], digest, computedBy: "synthetic-operator", engineVersion: "synthetic", createdAt: at };
    const tasks = state === "complete" ? [{ id: "synthetic-task", skillId: "synthetic-skill", kind: "teaching", language: "en", responseMode: "text", shortfall: 1, reviewState: "queued" }] : [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ scope, forecasts: state === "empty" ? [] : [row], tasks }), { status: state === "unavailable" ? 503 : 200 })));
    const page = await mount(<ContentSufficiencyDetailClient scopeId={scope.id} canManage={true} />);
    const reviewControls = [...page.querySelectorAll("select")].filter((select) => select.getAttribute("aria-label") === messages.paA.sufficiency.reviewState);
    expect(reviewControls).toHaveLength(state === "unavailable" ? 0 : state === "complete" ? 2 : 1);
    if (state === "partial") {
      expect(page.textContent).toContain(messages.contentSufficiency.forecast.partialInventory);
      expect(page.textContent).not.toContain("Eligible to serve across cells: 0");
    } else if (state === "complete") expect(page.textContent).toContain("Eligible to serve across cells: 0");
    else expect(page.textContent).not.toContain("Eligible to serve across cells:");
  });
  it.each(["populated", "empty", "unavailable", "malformed"])("keeps registry reads truthful and status controls localized (%s)", async (state) => {
    const source = { id: "synthetic-source", authorityName: "Synthetic authority", authorityType: "state", sourceType: "document", verificationStatus: "verified", documents: state === "malformed" ? null : 8, versions: 12, publishedVersions: 9, liveAssignments: 3, licensing: {} };
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ sources: state === "empty" ? [] : [source] }), { status: state === "unavailable" ? 503 : 200 })));
    const page = await mount(<SourceRegistryClient canManage={true} />);
    expect(page.textContent).toContain(messages.paA.curriculumOps.statuses.all);
    if (state === "populated") {
      expect(page.textContent).toContain(source.authorityName);
      await act(async () => page.querySelector('tr[role="button"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      expect([...page.querySelectorAll("button")].filter((button) => button.textContent === messages.paA.curriculumOps.statuses.verified)).toHaveLength(2);
    } else if (state === "empty") expect(page.textContent).toContain(messages.paA.curriculumOps.noCurriculumSources);
    else expect(page.textContent).toContain(messages.paA.curriculumOps.theSourceRegistryIsUnavailable);
  });
  it.each([0, 2])("localizes registry decision buttons and receipts without changing the wire decision (%s assignments)", async (endedAssignments) => {
    const source = { id: "synthetic-source", authorityName: "Synthetic authority", authorityType: "state", sourceType: "document", verificationStatus: "verified", documents: 8, versions: 12, publishedVersions: 9, liveAssignments: 3, licensing: {} };
    const request = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "PATCH" ? { source, endedAssignments } : { sources: [source] }), { status: 200 }));
    vi.stubGlobal("fetch", request);
    const page = await mount(<SourceRegistryClient canManage />, "de", clientMessages(deMessages) as AbstractIntlMessages);
    await act(async () => page.querySelector('tr[role="button"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const copy = deMessages.paA.curriculumOps;
    const button = [...page.querySelectorAll("button")].find(button => button.textContent?.trim() === `${copy.record} ${copy.statuses.verified}`);
    expect(button).toBeTruthy();
    await act(async () => button!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const receipt = (endedAssignments ? copy.recordedValue0AndEndedValue1LiveAssignment : copy.recordedValue0).replace("{value0}", copy.statuses.verified).replace("{value1}", String(endedAssignments));
    expect(page.textContent).toContain(receipt);
    expect(page.textContent).not.toContain("verified");
    const write = request.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(write![1].body as string).status).toBe("verified");
  });
  it("renders the CMS list with review navigation and without invented search/freshness controls", async () => {
    const rows = adaptContentPacks({ packs: [{ id: detail.id, title: detail.title, version: "1", status: "published" }] });
    const page = await mount(<ContentClient canManage={false} actorId="operator-1" source={{ source: CONTENT_SOURCE_IDS.packs, state: "ok", data: rows, readAt: at }} />);
    expect(page.textContent).toContain("Published (CMS only)");
    expect(page.querySelector('[role="tablist"]')).not.toBeNull();
    expect(page.textContent).toContain("In review");
    expect(page.querySelector('a[href="/platform/content?tab=In%20review"]')).not.toBeNull();
    expect(page.querySelector('input[type="search"]')).toBeNull();
    expect(page.textContent).not.toContain("1970");
    expect(page.textContent).toContain("Unknown");
  });
  it("an empty CMS read is distinct from an unavailable source with Retry", async () => {
    let page = await mount(<ContentClient canManage={false} actorId="operator-1" source={{ source: CONTENT_SOURCE_IDS.packs, state: "empty", data: [], readAt: at }} />);
    expect(page.textContent).toContain("No packs returned by the CMS.");
    await act(async () => root!.render(<NextIntlClientProvider locale="en" messages={messages}><ContentClient canManage={false} actorId="operator-1" source={{ source: CONTENT_SOURCE_IDS.packs, state: "unavailable", data: null, readAt: at }} /></NextIntlClientProvider>));
    page = host!;
    expect(page.textContent).toContain("this is not an empty library");
    expect([...page.querySelectorAll("button")].some((button) => button.textContent === "Retry")).toBe(true);
  });
  it("missing workflow is unavailable, not an empty workflow or an action form", async () => {
    const page = await mount(<ContentWorkflowClient packId={detail.id} operatorId="synthetic-operator" tenantId="synthetic-tenant" initialPack={{ state: "ok", data: detail, readAt: at }} initialWorkflow={{ state: "unavailable", data: null, readAt: at }} />);
    expect(page.textContent).toContain("Unavailable");
    expect(page.textContent).not.toContain("No tasks recorded");
    expect(page.querySelector("form")).toBeNull();
  });
  it("only server-allowed actions are offered and withdrawal is confirmed before any write", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    const page = await mount(<ContentWorkflowClient packId={detail.id} operatorId="synthetic-operator" tenantId="synthetic-tenant" initialPack={{ state: "ok", data: detail, readAt: at }} initialWorkflow={{ state: "ok", data: workflow(), readAt: at }} />);
    const select = page.querySelector("select")!;
    expect([...select.options].filter((option) => !option.disabled).map((option) => option.value)).toEqual(["withdraw"]);
    const reason = page.querySelector("textarea")!;
    expect(reason.minLength).toBe(10);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason, "Synthetic withdrawal reason");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => page.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(page.textContent).toContain("Withdraw this content version?");
    expect(page.textContent).toContain(detail.id);
    expect(page.textContent).toContain(digest);
    expect(request).not.toHaveBeenCalled();
  });
  it("unknown ZIP/framework values stay unavailable while international ZIPs are inapplicable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ districts: [
      { id: "synthetic-us", name: "Synthetic US", country: "US" },
      { id: "synthetic-international", name: "Synthetic international", country: "KE" },
    ] }), { status: 200, headers: { "content-type": "application/json" } })));
    const page = await mount(<CurriculumMappingsClient canManage={false} />);
    const us = [...page.querySelectorAll("tr")].find((row) => row.textContent?.includes("Synthetic US"))!;
    const international = [...page.querySelectorAll("tr")].find((row) => row.textContent?.includes("Synthetic international"))!;
    expect(us.textContent).toContain("Unavailable");
    expect(international.textContent).toContain(messages.paA.curriculumMappings.notApplicable);
    expect(page.querySelector('[role="tablist"]')).toBeNull();
    expect(page.querySelector('input[type="search"]')).toBeNull();
  });
  it("a malformed mappings read is not rendered as a successful empty catalogue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ rows: [] }), { status: 200 })));
    const page = await mount(<CurriculumMappingsClient canManage={false} />);
    expect(page.textContent).not.toContain("No curriculum mappings yet");
    expect(page.querySelectorAll("tbody tr")).toHaveLength(0);
  });
});
