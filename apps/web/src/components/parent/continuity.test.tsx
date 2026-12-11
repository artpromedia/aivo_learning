// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../messages/en.json";

const api = vi.hoisted(() => ({
  listContinuityLinks: vi.fn(),
  listContinuityTransitions: vi.fn(),
  getContinuityTransition: vi.fn(),
  searchContinuityDestinations: vi.fn(),
  createContinuityTransition: vi.fn(),
  previewContinuityTransition: vi.fn(),
  decideContinuityTransition: vi.fn(),
  commitContinuityTransition: vi.fn(),
  cancelContinuityTransition: vi.fn(),
  compensateContinuityTransition: vi.fn(),
}));

vi.mock("@/lib/api", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("next-intl", () => {
  const lookup = (path: string): unknown => path.split(".").reduce<unknown>(
    (value, part) => value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined,
    enMessages as Record<string, unknown>,
  );
  return {
    useTranslations: (namespace?: string) => (key: string, values?: Record<string, unknown>) => {
      const full = namespace ? `${namespace}.${key}` : key;
      const value = lookup(full);
      if (typeof value !== "string") throw new Error(`Missing locale key: ${full}`);
      return value.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`));
    },
  };
});

import {
  continuityErrorKey,
  ParentContinuityDetailView,
  ParentContinuityOverviewView,
  ParentContinuityDraftView,
  pollContinuityUntilTerminal,
} from "./Continuity";
import { LINKABLE_CONTINUITY_SCOPES } from "@/lib/contracts/continuity";

let root: Root | null = null;
let host: HTMLElement | null = null;
function render(element: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(element));
}
async function flush() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}
const success = <T,>(data: T) => ({ status: "success" as const, data });
const envelope = (overrides: Record<string, unknown> = {}) => ({
  transition: {
    id: "transition-1",
    kind: "payer_change",
    status: "previewed",
    learnerId: "learner-1",
    sourceTenantId: "family-1",
    destinationTenantId: null,
    destinationSchoolId: null,
    request: { toProviderOwnership: "aivo:household" },
    preview: {
      willLink: ["profile_basics"],
      willTransfer: [],
      staysPrivate: ["conversations"],
      requiresReview: ["records"],
      unavailable: ["affiliation"],
      evidence: { compatible: ["progress_summary"], incompatible: ["mastery_estimates"], stale: ["assessment_history"] },
      reassessmentRouted: true,
      irreversibleExternal: ["billing"],
    },
    previewVersion: 7,
    requiredDecisions: [{ party: "source_guardian" }],
    version: 3,
    requestedBy: "guardian-1",
    requestedByRole: "parent",
    cancelledBy: null,
    cancelReason: null,
    committedAt: null,
    compensatedAt: null,
    compensationReason: null,
    lastError: null,
    ...overrides,
  },
  receipts: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  api.listContinuityLinks.mockResolvedValue(success([]));
  api.listContinuityTransitions.mockResolvedValue(success({ transitions: [] }));
  api.getContinuityTransition.mockResolvedValue(success(envelope()));
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.useRealTimers();
});

describe("guardian continuity", () => {
  it("renders the four preview sections and keeps payer effects separate", async () => {
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    expect(host!.textContent).toContain("Shared");
    expect(host!.textContent).toContain("Kept private");
    expect(host!.textContent).toContain("Requires review");
    expect(host!.textContent).toContain("Unavailable");
    expect(host!.textContent).toContain("Learning records and sharing permission do not change.");
    const headings = [...host!.querySelectorAll("h2")].map((heading) => heading.textContent);
    expect(headings).not.toContain("Learning records");
    expect(headings).toContain("Payment responsibility");
  });

  it("requires an explicit reload after a stale preview without retrying the decision", async () => {
    api.decideContinuityTransition.mockResolvedValue({ status: "error", error: { code: "STALE_PREVIEW" } });
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    const approve = [...host!.querySelectorAll("button")].find((button) => button.textContent === "Approve this preview")!;
    await act(async () => { approve.click(); });
    expect(host!.textContent).toContain("This preview is out of date.");
    expect([...host!.querySelectorAll("button")].some((button) => button.textContent === "Reload latest")).toBe(true);
    expect(api.decideContinuityTransition).toHaveBeenCalledTimes(1);
    expect(api.getContinuityTransition).toHaveBeenCalledTimes(1);
  });

  it("renders a pending-preview state (no crash) when the drafted transition carries an empty preview object", async () => {
    api.getContinuityTransition.mockResolvedValue(success(envelope({ status: "drafted", preview: {}, previewVersion: 0 })));
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    expect(host!.textContent).toContain("The preview hasn’t been generated yet. Generate it to see what would change.");
    expect([...host!.querySelectorAll("button")].some((button) => button.textContent === "Refresh preview")).toBe(true);
    expect(host!.textContent).not.toContain("Compatible");
  });

  it("renders the same pending-preview state when the API returns preview: null", async () => {
    api.getContinuityTransition.mockResolvedValue(success(envelope({ status: "drafted", preview: null, previewVersion: 0 })));
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    expect(host!.textContent).toContain("The preview hasn’t been generated yet. Generate it to see what would change.");
    expect([...host!.querySelectorAll("button")].some((button) => button.textContent === "Refresh preview")).toBe(true);
  });

  it("polls a committing transition through to the unavailable affiliation receipt", async () => {
    const committing = envelope({ status: "committing", version: 4 });
    const committed = envelope({ status: "committed", version: 5 });
    const receiptEnvelope = { ...committed, receipts: [{ id: "receipt-1", transitionId: "transition-1", effectKind: "affiliation_updated", outcome: "failed", detail: { status: "unavailable" }, createdAt: "2026-01-01T00:00:00Z" }] };
    api.getContinuityTransition.mockResolvedValueOnce(success(envelope({ status: "authorized" })));
    api.commitContinuityTransition.mockResolvedValue(success(committing));
    api.getContinuityTransition.mockResolvedValueOnce(success(receiptEnvelope));
    vi.useFakeTimers();
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    const commit = [...host!.querySelectorAll("button")].find((button) => button.textContent === "Continue with approved request");
    expect(commit).toBeTruthy();
    await act(async () => { commit!.click(); await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(800); });
    await flush();
    expect(host!.textContent).toContain("The external school affiliation was not changed.");
    expect(host!.textContent).toContain("unavailable");
    expect(api.commitContinuityTransition).toHaveBeenCalledTimes(1);
  });

  it("keeps the same idempotency key across draft retries and never offers conversations", async () => {
    api.listContinuityLinks.mockResolvedValue(success([{ id: "link-1", learnerId: "learner-1", linkedTenantId: "tenant-1", status: "active", scope: ["profile_basics"], createdAt: "2026-01-01T00:00:00Z" }]));
    api.createContinuityTransition.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNAVAILABLE" } });
    render(<ParentContinuityDraftView learnerId="learner-1" kind="school_programme_exit" />);
    await flush();
    const create = () => [...host!.querySelectorAll("button")].find((button) => button.textContent === "Create draft")!;
    await act(async () => { create().click(); });
    await act(async () => { create().click(); });
    expect(api.createContinuityTransition).toHaveBeenCalledTimes(2);
    expect(api.createContinuityTransition.mock.calls[0][0].idempotencyKey).toBe(api.createContinuityTransition.mock.calls[1][0].idempotencyKey);
    expect(LINKABLE_CONTINUITY_SCOPES).not.toContain("conversations");
  });

  // B16 — the school-link / school-change draft searches the destination
  // directory instead of hard-blocking; every typed state renders honestly.
  const directory = {
    destinations: [
      { tenantId: "tenant-school", name: "Harbor Academy", kind: "school", current: false, schools: [{ id: "school-1", name: "Harbor Primary", city: "Harborview", state: "WA" }] },
      { tenantId: "tenant-district", name: "Harbor Unified", kind: "district", current: false, schools: [{ id: "school-m", name: "Harbor Middle", city: null, state: null }, { id: "school-h", name: "Harbor High", city: null, state: null }] },
    ],
    kind: "family_to_school_link",
    hasMore: false,
    nextCursor: null,
    source: { service: "family-svc", contract: "product-success/v1" },
    asOf: "2026-11-08T00:00:00.000Z",
  };
  const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); await Promise.resolve(); }); };
  const type = async (value: string) => {
    const input = host!.querySelector("input[type=search]") as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await settle();
  };

  it("school-link draft is no longer blocked and renders idle → empty without claiming the lookup is down", async () => {
    api.searchContinuityDestinations.mockResolvedValue(success({ ...directory, destinations: [] }));
    render(<ParentContinuityDraftView learnerId="learner-1" kind="family_to_school_link" searchDelayMs={0} />);
    await flush();
    expect(host!.textContent).toContain("Destination school or district");
    expect(host!.textContent).toContain("Type at least 2 characters to search the school directory.");
    expect(host!.textContent).not.toContain("cannot be started here");
    await type("H");
    expect(api.searchContinuityDestinations).not.toHaveBeenCalled();
    await type("Nowhere");
    expect(api.searchContinuityDestinations).toHaveBeenCalledWith({ learnerId: "learner-1", q: "Nowhere", kind: "family_to_school_link" });
    expect(host!.textContent).toContain("No linkable school or district matches that search.");
    expect(host!.textContent).not.toContain("School lookup is unavailable");
  });

  it("navigates directory results with the keyboard and restores focus when changing the selection", async () => {
    api.searchContinuityDestinations.mockResolvedValue(success(directory));
    render(<ParentContinuityDraftView learnerId="learner-1" kind="family_to_school_link" searchDelayMs={0} />);
    await flush(); await type("Harbor");
    const options = Array.from(host!.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    await act(async () => { options[0].focus(); options[0].dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })); });
    expect(document.activeElement).toBe(options[1]);
    expect(options[1].tabIndex).toBe(0);
    await act(async () => options[1].click());
    expect(document.activeElement?.textContent).toBe("Selected destination");
    await act(async () => Array.from(host!.querySelectorAll("button")).find(b => b.textContent === "Change destination")!.click());
    expect(document.activeElement).toBe(host!.querySelector('input[type="search"]'));
  });

  it("ignores an earlier directory response after the search is cleared", async () => {
    let settleSearch!: (value: ReturnType<typeof success>) => void;
    api.searchContinuityDestinations.mockReturnValue(new Promise(resolve => { settleSearch = resolve; }));
    render(<ParentContinuityDraftView learnerId="learner-1" kind="family_to_school_link" searchDelayMs={0} />);
    await flush(); await type("Harbor"); await type("");
    await act(async () => settleSearch(success(directory)));
    expect(host!.querySelector('[role="option"]')).toBeNull();
    expect(host!.textContent).toContain("Type at least 2 characters");
  });

  it("school-link draft renders the honest unavailable state only when the service refuses, and never drafts", async () => {
    api.searchContinuityDestinations.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
    render(<ParentContinuityDraftView learnerId="learner-1" kind="family_to_school_link" searchDelayMs={0} />);
    await flush();
    await type("Harbor");
    expect(host!.textContent).toContain("School lookup is unavailable right now");
    const create = [...host!.querySelectorAll("button")].find((button) => button.textContent === "Create draft")!;
    expect(create.disabled).toBe(true);
    expect(api.createContinuityTransition).not.toHaveBeenCalled();
  });

  it("school-link draft: select a destination, create with its ids, preview so the destination inbox sees it", async () => {
    api.searchContinuityDestinations.mockResolvedValue(success(directory));
    api.createContinuityTransition.mockResolvedValue(success({ transition: { id: "transition-9", version: 1 } }));
    api.previewContinuityTransition.mockResolvedValue(success({ transition: { id: "transition-9", version: 2 }, preview: {}, previewVersion: 1 }));
    render(<ParentContinuityDraftView learnerId="learner-1" kind="family_to_school_link" searchDelayMs={0} />);
    await flush();
    await type("Harbor");
    expect(host!.textContent).toContain("Harbor Academy");
    expect(host!.textContent).toContain("Harbor Unified");
    const option = [...host!.querySelectorAll<HTMLButtonElement>("button[role=option]")].find((button) => button.textContent?.includes("Harbor Academy"))!;
    await act(async () => { option.click(); });
    expect(host!.textContent).toContain("Selected destination");
    expect(host!.textContent).toContain("receive this request in their continuity inbox");
    const create = [...host!.querySelectorAll("button")].find((button) => button.textContent === "Create draft")!;
    expect(create.disabled).toBe(false);
    await act(async () => { create.click(); });
    await settle();
    expect(api.createContinuityTransition).toHaveBeenCalledTimes(1);
    const input = api.createContinuityTransition.mock.calls[0][0];
    expect(input.kind).toBe("family_to_school_link");
    expect(input.destinationTenantId).toBe("tenant-school");
    expect(input.destinationSchoolId).toBe("school-1");
    expect(input.request.scope).toEqual(["profile_basics", "progress_summary", "mastery_estimates", "accommodations_active"]);
    expect(api.previewContinuityTransition).toHaveBeenCalledWith("transition-9", 1);
  });

  it("maps each requested backend error code to its own message key", () => {
    expect(continuityErrorKey("TRANSITION_IN_FLIGHT")).toBe("errors.inFlight");
    expect(continuityErrorKey("VERIFICATION_REQUIRED")).toBe("errors.verificationRequired");
    expect(continuityErrorKey("SCOPE_NOT_ALLOWED")).toBe("errors.scopeNotAllowed");
    expect(continuityErrorKey("CROSS_TENANT_DENIED")).toBe("errors.crossTenantDenied");
    expect(continuityErrorKey("PARTY_NOT_REQUIRED")).toBe("errors.partyNotRequired");
    expect(continuityErrorKey("DECISION_ALREADY_RECORDED")).toBe("errors.decisionAlreadyRecorded");
  });

  it("poll helper returns the terminal transition and receipts", async () => {
    const terminal = envelope({ status: "committed" });
    const result = await pollContinuityUntilTerminal(
      "transition-1",
      envelope({ status: "committing" }) as never,
      async () => success(terminal) as never,
      async () => {},
    );
    expect(result.status).toBe("success");
    expect(api.getContinuityTransition).not.toHaveBeenCalled();
  });
});

describe("continuity workspace recovery", () => {
  it("keeps the permitted history visible while only the school-link lookup is down", async () => {
    api.listContinuityLinks.mockResolvedValue({ status: "error", error: { code: "SVC_503" } });
    render(<ParentContinuityOverviewView learnerId="learner-1" />);
    await flush();
    expect(host!.querySelector("main, h1")).toBeNull(); // The learner shell owns these.
    expect(host!.textContent).toContain("There are no continuity requests yet.");
    expect(host!.textContent).not.toContain("There is no active school link to end.");
    expect(host!.querySelector('[href$="kind=school_programme_exit"]')).toBeNull();
    expect(host!.querySelector('[href$="kind=payer_change"]')).not.toBeNull();
  });

  it("shows the active request instead of offering a second draft, and hides history from other learners", async () => {
    api.listContinuityTransitions.mockResolvedValueOnce(success({ transitions: [envelope()] }));
    render(<ParentContinuityOverviewView learnerId="learner-1" />);
    await flush();
    expect(host!.textContent).toContain("Open request");
    expect(host!.querySelector('[href*="/new?kind="]')).toBeNull();
    api.listContinuityTransitions.mockResolvedValue(success({ transitions: [envelope()] }));
    await act(async () => root!.render(<ParentContinuityOverviewView learnerId="different-learner" />));
    await flush();
    expect(host!.textContent).not.toContain("Open request");
    expect(host!.textContent).toContain("You do not have access");
    expect(host!.querySelector('[href*="transition-1"]')).toBeNull();
  });

  it("removes the old preview when reloading after approval or consent access has been revoked", async () => {
    api.getContinuityTransition.mockResolvedValueOnce(success(envelope()))
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_403" } });
    api.decideContinuityTransition.mockResolvedValue({ status: "error", error: { code: "STALE_VERSION" } });
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    const button = (label: string) => Array.from(host!.querySelectorAll("button")).find(b => b.textContent === label);
    await act(async () => button("Approve this preview")!.click());
    expect(button("Approve this preview")?.disabled).toBe(true);
    await act(async () => button("Reload latest")!.click());
    await flush();
    expect(host!.textContent).toContain("You do not have access");
    expect(host!.textContent).not.toContain("Payment responsibility");
    expect(button("Approve this preview")).toBeUndefined();
    expect(api.decideContinuityTransition).toHaveBeenCalledTimes(1);
  });

  it("rejects an out-of-scope detail response instead of rendering its controls", async () => {
    api.getContinuityTransition.mockResolvedValue(success(envelope({ learnerId: "elsewhere" })));
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    expect(host!.textContent).toContain("You do not have access");
    expect(host!.textContent).not.toContain("Approve this preview");
  });

  it("never offers approve or commit from an empty preview reported with a positive version", async () => {
    api.getContinuityTransition.mockResolvedValue(success(envelope({ preview: {}, status: "authorized" })));
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    expect(host!.textContent).not.toContain("Continue with approved request");
    expect(host!.textContent).not.toContain("Approve this preview");
    expect(api.commitContinuityTransition).not.toHaveBeenCalled();
  });

  it("reuses an uncertain request key but changes it when the selected source link changes", async () => {
    api.listContinuityLinks.mockResolvedValue(success(["one", "two"].map(id => ({
      id, learnerId: "learner-1", linkedTenantId: id, status: "active", scope: [], createdAt: "2026-01-01T00:00:00Z",
    }))));
    api.createContinuityTransition.mockResolvedValue({ status: "error", error: { code: "SVC_503" } });
    render(<ParentContinuityDraftView learnerId="learner-1" kind="school_programme_exit" />);
    await flush();
    const choose = async (value: string) => {
      const select = host!.querySelector("select")!;
      await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
    };
    const submit = async () => {
      const button = Array.from(host!.querySelectorAll("button")).find(b => b.textContent === "Create draft")!;
      await act(async () => button.click());
    };
    await choose("one"); await submit(); await submit(); await choose("two"); await submit();
    const [first, retry, edited] = api.createContinuityTransition.mock.calls.map(([row]) => row);
    expect(retry.idempotencyKey).toBe(first.idempotencyKey);
    expect(edited.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(edited.destinationTenantId).toBe("two");
  });
});

describe("continuity guardian decision scope", () => {
  it.each([
    [[], [], false],
    [[{ party: "destination_admin" }], [], false],
    [[{ party: "source_guardian", satisfiedBy: "second_guardian" }], [], false],
    [[{ party: "source_guardian" }], [{ party: "source_guardian", previewVersion: 7 }], false],
    [[{ party: "source_admin", alternatives: ["source_guardian"] }], [{ party: "source_guardian", previewVersion: 6 }], true],
  ] as const)("offers the guardian decision only when required on this preview", async (requiredDecisions, decisions, expected) => {
    api.getContinuityTransition.mockResolvedValue(success({ ...envelope({ requiredDecisions, status: "awaiting_decisions" }), decisions }));
    render(<ParentContinuityDetailView learnerId="learner-1" transitionId="transition-1" />);
    await flush();
    const buttons = Array.from(host!.querySelectorAll("button")).map(b => b.textContent);
    expect(buttons.includes("Approve this preview")).toBe(expected);
    expect(buttons.includes("Reject this request")).toBe(expected);
  });
});
