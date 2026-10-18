// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@/lib/contracts/types";
import type {
  MeasurementParticipationList,
  MeasurementProtocolDetail as ProtocolDetailData,
} from "@/lib/api/measurement";
import enMessages from "../../../messages/en.json";

const apiMocks = vi.hoisted(() => ({
  getProtocols: vi.fn(),
  getProtocol: vi.fn(),
  getExport: vi.fn(),
  getParticipation: vi.fn(),
  withdraw: vi.fn(),
}));

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (acc, part) => acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
      enMessages as Record<string, unknown>,
    );
  return {
    useTranslations: (namespace?: string) => (key: string) => {
      const full = namespace ? `${namespace}.${key}` : key;
      const value = lookup(full);
      if (typeof value !== "string") throw new Error(`Missing i18n key: ${full}`);
      return value;
    },
    useFormatter: () => ({
      dateTime: (value: Date) => value.toLocaleString("en-US", { timeZone: "UTC" }),
    }),
  };
});

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getMeasurementProtocols: (...args: unknown[]) => apiMocks.getProtocols(...args),
  getMeasurementProtocol: (...args: unknown[]) => apiMocks.getProtocol(...args),
  getMeasurementProtocolExport: (...args: unknown[]) => apiMocks.getExport(...args),
  getLearnerMeasurementParticipation: (...args: unknown[]) => apiMocks.getParticipation(...args),
  withdrawLearnerMeasurementParticipation: (...args: unknown[]) => apiMocks.withdraw(...args),
}));

import { MeasurementProtocolList } from "./MeasurementProtocolList";
import { MeasurementProtocolDetail } from "./MeasurementProtocolDetail";
import { GuardianParticipationCard } from "./GuardianParticipationCard";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  for (const mock of Object.values(apiMocks)) mock.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(element: React.ReactElement) {
  await act(async () => root.render(element));
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function button(label: string) {
  return [...document.body.querySelectorAll("button")].find((item) => item.textContent?.trim() === label);
}

const protocolDetail: ProtocolDetailData = {
  protocol: { id: "p1", title: "Reading pilot", purpose: "operational_pilot", status: "active", version: 2 },
  amendments: [],
  reviewerAssignments: [],
  exports: [{ id: "e1", exportVersion: 1, protocolVersion: 2, digest: "sha-1", createdAt: "2025-01-01" }],
  denominators: {
    eligible: 10,
    invited: "unknown",
    consented: 5,
    enrolled: 4,
    activated: 4,
    assessed: 3,
    retained: 2,
    withdrawn: 0,
    excluded: 0,
    lostToFollowUp: 1,
  },
};

const participant = {
  participantId: "part-1",
  protocol: {
    id: "p1",
    title: "Reading pilot",
    purpose: "operational_pilot" as const,
    status: "active" as const,
    consentPurpose: "To understand reading access",
  },
  stage: "assessed",
  stageTimes: {},
  exit: null,
  exitReason: null,
  observationCounts: [
    { window: "baseline", evidenceClass: "independent" as const, count: 3 },
    { window: "baseline", evidenceClass: "supported" as const, count: 2 },
    { window: "baseline", evidenceClass: "barrier" as const, count: 1 },
    { window: "baseline", evidenceClass: "unassessed" as const, count: 1 },
  ],
};

describe("measurement protocol console", () => {
  it("loads protocols, sends status and purpose filters, and renders the empty state", async () => {
    apiMocks.getProtocols.mockResolvedValue({ status: "success", data: { protocols: [] } });
    await render(<MeasurementProtocolList />);
    await settle();
    expect(container.textContent).toContain("No measurement protocols are available.");
    const selects = container.querySelectorAll("select");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(selects[0], "active");
      selects[0].dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(apiMocks.getProtocols).toHaveBeenLastCalledWith({ status: "active", purpose: undefined });
  });

  it("distinguishes a forbidden protocol list from an unavailable service", async () => {
    apiMocks.getProtocols.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "denied" } });
    await render(<MeasurementProtocolList />);
    await settle();
    expect(container.textContent).toContain("You do not have access to this measurement protocol.");

    apiMocks.getProtocols.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "offline" } });
    await act(async () => root.render(<MeasurementProtocolList key="unavailable" />));
    await settle();
    expect(container.textContent).toContain("Measurement information is temporarily unavailable.");
  });

  it("shows suppressed and unknown backend values in the read-only protocol detail", async () => {
    apiMocks.getProtocol.mockResolvedValue({ status: "success", data: protocolDetail });
    apiMocks.getExport.mockResolvedValue({
      status: "success",
      data: {
        id: "e1",
        exportVersion: 1,
        results: [
          { evidenceClass: "barrier", n: 1, mean: "suppressed", sd: "suppressed" },
          { evidenceClass: "unassessed", n: 1, mean: "suppressed", sd: "suppressed" },
        ],
        completeness: { insufficientExposure: { count: 1, undetermined: 0 } },
      },
    });
    await render(<MeasurementProtocolDetail protocolId="p1" />);
    await settle();
    expect(container.textContent).toContain("Operational pilot");
    expect(container.textContent).toContain("Invited");
    // "invited" denominator "unknown" renders the untracked explanation —
    // invitations can happen outside AIVO, never a guessed count.
    expect(container.textContent).toContain("Not tracked — invitations are sent outside AIVO");
    expect(container.textContent).toContain("Suppressed");
    expect(container.textContent).toContain("Insufficient evidence");
    const resultSection = [...container.querySelectorAll("section")].find((section) =>
      section.querySelector("h2")?.textContent?.startsWith("Cohort results"),
    );
    const evidenceLabels = [...(resultSection?.querySelectorAll("dl > div") ?? [])]
      .filter((row) => row.querySelector("dt")?.textContent === "Evidence Class")
      .map((row) => row.querySelector("dd")?.textContent);
    expect(evidenceLabels).toEqual(["Access barrier", "Not assessed"]);
    expect(container.textContent).not.toContain("{");
    expect(apiMocks.getProtocol).toHaveBeenCalledTimes(1);
    expect(apiMocks.getExport).toHaveBeenCalledWith("p1", "e1");
  });
});

