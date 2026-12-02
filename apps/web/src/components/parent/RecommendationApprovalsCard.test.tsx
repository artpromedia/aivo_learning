// @vitest-environment jsdom
/**
 * RecommendationApprovalsCard (Design: AIVO Parent Educator Review spec §1).
 *   • agent-proposal types (tutor-svc write-tools TUTOR_PROPOSABLE_TYPES)
 *     render parent-friendly badges;
 *   • Amend… opens the change-note form, requires the note, posts the
 *     server's expected { amendedValue } body, and lands on the
 *     "Approved with change" status;
 *   • receipts render the audit event + the actor/time fields the server
 *     response ACTUALLY carried; when the response has none, the line says
 *     event + "you" + "just now" — never invented server facts;
 *   • decisions are announced via an aria-live polite region.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";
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
const decideProfileRecommendation =
  vi.fn<(id: string, decision: "accept" | "decline", reason?: string) => Promise<Result<ProfileRecommendation | null>>>();
const amendProfileRecommendation =
  vi.fn<(id: string, amendedValue: unknown) => Promise<Result<ProfileRecommendation | null>>>();
// importActual keeps the REAL decisionConflict classifier active, so the
// 409 cases below exercise the same details-based branching production uses.
vi.mock("@/lib/api/recommendation-approvals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recommendation-approvals")>();
  return {
    ...actual,
    listPendingProfileRecommendations: (...args: [string]) =>
      listPendingProfileRecommendations(...args),
    decideProfileRecommendation: (...args: [string, "accept" | "decline", string?]) =>
      decideProfileRecommendation(...args),
    amendProfileRecommendation: (...args: [string, unknown]) => amendProfileRecommendation(...args),
  };
});

import { RecommendationApprovalsCard } from "./RecommendationApprovalsCard";

function rec(overrides: Partial<ProfileRecommendation> = {}): ProfileRecommendation {
  return {
    id: "rec-1",
    learnerId: "l1",
    type: "tutor_strategy_change",
    title: "Try more visual scaffolds",
    parentSummary: "Nova suggests leaning on fraction bars during subtraction.",
    currentValue: "worked examples",
    proposedValue: "visual scaffolds",
    confidence: 0.7,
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
  decideProfileRecommendation.mockReset();
  amendProfileRecommendation.mockReset();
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
const findButton = (label: string) =>
  [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes(label));

describe("RecommendationApprovalsCard — agent-type badges", () => {
  it("renders a parent-friendly badge for each tutor-agent proposal type", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "success",
      data: [
        rec({ id: "r1", type: "tutor_strategy_change" }),
        rec({ id: "r2", type: "preferred_surface_change", title: "Prefer tap surfaces" }),
        rec({ id: "r3", type: "self_regulation_support_add", title: "Add a breathing break" }),
      ],
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toContain("Tutoring approach");
    expect(text()).toContain("Practice format");
    expect(text()).toContain("Self-regulation support");
  });

  it("still renders no badge for unknown types", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "success",
      data: [rec({ type: "mystery_type" })],
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toContain("Try more visual scaffolds");
    expect(container!.querySelectorAll(".uppercase")).toHaveLength(0);
    // The adaptive-persona journey finds a recommendation by this hook.
    expect(
      [...container!.querySelectorAll('[data-testid="recommendation-title"]')].map((el) => el.textContent?.trim()),
    ).toEqual(["Try more visual scaffolds"]);
  });
});

describe("RecommendationApprovalsCard — amend flow", () => {
  it("opens the form from Amend…, requires the note, and posts { amendedValue }", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    amendProfileRecommendation.mockResolvedValue({
      status: "success",
      data: rec({
        status: "AMENDED",
        decidedBy: "user-9",
        decidedRole: "GUARDIAN",
        decidedAt: "2026-08-13T09:30:00.000Z",
      }),
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);

    await act(async () => findButton("Amend…")!.click());
    const textarea = container!.querySelector("textarea")!;
    expect(textarea).toBeTruthy();
    expect(textarea.required).toBe(true);

    // Empty note → save stays disabled, nothing posted.
    const save = findButton("Save amended approval")!;
    expect(save.disabled).toBe(true);
    await act(async () => save.click());
    expect(amendProfileRecommendation).not.toHaveBeenCalled();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "Only during math, please");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => findButton("Save amended approval")!.click());

    expect(amendProfileRecommendation).toHaveBeenCalledWith("rec-1", "Only during math, please");
    expect(text()).toContain("Approved with change");
  });

  it("Cancel closes the form without posting", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Amend…")!.click());
    expect(container!.querySelector("textarea")).toBeTruthy();
    await act(async () => findButton("Cancel")!.click());
    expect(container!.querySelector("textarea")).toBeNull();
    expect(amendProfileRecommendation).not.toHaveBeenCalled();
    expect(findButton("Approve")).toBeTruthy();
  });
});

describe("RecommendationApprovalsCard — receipts", () => {
  it("renders the receipt from the server's decidedRole/decidedAt when present", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({
      status: "success",
      data: rec({
        status: "APPROVED",
        decidedBy: "user-9",
        decidedRole: "GUARDIAN",
        decidedAt: "2026-08-13T09:30:00.000Z",
      }),
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());

    expect(decideProfileRecommendation).toHaveBeenCalledWith("rec-1", "accept");
    expect(text()).toContain("profile_recommendation_approved");
    expect(text()).toContain("GUARDIAN");
    expect(text()).toContain(new Date("2026-08-13T09:30:00.000Z").toLocaleString());
    expect(text()).not.toContain("just now");
  });

  it("falls back to event + 'you' + 'just now' when the response omits actor fields", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({ status: "success", data: null });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Not now")!.click());

    expect(decideProfileRecommendation).toHaveBeenCalledWith("rec-1", "decline");
    expect(text()).toContain("profile_recommendation_declined");
    expect(text()).toContain("you");
    expect(text()).toContain("just now");
  });

  it("announces the decision via an aria-live polite region", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({ status: "success", data: null });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());
    const live = container!.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain("Approved — this change is being applied.");
    expect(live?.textContent).toContain("profile_recommendation_approved");
  });

  it("shows an error toast and keeps the card pending on a failed decision", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());
    expect(toast).toHaveBeenCalled();
    expect(findButton("Approve")).toBeTruthy();
    expect(text()).not.toContain("profile_recommendation_approved");
  });
});

describe("RecommendationApprovalsCard — quiet surface vs honest outage", () => {
  it("renders nothing when the service is UNCONFIGURED (PGlite topology)", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNCONFIGURED", message: "no url" },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toBe("");
  });

  it("renders the honest unavailable card — never the empty copy — on an outage", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "error",
      error: {
        code: "RECOMMENDATIONS_UNAVAILABLE",
        message: "Recommendations are unavailable right now.",
        ref: "AIVO-REC-503",
      },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toContain("Recommendations can't be reached");
    expect(text()).toContain("AIVO-REC-503");
    // Unavailable is NOT empty: the "nothing waiting" copy would be a lie.
    expect(text()).not.toContain("Nothing is waiting for your approval right now.");
    expect(text()).not.toContain("Waiting for your approval");
  });

  it("still renders the genuine empty state on a successful empty list", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [] });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toContain("Nothing is waiting for your approval right now.");
    expect(text()).not.toContain("Recommendations can't be reached");
  });
});

describe("RecommendationApprovalsCard — school-governed rows", () => {
  it("renders the school-decides state instead of decision buttons", async () => {
    // recommendation-svc answers a parent decide on a school_governed row
    // with a typed 403 — so the card never offers the doomed buttons.
    listPendingProfileRecommendations.mockResolvedValue({
      status: "success",
      data: [rec({ decisionScope: "school_governed" })],
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(text()).toContain("Your school decides this one");
    expect(findButton("Approve")).toBeUndefined();
    expect(findButton("Not now")).toBeUndefined();
    expect(findButton("Amend…")).toBeUndefined();
  });

  it("keeps decision buttons for family-governed rows", async () => {
    listPendingProfileRecommendations.mockResolvedValue({
      status: "success",
      data: [rec({ decisionScope: "family_b2c" })],
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    expect(findButton("Approve")).toBeTruthy();
    expect(text()).not.toContain("Your school decides this one");
  });
});

describe("RecommendationApprovalsCard — typed decide conflicts (409)", () => {
  it("renders the already-decided state instead of the generic failure toast", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "already_decided",
        ref: "AIVO-SVC-409",
        details: { error: "already_decided", status: "APPLIED", decidedRole: "teacher" },
      },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());
    expect(text()).toContain("This was already decided by someone on the care team.");
    expect(toast).not.toHaveBeenCalled();
    // The action row is gone — the decision is no longer this parent's here.
    expect(findButton("Approve")).toBeUndefined();
  });

  it("renders the newer-profile state on stale_recommendation", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "stale_recommendation",
        ref: "AIVO-SVC-409",
        details: { error: "stale_recommendation", baseProfileVersion: 1, currentProfileVersion: 2 },
      },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());
    expect(text()).toContain("A newer learner profile exists");
    expect(toast).not.toHaveBeenCalled();
  });

  it("keeps the generic toast for non-conflict failures", async () => {
    listPendingProfileRecommendations.mockResolvedValue({ status: "success", data: [rec()] });
    decideProfileRecommendation.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await render(<RecommendationApprovalsCard learnerId="l1" />);
    await act(async () => findButton("Approve")!.click());
    expect(toast).toHaveBeenCalled();
    expect(text()).not.toContain("This was already decided");
  });
});
