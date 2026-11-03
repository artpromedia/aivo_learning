// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { UnavailablePanel } from "../UnavailablePanel";
import { CollaborationLimitsClient } from "@/app/platform/collaboration-limits/CollaborationLimitsClient";
import { ConfigClient } from "@/app/platform/config/ConfigClient";
import { ExportsClient } from "@/app/platform/exports/ExportsClient";
import { AuditClient } from "@/app/platform/audit/AuditClient";
import { AiGovernanceClient } from "@/app/platform/ai-governance/AiGovernanceClient";
import { SectionStateProvider } from "@/components/ui/SectionState";
import { StatStrip } from "@/components/ui/StatStrip";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { getContractCollaborationLimits, setContractCollaborationLimits } from "@/lib/platform-api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/platform-api", () => ({
  getContractCollaborationLimits: vi.fn(),
  setContractCollaborationLimits: vi.fn(),
}));
let root: Root | null = null;
let host: HTMLDivElement | null = null;
const operator = { name: "Synthetic Operator", email: "synthetic@example.test", initials: "SO" };
const contract = {
  contractId: "synthetic-contract", organizationName: "Synthetic Organization",
  collaborationLimitsProvisioned: true, contractVersion: "v1",
  limits: { parentsPerLearner: 2, caregiversPerLearner: 2, parentInvitedTherapistsPerLearner: 1, parentInvitedTeachersPerLearner: 1 },
  allow: { allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true },
};
afterEach(() => {
  act(() => root?.unmount());
  host?.remove(); host = null; root = null;
  vi.unstubAllGlobals(); vi.clearAllMocks();
});
async function mount(node: ReactNode) {
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale="en" messages={messages}><SectionStateProvider>{node}</SectionStateProvider></NextIntlClientProvider>));
  return host;
}
async function click(text: string, within: ParentNode = document) {
  const button = Array.from(within.querySelectorAll("button")).find((b) => b.textContent?.trim() === text);
  expect(button, text).toBeDefined();
  await act(async () => button!.click());
}
async function input(element: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function textArea(element: HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function response(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe("Batch 2 unavailable panels", () => {
  it.each(["aiGovernance", "audit", "compliance", "config", "collaborationLimits", "exports", "emails"] as const)("explains the %s backend gap and retries without inventing a source", async (screen) => {
    const copy = messages.paA[screen];
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    const el = await mount(<UnavailablePanel title={copy.gapTitle} reason={copy.gapBody} />);
    expect(el.textContent).toContain("Unavailable");
    expect(el.textContent).toContain(copy.gapBody);
    await click("Retry");
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("collaboration limits confirmation", () => {
  async function load(provisioned = true, canManage = true) {
    vi.mocked(getContractCollaborationLimits).mockResolvedValue({ status: "success", data: { ...contract, collaborationLimitsProvisioned: provisioned } });
    const el = await mount(<CollaborationLimitsClient canManage={canManage} operator={operator} />);
    await input(el.querySelector('input[aria-label="Enterprise contract ID"]')!, contract.contractId);
    await click("Load");
    return el;
  }
  it("does not mutate before confirmation; cancellation preserves the draft", async () => {
    const el = await load();
    await input(el.querySelector('input[aria-label="Parents / guardians per learner"]')!, "4");
    await textArea(el.querySelector("#collaboration-reason")!, "Synthetic limits update");
    await click("Save limits");
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("2 → 4");
    expect(dialog.textContent).toContain(contract.contractId);
    await click("Cancel", dialog);
    expect((el.querySelector('input[aria-label="Parents / guardians per learner"]') as HTMLInputElement).value).toBe("4");
    await click("Save limits");
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "success", data: { ...contract, limits: { ...contract.limits, parentsPerLearner: 4 } } });
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(setContractCollaborationLimits).toHaveBeenCalledWith(
      contract.contractId,
      {
        limits: { ...contract.limits, parentsPerLearner: 4 },
        allow: contract.allow,
        contractVersion: "v1",
        reason: "Synthetic limits update",
        reference: undefined,
      },
      undefined,
      expect.any(String),
    );
    expect(el.textContent).toContain("Collaboration limits provisioned.");
  });
  it("leaves a failed confirmation open without success and allows retry", async () => {
    const el = await load();
    await textArea(el.querySelector("#collaboration-reason")!, "Synthetic limits update");
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "error", error: "HTTP_503" });
    await click("Save limits");
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Could not save.");
    expect(document.body.textContent).not.toContain("Collaboration limits provisioned.");
  });
  it("renders unprovisioned limits as unset and refuses an incomplete save", async () => {
    const el = await load(false);
    for (const field of el.querySelectorAll<HTMLInputElement>('input[type="number"]')) expect(field.value).toBe("");
    await click("Save limits");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(el.textContent).toContain("Set a number or Unlimited");
    expect(el.textContent).not.toContain(messages.sectionState.bannerTitle);
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
  });
  it("does not allow editing or saving with read-only access", async () => {
    const el = await load(true, false);
    for (const field of el.querySelectorAll<HTMLInputElement>('input[type="number"]')) expect(field.disabled).toBe(true);
    await click("Save limits");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
  });
  it("shows a failed source instead of editable empty limits", async () => {
    vi.mocked(getContractCollaborationLimits).mockResolvedValue({ status: "error", error: "HTTP_403" });
    const el = await mount(<CollaborationLimitsClient canManage operator={operator} />);
    await input(el.querySelector('input[aria-label="Enterprise contract ID"]')!, contract.contractId);
    await click("Load");
    expect(el.textContent).toContain("No limits are available.");
    expect(el.querySelector('input[type="number"]')).toBeNull();
  });
});

describe("config and exports reads", () => {
  it.each(["config", "exports"] as const)("does not turn malformed %s into empty success; retry re-reads", async (screen) => {
    const fetcher = vi.fn().mockResolvedValue(response({}));
    vi.stubGlobal("fetch", fetcher);
    const el = await mount(screen === "config" ? <ConfigClient canManage operator={operator} /> : <ExportsClient canManage role="super" operator={operator} />);
    const copy = screen === "config" ? messages.platformB.configWork : messages.platformB.exportsWork;
    expect(el.textContent).toContain(copy.loadFailedBody);
    expect(el.textContent).not.toContain(copy.emptyTitle);
    fetcher.mockResolvedValue(response(screen === "config" ? { domains: [] } : { jobs: [] }));
    await click("Retry", el);
    expect(el.textContent).toContain(copy.emptyTitle);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("requires confirmation before applying a validated config", async () => {
    const domain = { key: "synthetic", label: "Synthetic domain", version: 1, values: { timeout: "30" }, history: [] };
    const fetcher = vi.fn().mockImplementation(async (_path, init) => response(init?.method === "POST" ? { ok: true, version: 2 } : { domains: [domain] }));
    vi.stubGlobal("fetch", fetcher);
    const el = await mount(<ConfigClient canManage operator={operator} />);
    const copy = messages.platformB.configWork;
    await click(copy.draftChange);
    await input(el.querySelector("input")!, "20");
    await click(copy.validate);
    const fields = el.querySelectorAll("input");
    await input(fields[1], "Synthetic justification");
    await input(fields[2], "SYNTH-1");
    await click(copy.applyVersion.replace("{version}", "2"));
    expect(fetcher.mock.calls.some(([path]) => String(path).endsWith("/apply"))).toBe(false);
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("30 → 20");
    await click(copy.confirmLabel, document.querySelector('[role="dialog"]')!);
    expect(fetcher.mock.calls.filter(([path]) => String(path).endsWith("/apply"))).toHaveLength(1);
  });
});

describe("audit outcome honesty", () => {
  it("does not infer success for a row without an outcome", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ rows: [{ id: "synthetic", action: "synthetic.read", actorEmail: "synthetic@example.test" }], nextCursor: null, prevCursor: null, total: 1, offset: 1 })));
    const el = await mount(<AuditClient canManage={false} />);
    expect(el.textContent).toContain("Unknown");
    expect(el.textContent).not.toContain("success");
  });
});

