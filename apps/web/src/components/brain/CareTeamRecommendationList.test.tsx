// @vitest-environment jsdom
/**
 * CareTeamRecommendationList — the read-only caregiver/therapist surface:
 *   • summary copy is the audience projection (caregiverSummary /
 *     therapistSummary) with the parentSummary fallback;
 *   • NO accept/decline/amend controls render for either audience —
 *     recommendation-svc policy never lets a therapist decide, and caregiver
 *     decisions belong to the decision surfaces where delegated;
 *   • "seen" posts the idempotent `acknowledged` engagement, "discussed"
 *     posts a `comment` engagement — receipts, never decisions;
 *   • decisionScope==="school_governed" renders the school-decides state;
 *   • quiet on unconfigured/empty, honest card on an outage.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type {
  ProfileRecommendation,
  RecommendationEngagement,
  RecommendationEngagementKind,
} from "@/lib/api/recommendation-approvals";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast }),
}));

const listPendingProfileRecommendations =
  vi.fn<(learnerId: string) => Promise<Result<ProfileRecommendation[]>>>();
const recordRecommendationEngagement =
  vi.fn<
    (
      id: string,
      kind: RecommendationEngagementKind,
      body?: string,
    ) => Promise<Result<{ engagement: RecommendationEngagement | null; alreadyRecorded?: boolean }>>
  >();
vi.mock("@/lib/api/recommendation-approvals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recommendation-approvals")>();
  return {
    ...actual,
    listPendingProfileRecommendations: (...args: [string]) =>
      listPendingProfileRecommendations(...args),
    recordRecommendationEngagement: (...args: [string, RecommendationEngagementKind, string?]) =>
      recordRecommendationEngagement(...args),
  };
});

import {
  CareTeamRecommendationList,
  careTeamSummary,
  isSchoolGoverned,
} from "./CareTeamRecommendationList";

function rec(overrides: Partial<ProfileRecommendation> = {}): ProfileRecommendation {
  return {
    id: "rec-1",
    learnerId: "l1",
    type: "delivery_level_change",
    title: "Raise the reading delivery level",
    parentSummary: "Parent summary copy.",
    caregiverSummary: "Caregiver summary copy.",
    therapistSummary: "Therapist summary copy.",
    currentValue: "2",
    proposedValue: "3",
    confidence: 0.8,
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: false,
      reversible: true,
    },
    status: "PENDING",
    createdAt: "2026-08-10T10:00:00.000Z",
    updatedAt: "2026-08-10T10:00:00.000Z",
    ...overrides,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listPendingProfileRecommendations.mockReset();
  recordRecommendationEngagement.mockReset();
  toast.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
}

const text = () => container!.textContent ?? "";
const buttons = () => [...container!.querySelectorAll("button")];
const findButton = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").includes(label));

describe("careTeamSummary", () => {
  it("uses the audience projection with the parentSummary fallback", () => {
    const r = rec();
    expect(careTeamSummary(r, "caregiver")).toBe("Caregiver summary copy.");
    expect(careTeamSummary(r, "therapist")).toBe("Therapist summary copy.");
    expect(careTeamSummary(rec({ caregiverSummary: null }), "caregiver")).toBe(
      "Parent summary copy.",
    );
    expect(careTeamSummary(rec({ therapistSummary: "  " }), "therapist")).toBe(
      "Parent summary copy.",
    );
  });
});

describe("isSchoolGoverned", () => {
  it("is true only for the explicit school_governed scope", () => {
    expect(isSchoolGoverned(rec({ decisionScope: "school_governed" }))).toBe(true);
    expect(isSchoolGoverned(rec({ decisionScope: "family_b2c" }))).toBe(false);
    expect(isSchoolGoverned(rec({ decisionScope: undefined }))).toBe(false);
  });
});

describe("CareTeamRecommendationList — read-only role gating", () => {
  it("renders caregiver copy with NO decision controls", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    expect(text()).toContain("Caregiver summary copy.");
    expect(text()).not.toContain("Therapist summary copy.");
    // The adaptive-persona journey finds a recommendation by this hook.
    expect(
      [...container!.querySelectorAll('[data-testid="recommendation-title"]')].map((el) => el.textContent?.trim()),
    ).toEqual(["Raise the reading delivery level"]);
    // The server authorizes decisions for parent/teacher (and caregiver only
    // by delegation) — this surface offers none of them.
    for (const label of ["Approve", "Decline", "Accept", "Not now", "Amend"]) {
      expect(findButton(label)).toBeUndefined();
    }
    expect(findButton("Mark as seen")).toBeTruthy();
    expect(findButton("Discussed with family")).toBeTruthy();
  });

  it("renders therapist copy for the therapist audience", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    await render(<CareTeamRecommendationList learnerId="l1" audience="therapist" />);
    expect(text()).toContain("Therapist summary copy.");
    expect(text()).not.toContain("Caregiver summary copy.");
    expect(findButton("Approve")).toBeUndefined();
  });
});

describe("CareTeamRecommendationList — engagement receipts", () => {
  it("posts the acknowledged engagement for Mark as seen and confirms", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    recordRecommendationEngagement.mockResolvedValue({
      status: "success",
      data: { engagement: null, alreadyRecorded: false },
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    await act(async () => findButton("Mark as seen")!.click());
    expect(recordRecommendationEngagement).toHaveBeenCalledWith("rec-1", "acknowledged");
    expect(findButton("Seen")).toBeTruthy();
  });

  it("posts a comment engagement for Discussed with family", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    recordRecommendationEngagement.mockResolvedValue({
      status: "success",
      data: { engagement: null },
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    await act(async () => findButton("Discussed with family")!.click());
    expect(recordRecommendationEngagement).toHaveBeenCalledWith(
      "rec-1",
      "comment",
      "Discussed with the family/care team.",
    );
    expect(findButton("Discussed")).toBeTruthy();
  });

  it("keeps the button actionable and toasts on a failed receipt", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    recordRecommendationEngagement.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "down" },
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    await act(async () => findButton("Mark as seen")!.click());
    expect(toast).toHaveBeenCalled();
    expect(findButton("Mark as seen")).toBeTruthy();
  });
});

describe("CareTeamRecommendationList — school-governed state", () => {
  it("renders the decided-by-your-school state", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "success",
      data: [rec({ decisionScope: "school_governed" })],
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    expect(text()).toContain("School decides");
    expect(text()).toContain("This one is decided by the school under district policy.");
  });
});

describe("CareTeamRecommendationList — quiet surface vs honest outage", () => {
  it("renders nothing while loading, when unconfigured, and on a genuine empty list", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNCONFIGURED", message: "no url" },
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    expect(text()).toBe("");

    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [] });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    expect(text()).toBe("");
  });

  it("renders the honest unavailable card on an outage", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "error",
      error: {
        code: "RECOMMENDATIONS_UNAVAILABLE",
        message: "Recommendations are unavailable right now.",
        ref: "AIVO-REC-503",
      },
    });
    await render(<CareTeamRecommendationList learnerId="l1" audience="caregiver" />);
    expect(text()).toContain("Recommendations can't be reached");
    expect(text()).toContain("AIVO-REC-503");
  });
});