describe("guardian participation card", () => {
  it("renders loading, forbidden, and unavailable states", async () => {
    apiMocks.getParticipation.mockImplementation(() => new Promise(() => {}));
    await render(<GuardianParticipationCard learnerId="l1" />);
    expect(container.textContent).toContain("Loading measurement information...");

    apiMocks.getParticipation.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "denied" } });
    await act(async () => root.render(<GuardianParticipationCard key="forbidden" learnerId="l1" />));
    await settle();
    expect(container.textContent).toContain("Participation information is not available for this learner.");

    apiMocks.getParticipation.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "offline" } });
    await act(async () => root.render(<GuardianParticipationCard key="unavailable" learnerId="l1" />));
    await settle();
    expect(container.textContent).toContain("Participation information is temporarily unavailable.");
    expect(button("Reload latest")).toBeTruthy();
  });

  it("renders nothing for an empty list", async () => {
    apiMocks.getParticipation.mockResolvedValue({
      status: "success",
      data: { participants: [] },
    } satisfies Result<MeasurementParticipationList>);
    await render(<GuardianParticipationCard learnerId="l1" />);
    await settle();
    expect(container.querySelector('[data-testid="measurement-participation-card"]')).toBeNull();
  });

  it("shows verbatim consent and separate evidence counts, confirms withdrawal, and renders its receipt", async () => {
    apiMocks.getParticipation.mockResolvedValue({
      status: "success",
      data: { participants: [participant] },
    } satisfies Result<MeasurementParticipationList>);
    apiMocks.withdraw.mockResolvedValue({
      status: "success",
      data: {
        participant: {
          id: "part-1",
          exit: "withdrawn",
          exitReason: "guardian_withdrawal",
          updatedAt: "2025-01-02T03:04:00.000Z",
        },
      },
    });
    await render(<GuardianParticipationCard learnerId="l1" />);
    await settle();
    expect(container.textContent).toContain("To understand reading access");
    expect(container.textContent).toContain("Assessed");
    expect(container.textContent).toContain("Independent");
    expect(container.textContent).toContain("Supported");
    expect(container.textContent).toContain("Access barrier");
    expect(container.textContent).toContain("Not assessed");
    const countFor = (label: string) => {
      const row = [...container.querySelectorAll("dl > div")].find(
        (item) => item.querySelector("dt")?.textContent === label,
      );
      return row?.querySelector("dd")?.textContent;
    };
    expect(countFor("Access barrier")).toBe("1");
    expect(countFor("Not assessed")).toBe("1");
    expect(countFor("Access barrier")).not.toBe("Not reported");
    expect(countFor("Not assessed")).not.toBe("Not reported");

    await act(async () => button("Withdraw participation")?.click());
    expect(document.body.textContent).toContain("Past observations will be kept.");
    expect(document.body.querySelector('input[type="checkbox"]')).toBeNull();
    await act(async () => button("Withdraw")?.click());
    await settle();
    expect(apiMocks.withdraw).toHaveBeenCalledWith("l1", "part-1");
    expect(container.textContent).toContain("Withdrawal result");
    expect(container.textContent).toContain("Withdrawn");
    expect(container.textContent).toContain("Past observations are kept");
    expect(container.textContent).toContain("Recorded");
    expect(container.textContent).not.toContain("guardian_withdrawal");
    expect(container.textContent).not.toContain("{");
  });

  it("localizes unknown stage and exit values and hides non-guardian exit reasons", async () => {
    const futureParticipant = {
      ...participant,
      stage: "future_stage",
      exit: "future_exit",
      exitReason: "operator_exclusion:private note",
    } as unknown as MeasurementParticipationList["participants"][number];
    apiMocks.getParticipation.mockResolvedValue({
      status: "success",
      data: { participants: [futureParticipant] },
    } satisfies Result<MeasurementParticipationList>);
    await render(<GuardianParticipationCard learnerId="l1" />);
    await settle();
    expect(container.textContent).toContain("Other");
    expect(container.textContent).not.toContain("future_stage");
    expect(container.textContent).not.toContain("operator_exclusion");
  });

  it("treats a version conflict as stale and only reloads after an explicit action", async () => {
    apiMocks.getParticipation.mockResolvedValue({
      status: "success",
      data: { participants: [participant] },
    } satisfies Result<MeasurementParticipationList>);
    apiMocks.withdraw.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "conflict" },
    });
    await render(<GuardianParticipationCard learnerId="l1" />);
    await settle();
    await act(async () => button("Withdraw participation")?.click());
    await act(async () => button("Withdraw")?.click());
    await settle();
    expect(container.textContent).toContain("This participation record may have changed.");
    const callsBeforeReload = apiMocks.getParticipation.mock.calls.length;
    await act(async () => button("Reload latest")?.click());
    await settle();
    expect(apiMocks.getParticipation.mock.calls.length).toBeGreaterThan(callsBeforeReload);
  });
});
