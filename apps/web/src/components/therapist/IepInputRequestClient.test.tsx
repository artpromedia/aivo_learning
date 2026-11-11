/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import IepInputRequestClient from "./IepInputRequestClient";

const mockListTaskRequests = vi.fn();
const mockContributeToIep = vi.fn();
const mockCompleteTaskRequest = vi.fn();
const canonical = vi.hoisted(() => ({
  listProviderContributions: vi.fn(),
  createProviderContribution: vi.fn(),
  updateProviderContribution: vi.fn(),
  submitProviderContribution: vi.fn(),
}));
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
  completeTaskRequest: (...args: unknown[]) => mockCompleteTaskRequest(...args),
}));

vi.mock("@/lib/api/iepCanonical", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/iepCanonical")>()),
  ...canonical,
}));

const ok = <T,>(data: T) => ({ status: "success" as const, data });
const contribution = (over: Record<string, unknown> = {}) => ({
  id: "contribution-1",
  learnerId: "learner-1",
  taskRequestId: "request-1",
  kind: "present_levels",
  body: "Uses a visual schedule independently in the therapy room.",
  state: "draft",
  version: 1,
  submittedAt: null,
  ...over,
});
const type = (value: string) => fireEvent.change(screen.getByLabelText("d1Routes.iepInput.bodyLabel"), { target: { value } });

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
    mockCompleteTaskRequest.mockReset();
    for (const fn of Object.values(canonical)) fn.mockReset();
    canonical.listProviderContributions.mockResolvedValue(ok({ contributions: [] }));
  });

  it.each(["SVC_500", "SERVICE_UNREACHABLE"] as const)(
    "offers a retry for an initial %s read failure",
    async (code) => {
      mockListTaskRequests
        .mockResolvedValueOnce(readError(code))
        .mockResolvedValueOnce({ status: "success", data: [request] });
      render(<IepInputRequestClient requestId="request-1" />);

      fireEvent.click(await screen.findByRole("button", { name: "common.actions.tryAgain" }));
      await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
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
    await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
    expect(mockListTaskRequests).toHaveBeenCalledTimes(2);
  });

  it("stays closed, with nothing written, when the canonical record is not enabled for the district", async () => {
    canonical.listProviderContributions.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled" } });
    render(<IepInputRequestClient requestId="request-1" />);
    expect(await screen.findByText("d1Routes.iepInput.contributionUnavailable")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
    expect(canonical.createProviderContribution).not.toHaveBeenCalled();
    expect(mockContributeToIep).not.toHaveBeenCalled();
  });

  it("never writes an empty contribution", async () => {
    render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
    type("   ");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    fireEvent.click(screen.getByRole("button", { name: "d1Routes.iepInput.send" }));
    expect((await screen.findByRole("alert")).textContent).toBe("d1Routes.iepInput.textRequired");
    expect(canonical.createProviderContribution).not.toHaveBeenCalled();
    expect(canonical.submitProviderContribution).not.toHaveBeenCalled();
  });

  it("saves a draft bound to this request and shows what the server stored", async () => {
    canonical.createProviderContribution.mockResolvedValue(ok({ contribution: contribution({ body: "Stored by the server." }), idempotent: false }));
    render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
    type("  What I typed.  ");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));

    expect((await screen.findByRole("status")).textContent).toBe("d1Routes.iepInput.draftSaved");
    const [learnerId, input] = canonical.createProviderContribution.mock.calls[0]!;
    expect(learnerId).toBe("learner-1");
    expect(input).toMatchObject({ taskRequestId: "request-1", kind: "present_levels", body: "What I typed." });
    expect(input.clientRequestId).toMatch(/^pc-/);
    expect((screen.getByLabelText("d1Routes.iepInput.bodyLabel") as HTMLTextAreaElement).value).toBe("Stored by the server.");
    expect(canonical.submitProviderContribution).not.toHaveBeenCalled();
  });

  it("a failed save keeps the text, and the retry is the same write", async () => {
    canonical.createProviderContribution.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "offline" } }).mockResolvedValueOnce(ok({ contribution: contribution(), idempotent: true }));
    render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
    type("Keeps my text.");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("d1Routes.iepInput.notSaved");
    expect((screen.getByLabelText("d1Routes.iepInput.bodyLabel") as HTMLTextAreaElement).value).toBe("Keeps my text.");

    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    await screen.findByText("d1Routes.iepInput.draftSaved");
    const keys = canonical.createProviderContribution.mock.calls.map((call) => call[1].clientRequestId);
    expect(keys[0]).toBe(keys[1]);
  });

  it("resumes the saved draft, sends exactly that version, and lets the server complete the request", async () => {
    canonical.listProviderContributions.mockResolvedValue(ok({ contributions: [contribution({ version: 3 })] }));
    canonical.submitProviderContribution.mockResolvedValue(ok({ contribution: contribution({ state: "submitted", version: 4 }), idempotent: false, taskRequest: { id: "request-1", completed: true } }));
    render(<IepInputRequestClient requestId="request-1" />);
    const box = (await screen.findByLabelText("d1Routes.iepInput.bodyLabel")) as HTMLTextAreaElement;
    expect(box.value).toBe("Uses a visual schedule independently in the therapy room.");
    expect(canonical.listProviderContributions).toHaveBeenCalledWith("learner-1", "request-1");

    fireEvent.click(screen.getByRole("button", { name: "d1Routes.iepInput.send" }));
    await screen.findByText("d1Routes.iepInput.sent");
    expect(canonical.updateProviderContribution).not.toHaveBeenCalled(); // unchanged text is not re-saved
    expect(canonical.submitProviderContribution.mock.calls[0]![0]).toBe("contribution-1");
    expect(canonical.submitProviderContribution.mock.calls[0]![1]).toMatchObject({ expectedVersion: 3 });
    expect(mockCompleteTaskRequest).not.toHaveBeenCalled();
    expect(mockContributeToIep).not.toHaveBeenCalled();
    // Sent input is read-only, with no further write offered.
    expect(await screen.findByText("d1Routes.iepInput.state.submitted")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "d1Routes.iepInput.send" })).toBeNull();
    await waitFor(() => expect(mockListTaskRequests).toHaveBeenCalledTimes(2)); // the request status is re-read
  });

  it("saves an edit before sending it, and shows the server's version when it changed elsewhere", async () => {
    canonical.listProviderContributions.mockResolvedValue(ok({ contributions: [contribution({ version: 2 })] }));
    canonical.updateProviderContribution.mockResolvedValue({ status: "error", error: { code: "stale_version", message: "changed", details: { contribution: contribution({ version: 5, body: "Edited on another device." }) } } });
    render(<IepInputRequestClient requestId="request-1" />);
    await screen.findByLabelText("d1Routes.iepInput.bodyLabel");
    type("My newer edit.");
    fireEvent.click(screen.getByRole("button", { name: "d1Routes.iepInput.send" }));

    expect((await screen.findByRole("alert")).textContent).toBe("d1Routes.iepInput.changedElsewhere");
    expect(canonical.updateProviderContribution).toHaveBeenCalledWith("contribution-1", { expectedVersion: 2, body: "My newer edit.", kind: "present_levels" });
    expect(canonical.submitProviderContribution).not.toHaveBeenCalled(); // never submits content that was not saved
    expect((screen.getByLabelText("d1Routes.iepInput.bodyLabel") as HTMLTextAreaElement).value).toBe("Edited on another device.");
  });
});
