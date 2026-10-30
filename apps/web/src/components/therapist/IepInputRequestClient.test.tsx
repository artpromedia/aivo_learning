/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import IepInputRequestClient from "./IepInputRequestClient";

const mockListTaskRequests = vi.fn();
const mockContributeToIep = vi.fn();
const translations = vi.hoisted(() => ({
  common: (key: string) => `common.${key}`,
  iepInput: (key: string) => `d1Routes.iepInput.${key}`,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("learner=learner-1"),
}));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => namespace === "common" ? translations.common : translations.iepInput,
}));

vi.mock("@/lib/api", () => ({
  listTaskRequests: (...args: unknown[]) => mockListTaskRequests(...args),
  contributeToIep: (...args: unknown[]) => mockContributeToIep(...args),
  completeTaskRequest: vi.fn(),
}));

const request = {
  id: "request-1",
  kind: "iep_input_requested" as const,
  learnerId: "learner-1",
  requesterUserId: "requester-1",
  note: null,
  dueAt: null,
  status: "REQUESTED" as const,
  createdAt: "2026-10-01T00:00:00Z",
};

const readError = (code: string) => ({
  status: "error" as const,
  error: { code, message: "read failed" },
});

describe("IepInputRequestClient contribution recovery", () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    window.localStorage.clear();
    mockListTaskRequests.mockReset().mockResolvedValue({ status: "success", data: [request] });
    mockContributeToIep.mockReset();
  });

  it.each(["SVC_500", "SERVICE_UNREACHABLE"] as const)(
    "offers a retry for an initial %s read failure",
    async (code) => {
      mockListTaskRequests
        .mockResolvedValueOnce(readError(code))
        .mockResolvedValueOnce({ status: "success", data: [request] });
      render(<IepInputRequestClient requestId="request-1" />);

      fireEvent.click(await screen.findByRole("button", { name: "common.actions.tryAgain" }));
      await screen.findByRole("button", { name: "common.actions.save" });
      expect(mockListTaskRequests).toHaveBeenCalledTimes(2);
    },
  );

  it("shows therapist-specific access recovery for an initial 403", async () => {
    mockListTaskRequests.mockResolvedValue(readError("SVC_403"));
    render(<IepInputRequestClient requestId="request-1" />);

    expect(await screen.findByText("d1Routes.iepInput.accessDenied")).toBeTruthy();
    expect(screen.getByRole("link", { name: "d1Routes.iepInput.backToTherapist" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
  });

  it("shows not-found for an initial 404", async () => {
    mockListTaskRequests.mockResolvedValue(readError("SVC_404"));
    render(<IepInputRequestClient requestId="request-1" />);

    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
  });

  it("treats a rejected initial network read as retryable", async () => {
    mockListTaskRequests
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ status: "success", data: [request] });
    render(<IepInputRequestClient requestId="request-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "common.actions.tryAgain" }));
    await screen.findByRole("button", { name: "common.actions.save" });
    expect(mockListTaskRequests).toHaveBeenCalledTimes(2);
  });

  it("guards double activation and remounts into saved-but-pending status without posting again", async () => {
    let resolveContribution!: (value: unknown) => void;
    mockContributeToIep.mockReturnValue(new Promise((resolve) => { resolveContribution = resolve; }));
    const first = render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByRole("button", { name: "common.actions.save" });

    const save = screen.getByRole("button", { name: "common.actions.save" });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(mockContributeToIep).toHaveBeenCalledTimes(1);

    resolveContribution({ status: "success", data: {} });
    expect(await screen.findByText("d1Routes.iepInput.savedNotComplete")).toBeTruthy();
    expect(window.localStorage.getItem("iep-input:request-1")).toContain("learner-1");
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
    expect(screen.getByRole("button", { name: "d1Routes.iepInput.checkStatus" })).toBeTruthy();

    first.unmount();
    render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByText("d1Routes.iepInput.savedNotComplete");
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
    const callsBeforeStatus = mockListTaskRequests.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "d1Routes.iepInput.checkStatus" }));
    await waitFor(() => expect(mockListTaskRequests.mock.calls.length).toBeGreaterThan(callsBeforeStatus));
    expect(mockContributeToIep).toHaveBeenCalledTimes(1);
  });
});
