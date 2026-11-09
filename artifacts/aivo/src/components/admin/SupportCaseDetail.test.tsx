// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SupportCaseDetail as SupportCaseDetailData } from "@/lib/contracts/support-cases";
import enMessages from "../../../messages/en.json";
import { SupportCaseAvailabilityPanel } from "./SupportCaseAvailabilityPanel";

const mocks = vi.hoisted(() => ({
  getSupportCase: vi.fn(),
  assignSupportCase: vi.fn(),
  acknowledgeSupportCase: vi.fn(),
  closeSupportCase: vi.fn(),
  handoffSupportCase: vi.fn(),
  recordSupportCaseAction: vi.fn(),
  recordSupportCaseOutcome: vi.fn(),
  reopenSupportCase: vi.fn(),
  resolveSupportCase: vi.fn(),
  setSupportCaseAvailability: vi.fn(),
}));

vi.mock("@/lib/api", () => mocks);
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));
vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (value, part) => (value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
  return {
    useLocale: () => "en",
    useTranslations: (namespace?: string) => (key: string) => {
      const fullKey = namespace ? `${namespace}.${key}` : key;
      const value = lookup(fullKey);
      if (typeof value !== "string") throw new Error(`Missing i18n key: ${fullKey}`);
      return value;
    },
  };
});

import { SupportCaseDetail } from "./SupportCaseDetail";

const detail = {
  case: {
    id: "case-1",
    tenantId: "tenant-1",
    schoolId: "school-1",
    learnerId: "learner-1",
    category: "access_failure",
    dedupKey: "dedup-1",
    status: "open",
    urgency: "routine",
    safeguardingRef: null,
    subjectKey: null,
    skillId: null,
    evidenceRefs: { findingIds: [], observationIds: [], recommendationIds: [] },
    signalCount: 1,
    lastSignalAt: "2026-05-12T09:00:00.000Z",
    ownerUserId: "actor-1",
    ownerRole: "school_admin",
    assignedAt: null,
    acknowledgedAt: null,
    nextAction: null,
    nextActionDueAt: null,
    reviewDeadlineAt: null,
    escalationRoute: [],
    escalationLevel: 0,
    closureCriteria: {
      requiresAppliedAction: false,
      requiresOutcomeCheck: false,
      outcomeWindowDays: 3,
      acceptedReasons: ["resolved_with_evidence"],
    },
    safePolicyApplied: null,
    resolvedAt: null,
    closedAt: null,
    closedBy: null,
    closureReason: null,
    reopenCount: 0,
    version: 7,
    createdAt: "2026-05-12T09:00:00.000Z",
    updatedAt: "2026-05-12T09:00:00.000Z",
  },
  events: [],
  actions: [],
} as SupportCaseDetailData;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.getSupportCase.mockResolvedValue({ status: "success", data: detail });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render() {
  await act(async () => {
    root!.render(React.createElement(SupportCaseDetail, {
      caseId: "case-1",
      actorId: "actor-1",
      role: "school_admin",
    }));
  });
}

async function renderAvailabilityPanel() {
  await act(async () => {
    root!.render(React.createElement(SupportCaseAvailabilityPanel, { actorId: "actor-1" }));
  });
}

function submitAssignForm() {
  const form = container!.querySelector("form")!;
  const ownerInput = form.querySelector<HTMLInputElement>('input[name="ownerUserId"]')!;
  ownerInput.value = "reviewer-2";
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

describe("SupportCaseDetail", () => {
  it("shows a stale banner and reloads explicitly without retrying the mutation", async () => {
    mocks.assignSupportCase.mockResolvedValue({
      status: "error",
      error: { code: "STALE_VERSION", message: "stale" },
    });
    await render();

    await act(async () => submitAssignForm());

    expect(container!.textContent).toContain("This case changed after you opened it.");
    expect(container!.textContent).toContain("Reload latest");
    expect(mocks.assignSupportCase).toHaveBeenCalledTimes(1);
    expect(mocks.getSupportCase).toHaveBeenCalledTimes(1);

    const reload = Array.from(container!.querySelectorAll("button")).find((button) => button.textContent === "Reload latest")!;
    await act(async () => reload.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(mocks.getSupportCase).toHaveBeenCalledTimes(2);
    expect(mocks.assignSupportCase).toHaveBeenCalledTimes(1);
  });

  it("guards assignment against double submit and sends the current case version", async () => {
    let finish!: (value: { status: "success"; data: unknown }) => void;
    mocks.assignSupportCase.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await render();

    await act(async () => {
      submitAssignForm();
      submitAssignForm();
    });
    expect(mocks.assignSupportCase).toHaveBeenCalledTimes(1);
    expect(mocks.assignSupportCase).toHaveBeenCalledWith("case-1", {
      expectedVersion: 7,
      ownerUserId: "reviewer-2",
      ownerRole: "teacher",
    });

    await act(async () => finish({ status: "success", data: { case: detail.case } }));
  });

  it("guards availability updates against double submit and sends the validated fields", async () => {
    let finish!: (value: { status: "success"; data: unknown }) => void;
    mocks.setSupportCaseAvailability.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await renderAvailabilityPanel();

    const form = container!.querySelector("form")!;
    (form.querySelector('[name="from"]') as HTMLInputElement).value = "2026-05-12T09:00";
    (form.querySelector('[name="until"]') as HTMLInputElement).value = "2026-05-13T09:00";
    (form.querySelector('[name="backupUserId"]') as HTMLInputElement).value = "reviewer-2";
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.setSupportCaseAvailability).toHaveBeenCalledTimes(1);
    expect(mocks.setSupportCaseAvailability).toHaveBeenCalledWith("actor-1", {
      status: "available",
      from: new Date("2026-05-12T09:00").toISOString(),
      until: new Date("2026-05-13T09:00").toISOString(),
      backupUserId: "reviewer-2",
    });
    await act(async () => finish({
      status: "success",
      data: { status: "available", until: new Date("2026-05-13T09:00").toISOString() },
    }));
  });
});