describe("AI source isolation", () => {
  it("does not advertise unsupported cursor queries and blanks only failed-source KPIs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url) => String(url).includes("moderation")
      ? response({}, 503)
      : response({ tenants: [{ tenantId: "synthetic", tenantName: "Synthetic tenant", requestCount24h: 1, estimatedCostUsd24h: 3, budget: { budgetAvailable: false } }] })));
    const provenance = { state: "ok" as const, source: SOURCE_IDS.aiCosts, readAt: "2026-01-01T00:00:00Z" };
    const el = await mount(<>
      <StatStrip sourceId={SOURCE_IDS.aiCosts} provenance={provenance} items={[{ label: "Synthetic cost", value: "$3.00" }]} />
      <StatStrip sourceId={SOURCE_IDS.moderation} provenance={{ ...provenance, source: SOURCE_IDS.moderation }} items={[{ label: "Synthetic incidents", value: "7" }]} />
      <AiGovernanceClient />
    </>);
    expect(el.textContent).toContain("$3.00");
    const incidentTile = Array.from(el.querySelectorAll("span")).find((span) => span.textContent === "Synthetic incidents")!.closest(".rounded-md")!;
    expect(incidentTile.textContent).toContain("Unavailable");
    expect(incidentTile.textContent).not.toContain("7");
    expect(el.querySelector('input[type="search"]')).toBeNull();
    expect(el.querySelector('[role="tablist"]')).toBeNull();
    expect(el.textContent).toContain("Synthetic tenant");
    expect(el.textContent).toContain("Unavailable");
  });
});
