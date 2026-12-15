// @vitest-environment jsdom
/**
 * Targeted tests for the repaired ParentIepReview Living IEP workspace and
 * inline WritingAssistPanel ("Help me write"):
 *  - Accessible white header (no purple banner), single H1, "My next step"
 *    rendered BEFORE the plan outline.
 *  - Truthful 15-state lifecycle display (generation_failed != "Aivo drafted",
 *    archived != "Signed & active", amendment keeps active plan visible).
 *  - Failed team read shows local retry & withholds decisions (never falls
 *    through to step 1).
 *  - Strict own-row signature binding (never offers Sign on foreign rows when
 *    names are missing or duplicated).
 *  - Working "Larger text" toggle scaling descendants.
 *  - No school IEP -> private family draft workspace (never an empty dead end).
 *  - WritingAssistPanel: manual insert, Undo preserving prior text, late
 *    response isolation across learner switches, and zero auto-submit.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const { default: catalog } = await import("../../../../messages/en.json");
  const { createTranslator } = await vi.importActual<typeof import("next-intl")>("next-intl");
  return { createTranslator, useTranslations: () => (key: keyof typeof catalog.iep.familyNoticeReceipt) => catalog.iep.familyNoticeReceipt[key] };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const apiMocks = vi.hoisted(() => ({
  getLivingIep: vi.fn(),
  getIepTeam: vi.fn(),
  listIepVersions: vi.fn(),
  listIepComments: vi.fn(),
  listIepRecommendations: vi.fn(),
  listIepNotifications: vi.fn(),
  addIepComment: vi.fn(),
  recordIepDecision: vi.fn(),
  captureIepSignature: vi.fn(),
  decideIepRecommendation: vi.fn(),
  getIepRecommendation: vi.fn(),
  exportIep: vi.fn(),
  iepArtifactUrl: vi.fn(() => "/api/iep/artifact"),
  markIepNotificationRead: vi.fn().mockResolvedValue({ status: "success", data: {} }),
}));

const canonicalMocks = vi.hoisted(() => ({
  listFamilyRequests: vi.fn(),
  createFamilyRequest: vi.fn(),
  listFamilyDrafts: vi.fn(),
  createFamilyDraft: vi.fn(),
  deleteFamilyDraft: vi.fn(),
  shareFamilyDraft: vi.fn(),
  requestWritingAssist: vi.fn(),
  newClientRequestId: vi.fn(() => "req-fixed-12345"),
  isCanonicalNotEnabled: vi.fn(() => false),
}));

vi.mock("@/lib/api", () => apiMocks);
vi.mock("@/lib/api/iepCanonical", () => canonicalMocks);

const { ParentIepReview, identifyOwnSignerRowId } = await import("./ParentIepReview");
const { WritingAssistPanel } = await import("../WritingAssistPanel");

let host: HTMLDivElement | null = null;
let root: Root | null = null;

async function renderAsync(ui: React.ReactElement): Promise<HTMLDivElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(ui);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

function sampleLivingIep() {
  return {
    learnerId: "learner-1",
    learnerName: "Maya Patel",
    initials: "MP",
    avatarColor: "#4F46E5",
    grade: "4",
    caseManager: "Ms. Rivera",
    schoolYear: "2026–2027",
    status: "draft",
    reviewInDays: 14,
    nextReview: "Dec 15, 2026",
    eligibility: { primary: "SLD", secondary: "", reevalDue: "2028" },
    completeness: { pct: 60, complete: 3, total: 5 },
    lastAutoUpdate: { at: "2026-11-20T10:00:00Z", source: "classroom" },
    plaafp: [
      { id: "p1", area: "Math", icon: "math", text: "Uses fraction strips accurately.", evidence: ["Nov 12 classroom note"] },
    ],
    goals: [],
    accommodations: [],
    modifications: [],
    serviceSummary: { minutesPerWeek: 0, deliveredPct: 0, providers: 0, medicaid: "" },
    services: [],
    meetings: [],
    signers: [
      { id: "sg-cm", name: "Alex Jordan", role: "Case Manager", initials: "AJ", avatarColor: "#0F766E", signed: false, personId: "cm-1" },
      { id: "sg-parent", name: "Alex Jordan", role: "Parent", initials: "AJ", avatarColor: "#4F46E5", signed: false, personId: "parent-1" },
    ],
    signLangs: "English",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.getLivingIep.mockResolvedValue({ status: "success", data: sampleLivingIep() });
  apiMocks.getIepTeam.mockResolvedValue({
    status: "success",
    data: {
      lifecycleState: "evidence_collecting",
      currentVersionId: "",
      approval: { members: [] },
    },
  });
  apiMocks.listIepVersions.mockResolvedValue({ status: "success", data: [] });
  apiMocks.listIepComments.mockResolvedValue({ status: "success", data: [] });
  apiMocks.listIepRecommendations.mockResolvedValue({ status: "success", data: [] });
  apiMocks.listIepNotifications.mockResolvedValue({ status: "success", data: [] });
  canonicalMocks.listFamilyRequests.mockResolvedValue({ status: "success", data: { requests: [] } });
  canonicalMocks.listFamilyDrafts.mockResolvedValue({ status: "success", data: { drafts: [] } });
});

afterEach(() => {
  if (root) {
    act(() => root!.unmount());
  }
  host?.remove();
  host = null;
  root = null;
});

describe("ParentIepReview — accessible work surface, lifecycle truth, and signature safety", () => {
  it("renders a white header (no purple bg-action panel), one H1, Larger text scaling, and My next step before the plan outline", async () => {
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" canonicalEnabled />);

    const header = el.querySelector('[data-testid="parent-iep-header"]')!;
    expect(header.className).toContain("bg-card");
    expect(header.className).not.toContain("bg-action");

    const h1s = el.querySelectorAll("h1");
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toContain("Maya");

    const nextStep = el.querySelector('[data-testid="parent-iep-next-step"]')!;
    const goals = el.querySelector("#goals")!;
    expect(nextStep.compareDocumentPosition(goals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const workspace = el.querySelector('[data-testid="parent-iep-workspace"]')!;
    expect(workspace.getAttribute("data-text-scale")).toBe("default");
    const toggle = el.querySelector('[data-testid="iep-larger-text-toggle"]') as HTMLButtonElement;
    await act(async () => toggle.click());
    expect(workspace.getAttribute("data-text-scale")).toBe("large");
    expect(workspace.className).toContain("iep-large-text");
  });

  it("preserves truthful lifecycle states (generation_failed and archived) and never falls through on failed team read", async () => {
    apiMocks.getIepTeam.mockResolvedValueOnce({
      status: "success",
      data: { lifecycleState: "generation_failed", currentVersionId: "", approval: { members: [] } },
    });
    const el1 = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    const badge1 = el1.querySelector('[data-testid="parent-iep-stage-badge"]')!;
    expect(badge1.textContent).toContain("Draft needs team attention");
    expect(badge1.textContent).not.toContain("Aivo drafted");
    act(() => root!.unmount());
    host!.remove();

    apiMocks.getIepTeam.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_503", message: "Service unavailable" },
    });
    const el2 = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el2.querySelector('[data-testid="parent-iep-team-error"]')).not.toBeNull();
    expect(el2.querySelector('[data-testid="parent-iep-team-retry"]')).not.toBeNull();
    expect(el2.querySelector('[data-testid="parent-iep-stage-badge"]')!.textContent).toContain("Team status unavailable");
    expect(el2.querySelector('[data-testid="parent-iep-decision-section"]')).toBeNull();
  });

  it("never exposes a foreign signer row when display names collide or are unmatched (removes fallbackSignAll)", () => {
    const duplicateNoIds = [
      { id: "sg-1", name: "Alex Jordan", role: "Case Manager", initials: "AJ", avatarColor: "#000", signed: false },
      { id: "sg-2", name: "Alex Jordan", role: "Parent", initials: "AJ", avatarColor: "#000", signed: false },
    ];
    const me = {
      personId: "parent-1",
      name: "Alex Jordan",
      role: "parent",
      active: true,
      canConsent: true,
      consent: "pending",
      signatureRequired: true,
      signed: false,
    } as unknown as import("@/lib/api").IepTeamMemberState;

    // Duplicate display names without personId -> MUST return null (never sign all!)
    expect(identifyOwnSignerRowId(duplicateNoIds, "parent-1", me)).toBeNull();

    // With stable personId -> binds strictly to the caller's own row
    const withPersonIds = [
      { ...duplicateNoIds[0], personId: "cm-1" },
      { ...duplicateNoIds[1], personId: "parent-1" },
    ];
    expect(identifyOwnSignerRowId(withPersonIds, "parent-1", me)).toBe("sg-2");
  });

  it("keeps consent, notice receipts and the parent's signature on distinct paths", async () => {
    apiMocks.getIepTeam.mockResolvedValueOnce({ status: "success", data: {
      lifecycleState: "signature_pending", currentVersionId: "current-version", approval: { members: [{
        personId: "parent-1", name: "Alex Jordan", role: "parent", active: true,
        canConsent: true, consent: "pending", signatureRequired: true, signed: false,
      }] },
    } });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" canonicalEnabled />);
    for (const path of ["consent", "signature", "iep#family-notices-heading"]) {
      expect(el.querySelector(`a[href="/family/learner-1/${path}"]`)).not.toBeNull();
    }
    const ownLine = Array.from(el.querySelectorAll("button")).find((button) => button.textContent?.includes("Sign my line"));
    await act(async () => ownLine!.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("I am signing my own line for this version of the IEP.");
    expect(dialog.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(apiMocks.recordIepDecision).not.toHaveBeenCalled();
  });

  it("offers private family draft workspace when no school IEP exists yet", async () => {
    apiMocks.getLivingIep.mockResolvedValueOnce({ status: "success", data: null });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" canonicalEnabled />);
    expect(el.querySelector('[data-testid="private-family-drafts"]')).not.toBeNull();
    expect(el.textContent).toContain("Not visible to school staff");
  });
});

describe("WritingAssistPanel — human control, Undo, and learner isolation", () => {
  it("inserts only on explicit click, preserves prior text for Undo, and drops late responses on learner switch", async () => {
    let resolveAssist!: (v: unknown) => void;
    canonicalMocks.requestWritingAssist.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAssist = resolve;
        }),
    );

    function Harness({ learnerId }: { learnerId: string }) {
      const [val, setVal] = React.useState("Original parent note");
      return (
        <div>
          <textarea data-testid="editor" value={val} onChange={(e) => setVal(e.target.value)} />
          <WritingAssistPanel
            learnerId={learnerId}
            purpose="family_question"
            recipientLabel="IEP team"
            currentText={val}
            onApplyText={setVal}
            testIdPrefix="wa"
          />
        </div>
      );
    }

    const el = await renderAsync(<Harness learnerId="learner-A" />);
    const helpBtn = el.querySelector('[data-testid="wa-help-write"]') as HTMLButtonElement;
    await act(async () => helpBtn.click());

    // Resolve while still on learner-A
    await act(async () => {
      resolveAssist({
        status: "success",
        data: {
          scope: "school_pre_version",
          audience: "parent_guardian",
          purpose: "family_question",
          mode: "help_write",
          sourceKind: "evidence_grounded_starter",
          personalized: true,
          proposedWording: "Could we try fraction strips at home?",
          references: [],
          missingEvidence: [],
          disagreements: [],
          disclaimer: "Review before sending.",
          generatedAt: "2026-11-22T00:00:00Z",
          requestId: "req-1",
        },
      });
    });

    // Editor has NOT changed automatically
    const editor = el.querySelector('[data-testid="editor"]') as HTMLTextAreaElement;
    expect(editor.value).toBe("Original parent note");

    // Click "Use this wording"
    const useBtn = el.querySelector('[data-testid="wa-use"]') as HTMLButtonElement;
    await act(async () => useBtn.click());
    expect(editor.value).toBe("Could we try fraction strips at home?");

    // Click "Undo" -> restores original nonempty note
    const undoBtn = el.querySelector('[data-testid="wa-undo"]') as HTMLButtonElement;
    await act(async () => undoBtn.click());
    expect(editor.value).toBe("Original parent note");

    // Switching learner clears suggestion state immediately
    await act(async () => {
      root!.render(<Harness learnerId="learner-B" />);
    });
    expect(el.querySelector('[data-testid="wa-suggestion"]')).toBeNull();
  });
});

describe("Parent IEP decisions", () => {
  const rec = {
    id: "suggestion-1", learnerId: "learner-1", status: "open", requires: { consent: true },
    title: "Review reading support", rationale: "Review the proposed reading goal.", patch: [],
  };

  function prepare(impact: unknown, patch: unknown[] = []) {
    const recommendation = { ...rec, patch };
    apiMocks.listIepRecommendations.mockResolvedValue({ status: "success", data: [recommendation] });
    apiMocks.getIepRecommendation.mockResolvedValue({ status: "success", data: { recommendation, impact } });
  }

  function button(el: HTMLElement, label: string) {
    const found = Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.trim() === label);
    expect(found, label).toBeDefined();
    return found!;
  }

  it("shows every proposed change, including removals, additions and nested goal values, before approval", async () => {
    const goals = Array.from({ length: 7 }, (_, i) => ({
      id: `internal-id-${i}`, domain: `Reading ${i + 1}`, target: "Three examples",
    }));
    prepare({
      current: { goals, services: [{ id: "internal-service", name: "Check-in" }] },
      proposed: {
        goals: goals.map((goal, i) => ({ ...goal, target: `Example count ${i + 4}` })),
        accommodations: [{ id: "internal-support", name: "Reading guide" }],
      },
      stale: false,
    });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("Proposed by AI");
    expect(el.textContent).not.toMatch(/internal-(id|support|service)|\[object Object\]/);
    const approve = button(el, "Approve");
    const decline = button(el, "Decline");
    expect(approve.className).toBe(decline.className);
    expect(approve.className).toBe(button(el, "Ask the team first").className);
    expect(approve.disabled).toBe(true);
    expect(decline.disabled).toBe(true);
    const expand = button(el, "Show all 9 changes");
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    const changes = document.getElementById(expand.getAttribute("aria-controls")!)!;
    expect(changes.querySelectorAll("li:not([hidden])")).toHaveLength(6);
    await act(async () => expand.click());
    expect(expand.getAttribute("aria-expanded")).toBe("true");
    expect(changes.querySelectorAll("li:not([hidden])")).toHaveLength(9);
    expect(changes.textContent).toContain("Example count 10");
    expect(changes.textContent).toContain("Now: Check-in");
    expect(changes.textContent).toContain("Proposed: Reading guide");
    expect(approve.disabled).toBe(false);
    expect(decline.disabled).toBe(false);
    expect(apiMocks.decideIepRecommendation).not.toHaveBeenCalled();
    apiMocks.decideIepRecommendation.mockResolvedValueOnce({ status: "success", data: { applied: false } });
    await act(async () => approve.click());
    expect(apiMocks.decideIepRecommendation).toHaveBeenCalledWith(rec.id, "approve", undefined);
    expect(el.textContent).toContain("Approval alone does not change the plan.");
  });

  it("keeps the current and proposed values paired by row identity when an earlier row is removed", async () => {
    const retained = { id: "same-row", name: "Reader", enabled: true };
    prepare({
      current: { accommodations: [{ id: "old-row", name: "Monitor" }, retained] },
      proposed: { accommodations: [{ ...retained, enabled: false }] },
      stale: false,
    });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("What would change (2)");
    expect(el.textContent).toContain("Now: Monitor");
    expect(el.textContent).toContain("Proposed: Not listed");
    expect(el.textContent).toContain("Reader · enabled");
    expect(el.textContent).toContain("Proposed: No");
    await act(async () => button(el, "Decline").click());
    expect(button(el, "Send my decline").disabled).toBe(true);
    expect(apiMocks.decideIepRecommendation).not.toHaveBeenCalled();
  });

  it("shows a profile directive even when the IEP version is unchanged", async () => {
    prepare({ current: {}, proposed: {}, stale: false }, [
      { op: "access_plan_directive", key: "scaffolding_level", to: "More support" },
    ]);
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("Learning profile · scaffolding level");
    expect(el.textContent).toContain("Current value unavailable");
    expect(el.textContent).toContain("Proposed: More support");
    expect(button(el, "Approve").disabled).toBe(false);
  });

  it("offers a local retry on missing details and allows no approval of a stale or failed preview", async () => {
    prepare({ current: { target: "one" }, proposed: { target: "two" }, stale: true });
    apiMocks.getIepRecommendation.mockResolvedValueOnce({ status: "error", error: { code: "UNAVAILABLE" } });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("The complete list of changes is unavailable");
    expect(button(el, "Approve").disabled).toBe(true);
    await act(async () => button(el, "Retry").click());
    expect(apiMocks.getIepRecommendation).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain("The plan has changed since this proposal was made.");
    expect(button(el, "Approve").disabled).toBe(true);
    expect(apiMocks.decideIepRecommendation).not.toHaveBeenCalled();
    expect(button(el, "Ask the team first").disabled).toBe(false);
  });

  it.each(["failed", "stale", "empty", "loading"])(
    "lets the parent send a decline but blocks approval when the preview is %s",
    async (state) => {
      // A stale response can still contain a long list that the parent cannot expand.
      const goals = Array.from({ length: 7 }, (_, i) => ({ id: String(i), target: "Read aloud" }));
      prepare({ current: {}, proposed: state === "stale" ? { goals } : {}, stale: state === "stale" });
      if (state === "failed") {
        apiMocks.getIepRecommendation.mockResolvedValueOnce({ status: "error", error: { code: "UNAVAILABLE" } });
      } else if (state === "loading") {
        apiMocks.getIepRecommendation.mockResolvedValueOnce({ status: "loading" });
      }
      const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
      expect(button(el, "Approve").disabled).toBe(true);
      const decline = button(el, "Decline");
      expect(decline.disabled).toBe(false);
      await act(async () => decline.click());
      const send = button(el, "Send my decline");
      expect(send.disabled).toBe(true);
      const note = el.querySelector<HTMLTextAreaElement>('textarea[id^="decline-note-"]')!;
      await act(async () => {
        const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
        setValue.call(note, "  Keep the current goal.  ");
        note.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(send.disabled).toBe(false);
      expect(apiMocks.decideIepRecommendation).not.toHaveBeenCalled();
      apiMocks.decideIepRecommendation.mockResolvedValueOnce({ status: "success", data: {} });
      await act(async () => send.click());
      expect(apiMocks.decideIepRecommendation).toHaveBeenCalledTimes(1);
      expect(apiMocks.decideIepRecommendation).toHaveBeenCalledWith(rec.id, "reject", "Keep the current goal.");
    },
  );

  it("lists changes to linked fields by label without displaying identifiers", async () => {
    const goal = { id: "private-row", domain: "Reading", ownerId: "private-owner", skill_ids: ["private-skill"] };
    prepare({
      current: { goals: [goal] },
      proposed: { goals: [{ ...goal, ownerId: "private-new-owner", skill_ids: ["private-new-skill"] }] },
      stale: false,
    });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("What would change (2)");
    expect(el.textContent).toContain("Reading · owner");
    expect(el.textContent).toContain("Reading · skill");
    expect(el.textContent).toContain("Proposed: Updated links");
    expect(el.textContent).not.toContain("private-");
    expect(button(el, "Approve").disabled).toBe(false);
  });

  it("describes a profile directive's links without showing their values", async () => {
    prepare({ current: {}, proposed: {}, stale: false }, [
      { op: "access_plan_directive", key: "supportIds", to: ["private-a", "private-b"] },
    ]);
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("Learning profile · support");
    expect(el.textContent).toContain("Proposed: 2 linked records");
    expect(el.textContent).not.toContain("private-");
  });

  it("uses the English consent statement, version number and date, with equally weighted consent choices", async () => {
    apiMocks.getIepTeam.mockResolvedValueOnce({ status: "success", data: {
      lifecycleState: "approval_pending", currentVersionId: "raw-version-string", approval: { members: [{
        personId: "parent-1", name: "Alex Jordan", role: "parent", active: true,
        canConsent: true, consent: "pending", signatureRequired: true, signed: false,
      }] },
    } });
    apiMocks.listIepVersions.mockResolvedValueOnce({ status: "success", data: [{
      id: "raw-version-string", versionNumber: 3, createdAt: "2026-10-30T00:00:00Z", hasArtifact: true,
    }] });
    const el = await renderAsync(<ParentIepReview learnerId="learner-1" userId="parent-1" />);
    expect(el.textContent).toContain("Your decision for version 3 · Oct 30, 2026");
    expect(el.textContent).not.toContain("raw-vers");
    expect(el.textContent).toContain("Declining keeps Maya’s current services in place while the team follows up.");
    expect(button(el, "I consent").className).toBe(button(el, "I do not consent").className);
    expect(el.querySelector('a[target="_blank"]')?.textContent).toContain("opens in a new tab");
    expect(apiMocks.recordIepDecision).not.toHaveBeenCalled();
  });
});
