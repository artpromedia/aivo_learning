// @vitest-environment jsdom
/**
 * The readiness centre names its states by id (design/e2e-state-contracts
 * doc 09), so a browser journey waits on the canonical state instead of on
 * English copy:
 *   - ReadinessBanner: `readiness-banner[data-state]` is bannerStateFor();
 *   - EvidenceStateBadge: `readiness-evidence-state` carries the row's
 *     sync display and assessment status on every branch.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") return full;
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { ReadinessBanner } from "./ReadinessBanner";
import { EvidenceStateBadge } from "./EvidenceStateBadge";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) act(() => root!.unmount());
  container?.remove();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const q = (id: string) => container!.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function entry(overrides: Partial<BaselineReadinessEntry> = {}): BaselineReadinessEntry {
  return {
    requirementId: "req-1",
    evidenceType: "parent_assessment",
    scope: "baseline",
    relationshipId: null,
    member: { id: "m1", displayName: "Pat Parent", role: "parent" },
    relationshipStatus: "accepted",
    assessmentStatus: "accepted",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: false,
    source: "system",
    blockingReason: null,
    ...overrides,
  };
}

function readiness(overrides: Partial<BaselineReadiness> = {}): BaselineReadiness {
  return {
    learnerId: "l1",
    requirementSetId: "rs1",
    requirementSetVersion: 1,
    policyHash: "h",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [entry()],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: "2026-11-15T00:00:00Z",
    readinessVersion: "v1",
    ...overrides,
  };
}

describe("ReadinessBanner names its state by id", () => {
  it("carries the canonical banner state for waiting and ready", () => {
    render(<ReadinessBanner readiness={readiness()} learnerName="Sam" />);
    expect(q("readiness-banner")?.getAttribute("data-state")).toBe("waiting_for_required_inputs");
    expect(q("readiness-banner")?.getAttribute("role")).toBe("status");

    render(
      <ReadinessBanner
        readiness={readiness({ status: "ready", canStart: true, required: [entry({ completionStatus: "completed" })] })}
        learnerName="Sam"
      />,
    );
    expect(q("readiness-banner")?.getAttribute("data-state")).toBe("ready");
  });
});

describe("EvidenceStateBadge names the row's evidence state by id", () => {
  it("carries the assessment status on the plain status line", () => {
    render(<EvidenceStateBadge entry={entry()} />);
    const badge = q("readiness-evidence-state");
    expect(badge?.getAttribute("data-sync")).toBe("none");
    expect(badge?.getAttribute("data-assessment-status")).toBe("accepted");
  });

  it("carries the sync display on the syncing, failed and confirmed lines", () => {
    render(<EvidenceStateBadge entry={entry({ assessmentStatus: "submitted_sync_pending" })} />);
    expect(q("readiness-evidence-state")?.getAttribute("data-sync")).toBe("syncing");
    render(<EvidenceStateBadge entry={entry({ assessmentStatus: "submitted_sync_failed" })} />);
    expect(q("readiness-evidence-state")?.getAttribute("data-sync")).toBe("sync_failed");
    render(
      <EvidenceStateBadge
        entry={entry({ completionStatus: "completed", syncStatus: "canonical_complete", assessmentStatus: "submitted" })}
      />,
    );
    expect(q("readiness-evidence-state")?.getAttribute("data-sync")).toBe("confirmed");
    expect(q("readiness-evidence-state")?.getAttribute("data-assessment-status")).toBe("submitted");
  });
});
