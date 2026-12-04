// @vitest-environment jsdom
/**
 * Station 1A composition — the acceptance criteria of
 * design_handoff_family_journey/handoff/04-ACCEPTANCE.md "Station 1":
 *
 *   • the stepper, the bar and the groups all read ONE server checklist;
 *   • required vs optional is unmistakable, with the group definitions;
 *   • the other guardian appears as a guardian, never grouped as a caregiver;
 *   • the baseline gate is an explained card naming each blocker — there is no
 *     disabled Continue anywhere on the screen;
 *   • loading / empty / unavailable / ready are visually and semantically
 *     distinct, and a service failure never renders as an empty list.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingReadinessEntry,
} from "@/lib/api/onboarding-projection";
import { ONBOARDING_STAGE_IDS } from "@/lib/api/onboarding-projection";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        if (typeof found !== "string") throw new Error(`MISSING CATALOG KEY: ${ns}.${key}`);
        let s = found.replace(
          /\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g,
          (_m, name: string, one: string, other: string) => {
            const n = Number(vals?.[name] ?? 0);
            return (n === 1 ? one : other).replaceAll("#", String(n));
          },
        );
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useFormatter: () => ({ dateTime: (d: Date) => d.toDateString() }),
  };
});

const {
  SetupHomeStation,
  SetupHomeSkeleton,
  SetupHomeEmpty,
  SetupHomeUnavailable,
  SetupHomeChildSelector,
  SetupHomeSiblingSwitcher,
  SetupHomeNotOnRoster,
} = await import("./SetupHomeStation");

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement): HTMLDivElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

function entry(over: Partial<OnboardingReadinessEntry> = {}): OnboardingReadinessEntry {
  return {
    requirementId: "req-devon",
    evidenceType: "parent_report",
    scope: "member",
    relationshipId: "rel-1",
    member: { id: "u-devon", displayName: "Devon Carter", role: "co_parent", discipline: null },
    relationshipStatus: "active",
    assessmentStatus: "invited",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: true,
    source: "parent",
    blockingReason: null,
    ...over,
  };
}

function projection(over: Partial<AdaptiveOnboardingProjectionV1> = {}): AdaptiveOnboardingProjectionV1 {
  const required = over.requiredInputs ?? [entry()];
  const optional = over.optionalInputs ?? [];
  return {
    projectionVersion: "adaptive-onboarding-1.0",
    learnerId: "l-jordan",
    exactEnrolledGrade: "6",
    normalizedAssessmentBand: "6-8",
    currentStage: "parent_assessment",
    nextAction: "complete_parent_assessment",
    stages: ONBOARDING_STAGE_IDS.map((id) => ({
      id,
      status: id === "add_learner" ? "complete" : id === "parent_assessment" ? "active" : "pending",
      blockers: [],
    })),
    primaryParentAssessment: { status: "in_progress", completedAt: null, assessmentId: "pa-1" },
    contributors: [],
    importedOfficialRecord: { status: "none", reviewedEvidenceCount: 0 },
    requiredInputs: required,
    optionalInputs: optional,
    blockers: [],
    canStartBaseline: false,
    canFinalizeBaseline: false,
    activeBaselineSession: null,
    baselineSourceMode: null,
    baselinePersonalizationProvenance: null,
    currentProfileRevisionId: null,
    currentProfileVersion: null,
    guardianReviewStatus: "pending",
    professionalReviewStatus: "not_required",
    brainTeachGateStatus: "no_brain",
    readiness: {
      learnerId: "l-jordan",
      requirementSetId: "rs-1",
      requirementSetVersion: 3,
      policyHash: "h",
      canStart: over.canStartBaseline ?? false,
      canFinalize: false,
      status: "waiting_for_required_inputs",
      required,
      optional,
      blockers: [{ code: "required_invite_pending", requirementId: "req-devon", role: "co_parent" }],
      nextActions: [],
      evaluatedAt: "2026-06-03T14:00:00.000Z",
      readinessVersion: "baseline-readiness-2.0",
    },
    evaluatedAt: "2026-06-03T14:00:00.000Z",
    ...over,
  };
}

describe("SetupHomeStation", () => {
  it("renders the stepper, one progress bar and the groups from the same checklist", () => {
    const el = render(
      <SetupHomeStation projection={projection()} learnerName="Jordan" onNavigate={() => {}} />,
    );
    expect(el.querySelectorAll("nav[aria-label='Setup stages']")).toHaveLength(1);
    // Exactly ONE progressbar on the screen: a second one is the "three
    // contradictory meters" bug the station exists to remove.
    const bars = el.querySelectorAll("[role='progressbar']");
    expect(bars).toHaveLength(1);
    const bar = bars[0];
    const groups = [...el.querySelectorAll("[data-checklist-group]")];
    expect(groups.length).toBeGreaterThan(0);
    // The Complete group starts collapsed (artboard), so expand it before
    // counting: the bar's maximum must equal the rows the groups actually own,
    // never a separately maintained number.
    const expand = el.querySelector("[data-checklist-group='complete'] button[aria-expanded='false']");
    if (expand) act(() => (expand as HTMLButtonElement).click());
    const rows = [...el.querySelectorAll("[data-checklist-item]")];
    expect(Number(bar.getAttribute("aria-valuemax"))).toBe(rows.length);
    const completeRows = el.querySelectorAll("[data-checklist-group='complete'] [data-checklist-item]");
    expect(Number(bar.getAttribute("aria-valuenow"))).toBe(completeRows.length);
  });

  it("shows the other guardian as a guardian in the required group", () => {
    const el = render(
      <SetupHomeStation projection={projection()} learnerName="Jordan" onNavigate={() => {}} />,
    );
    const requiredGroup = el.querySelector("[data-checklist-group='required']")!;
    expect(requiredGroup.textContent).toContain("Devon Carter's parent assessment");
    expect(requiredGroup.querySelector("[data-journey-role='parent']")).not.toBeNull();
    expect(requiredGroup.querySelector("[data-journey-role='caregiver']")).toBeNull();
  });

  it("renders the baseline gate as an explained card with no disabled control anywhere", () => {
    const el = render(
      <SetupHomeStation projection={projection()} learnerName="Jordan" onNavigate={() => {}} />,
    );
    expect(el.querySelector("[data-gate='locked']")).not.toBeNull();
    expect(el.textContent).toContain("The baseline unlocks the moment the required list is clear");
    const disabled = [...el.querySelectorAll("button")].filter((b) => (b as HTMLButtonElement).disabled);
    expect(disabled).toHaveLength(0);
  });

  it("opens the gate only because the server did", () => {
    const el = render(
      <SetupHomeStation
        projection={projection({ canStartBaseline: true })}
        learnerName="Jordan"
        onNavigate={() => {}}
      />,
    );
    expect(el.querySelector("[data-gate='open']")).not.toBeNull();
    expect(el.textContent).toContain("Jordan can start the baseline");
  });

  it("keeps optional profile work collapsed below the available baseline action", () => {
    const el = render(<SetupHomeStation projection={projection({
      canStartBaseline: true, optionalInputs: [entry({ requirementId: "optional" })],
    })} learnerName="Jordan" onNavigate={() => {}} />);
    const gate = el.querySelector("[data-gate='open']")!;
    const later = el.querySelector("details")!;
    expect(later.open).toBe(false);
    expect(later.querySelector("summary")?.textContent).toMatch(/after the first lesson/);
    expect(gate.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows an empty care team openly with an Invite action, outside the collapsed later group", () => {
    const seen: string[] = [];
    const own = entry({
      requirementId: "own",
      scope: "primary_parent",
      member: null,
      assessmentStatus: "completed",
      syncStatus: "canonical_complete",
      completionStatus: "completed",
    });
    const el = render(
      <SetupHomeStation
        projection={projection({
          requiredInputs: [own],
          canStartBaseline: true,
          currentStage: "baseline",
          nextAction: "start_baseline",
          stages: ONBOARDING_STAGE_IDS.map((id) => ({
            id,
            status:
              id === "add_learner" || id === "parent_assessment"
                ? "complete"
                : id === "contributors" || id === "official_record"
                  ? "optional"
                  : id === "baseline"
                    ? "active"
                    : "pending",
            blockers: [],
          })),
        })}
        learnerName="Jordan"
        onNavigate={(href) => seen.push(href)}
      />,
    );
    const row = el.querySelector("[data-checklist-item='stage:contributors']")!;
    expect(row).not.toBeNull();
    // Visible: not inside the collapsed "later" details, and not filed as Complete.
    expect(row.closest("details")).toBeNull();
    expect(row.closest("[data-checklist-group='optional']")).not.toBeNull();
    expect(el.querySelector("[data-checklist-group='complete'] [data-checklist-item='stage:contributors']")).toBeNull();
    // The gate stays open: "just you is enough".
    expect(el.querySelector("[data-gate='open']")).not.toBeNull();
    // The support record still waits under "later".
    const later = el.querySelector("details")!;
    expect(later.open).toBe(false);
    expect(later.querySelector("[data-checklist-item='stage:official_record']")).not.toBeNull();
    // Heading ids stay unique with two optional groups on the page.
    const ids = [...el.querySelectorAll("[id]")].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);

    const invite = [...row.querySelectorAll("button")].find((b) => b.textContent === "Invite")!;
    expect(invite).toBeDefined();
    act(() => {
      (invite as HTMLButtonElement).click();
    });
    expect(seen).toContain("/onboarding/contributors?learnerId=l-jordan&name=Jordan");
  });

  it("routes the resume CTA to the same place the row's primary action goes", () => {
    const seen: string[] = [];
    const el = render(
      <SetupHomeStation
        projection={projection({
          requiredInputs: [
            entry({ requirementId: "own", scope: "primary_parent", member: null, assessmentStatus: "in_progress" }),
          ],
        })}
        learnerName="Jordan"
        onNavigate={(href) => seen.push(href)}
      />,
    );
    const cta = [...el.querySelectorAll("button")].find((b) => b.textContent!.startsWith("Resume"))!;
    act(() => {
      (cta as HTMLButtonElement).click();
    });
    expect(seen[0]).toBe("/onboarding/assessment?learnerId=l-jordan&name=Jordan");
  });

  it("shows the sync banner without hiding the list", () => {
    const el = render(
      <SetupHomeStation projection={projection()} learnerName="Jordan" syncPending onNavigate={() => {}} />,
    );
    expect(el.textContent).toContain("nothing is lost");
    expect(el.querySelectorAll("[data-checklist-item]").length).toBeGreaterThan(0);
  });
});

describe("Station 1A honest states", () => {
  it("announces loading as busy rather than as an empty list", () => {
    const el = render(<SetupHomeSkeleton learnerName="Jordan" />);
    const region = el.querySelector("[data-station-state='loading']")!;
    expect(region.getAttribute("aria-busy")).toBe("true");
    expect(region.getAttribute("aria-label")).toBe("Loading Jordan's setup list");
  });

  it("invites a first-time family instead of showing an error", () => {
    const el = render(<SetupHomeEmpty onAddLearner={() => {}} />);
    expect(el.querySelector("[data-station-state='empty']")).not.toBeNull();
    expect(el.textContent).toContain("Let's meet your learner");
    expect(el.querySelector("[role='alert']")).toBeNull();
  });

  it("makes a service failure loudly different from an empty list, and blames itself", () => {
    const el = render(<SetupHomeUnavailable onRetry={() => {}} />);
    const region = el.querySelector("[data-station-state='unavailable']")!;
    expect(region.getAttribute("role")).toBe("alert");
    expect(region.textContent).toContain("Nothing is lost");
    expect(region.textContent).toContain("This is on our side, not yours");
    expect(region.querySelector("[data-checklist-item]")).toBeNull();
    // and it offers the way out
    expect([...region.querySelectorAll("button")].map((b) => b.textContent)).toContain("Try again");
  });
});

describe("Station 1A roster child selection", () => {
  const kids = [
    { id: "l-ada", name: "Ada" },
    { id: "l-ben", name: "Ben" },
  ];

  it("offers every child by exact id and picks none on its own", () => {
    const chosen: string[] = [];
    const el = render(<SetupHomeChildSelector learners={kids} onChoose={(c) => chosen.push(c.id)} onAddLearner={() => {}} />);
    expect(el.querySelector('[data-station-state="choose"]')).not.toBeNull();
    const buttons = [...el.querySelectorAll('[data-testid="setup-choose-child"]')];
    expect(buttons.map((b) => b.getAttribute("data-learner-id"))).toEqual(["l-ada", "l-ben"]);
    expect(el.textContent).toContain("Continue Ben's setup");
    expect(chosen).toEqual([]);
    act(() => (buttons[1].closest("button") as HTMLButtonElement).click());
    expect(chosen).toEqual(["l-ben"]);
  });

  it("shows each child's roster stage when it is known, and nothing when it is not", () => {
    const el = render(
      <SetupHomeChildSelector
        learners={[
          { id: "l-ada", name: "Ada", stage: "baseline", setupComplete: false },
          { id: "l-ben", name: "Ben", stage: "brain_approval", setupComplete: true },
          { id: "l-cy", name: "Cy" },
        ]}
        onChoose={() => {}}
        onAddLearner={() => {}}
      />,
    );
    const stages = [...el.querySelectorAll('[data-testid="setup-child-stage"]')];
    expect(stages.map((n) => [n.getAttribute("data-learner-id"), n.getAttribute("data-stage"), n.getAttribute("data-setup-complete")])).toEqual([
      ["l-ada", "baseline", "false"],
      ["l-ben", "brain_approval", "true"],
    ]);
    expect(stages[0].textContent).toBe("Baseline");
    expect(stages[1].textContent).toBe("Complete");
    // Every child is still offered, the one with no known stage included.
    expect(el.querySelectorAll('[data-testid="setup-choose-child"]')).toHaveLength(3);
  });

  it("names the siblings in a labelled switcher", () => {
    const el = render(<SetupHomeSiblingSwitcher siblings={[kids[0]]} onChoose={() => {}} />);
    expect(el.querySelector("nav")?.getAttribute("aria-label")).toBe("Other children");
    expect(el.textContent).toContain("Switch to Ada");
    const none = render(<SetupHomeSiblingSwitcher siblings={[]} onChoose={() => {}} />);
    expect(none.querySelector("nav")).toBeNull();
  });

  it("refuses a learner who is not on the roster as an alert, distinct from empty and unavailable", () => {
    const el = render(<SetupHomeNotOnRoster learners={kids} onChoose={() => {}} onAddLearner={() => {}} />);
    const alert = el.querySelector('[data-station-state="not-on-roster"]');
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(el.querySelector('[data-station-state="empty"]')).toBeNull();
    expect(el.querySelector('[data-station-state="unavailable"]')).toBeNull();
  });

  it("does not ask the parent to choose from children they do not have", () => {
    const el = render(<SetupHomeNotOnRoster learners={[]} onChoose={() => {}} onAddLearner={() => {}} />);
    expect(el.textContent).toContain("Add your learner to get started.");
    expect(el.textContent).not.toContain("Choose one of your children below.");
    expect(el.querySelectorAll("[data-learner-id]")).toHaveLength(0);
  });
});
