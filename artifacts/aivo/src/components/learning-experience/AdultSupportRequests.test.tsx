// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { AdultSupportRequests } from "./AdultSupportRequests";
import { ParentSupportRequests } from "./ParentSupportRequests";

const api = vi.hoisted(() => ({ listAdultSharedVoice: vi.fn(), acknowledgeLearnerVoiceShare: vi.fn() }));
const rosterRead = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/learning-experience/learner-voice", () => api);
vi.mock("@/lib/api", () => ({ listLearnersForParent: rosterRead }));
const learnerA = { id: "a", name: "Learner A" };
const learnerB = { id: "b", name: "Learner B" };
const share = (id = "share-a", text = "A private request", ackStatus = "pending") => ({
  id, subjectKind: "support_card", status: "active", ackStatus, createdByKind: "learner",
  preview: { requests: [{ expression: { value: text } }] },
});
const ok = (shares: unknown[] = []) => ({ status: "success", data: { shares } });
const failed = (code = "SERVICE_UNREACHABLE", ref = "AIVO-SVC-502") => ({ status: "error", error: { code, ref } });
function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise<unknown>((done) => { resolve = done; });
  return { promise, resolve };
}
function view(learners = [learnerA], actorId = "adult-a", rosterState: "ready" | "unavailable" | "denied" = "ready") {
  return <NextIntlClientProvider locale="en" messages={{ learningExperience: messages.learningExperience }}><AdultSupportRequests actorId={actorId} learners={learners} rosterState={rosterState} /></NextIntlClientProvider>;
}
beforeEach(() => { vi.resetAllMocks(); api.listAdultSharedVoice.mockResolvedValue(ok()); });
afterEach(cleanup);

describe("D10 support inbox (deterministic component fixtures)", () => {
  it("only shows empty after an authorized completed read", async () => {
    const read = deferred(); api.listAdultSharedVoice.mockReturnValue(read.promise);
    render(view());
    expect(screen.getByText(messages.learningExperience.supportRequests.loading)).toBeTruthy();
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
    await act(async () => read.resolve(ok()));
    expect(screen.getByText(messages.learningExperience.supportRequests.empty)).toBeTruthy();
  });

  it.each([failed(), failed("TIMEOUT"), failed("relationship_required", "AIVO-SVC-403"), failed("learner_not_found", "AIVO-SVC-404"), { status: "success", data: null }])("does not call a failed/denied/malformed read empty: %j", async (result) => {
    api.listAdultSharedVoice.mockResolvedValue(result);
    render(view());
    await screen.findByRole("alert");
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
  });

  it("catches a rejected read and offers refresh", async () => {
    api.listAdultSharedVoice.mockRejectedValueOnce(new Error("offline"));
    render(view()); await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText(messages.learningExperience.supportRequests.empty);
  });

  it.each(["unavailable", "denied"] as const)("does not turn roster %s into no learners", async (state) => {
    render(view([], "adult-a", state));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
    expect(api.listAdultSharedVoice).not.toHaveBeenCalled();
  });

  it("keeps healthy rows and names the failed learner in a partial inbox", async () => {
    api.listAdultSharedVoice.mockImplementation((id) => Promise.resolve(id === "a" ? ok([share()]) : failed()));
    render(view([learnerA, learnerB]));
    await screen.findByText("A private request");
    expect(await screen.findByText("Requests for Learner B are unavailable. Retry.")).toBeTruthy();
    expect(screen.getByText(messages.learningExperience.supportRequests.partial)).toBeTruthy();
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
  });

  it("labels cached rows stale on refresh failure, disables ACK, and clears them on revoked access", async () => {
    api.listAdultSharedVoice.mockResolvedValueOnce(ok([share()])).mockResolvedValueOnce(failed()).mockResolvedValueOnce(failed("access_revoked", "AIVO-SVC-403"));
    render(view()); await screen.findByText("A private request");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByRole("alert");
    expect(screen.getByText(messages.learningExperience.supportRequests.stale)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Acknowledge" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(screen.queryByText("A private request")).toBeNull());
  });

  it.each(["learner", "account"])("drops late GET results after a %s switch", async (kind) => {
    const late = deferred(); api.listAdultSharedVoice.mockReturnValueOnce(late.promise).mockResolvedValue(ok([share("b", "Current private request")]));
    const page = render(view());
    page.rerender(kind === "learner" ? view([learnerB]) : view([learnerA], "adult-b"));
    await screen.findByText("Current private request");
    await act(async () => late.resolve(ok([share()])));
    expect(screen.queryByText("A private request")).toBeNull();
    expect(screen.getByText("Current private request")).toBeTruthy();
  });

  it("retries an unconfirmed ACK with the same share identity and keeps the canonical row", async () => {
    api.listAdultSharedVoice.mockResolvedValue(ok([share()]));
    const write = deferred();
    api.acknowledgeLearnerVoiceShare.mockReturnValueOnce(write.promise).mockResolvedValue({ status: "success", data: { share: share("share-a", "A private request", "acknowledged") } });
    render(view()); await screen.findByText("A private request");
    const button = screen.getByRole("button", { name: "Acknowledge" });
    fireEvent.click(button); fireEvent.click(button);
    expect(api.acknowledgeLearnerVoiceShare).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Refresh" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(api.listAdultSharedVoice).toHaveBeenCalledTimes(1);
    await act(async () => write.resolve(failed("TIMEOUT")));
    await screen.findByText(messages.learningExperience.supportRequests.ackFailed);
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    await screen.findByText("Status: Acknowledged");
    expect(screen.getByText("A private request")).toBeTruthy();
    expect(screen.queryByText(messages.learningExperience.supportRequests.ackFailed)).toBeNull();
    expect(api.acknowledgeLearnerVoiceShare.mock.calls).toEqual([["a", "share-a"], ["a", "share-a"]]);
  });

  it("does not let a different row's late ACK success clear an ACK failure", async () => {
    api.listAdultSharedVoice.mockResolvedValue(ok([share(), share("share-b", "Second request")]));
    const late = deferred(); api.acknowledgeLearnerVoiceShare.mockResolvedValueOnce(failed()).mockReturnValueOnce(late.promise);
    render(view()); await screen.findByText("Second request");
    const buttons = screen.getAllByRole("button", { name: "Acknowledge" });
    fireEvent.click(buttons[0]); fireEvent.click(buttons[1]);
    await screen.findByText(messages.learningExperience.supportRequests.ackFailed);
    await act(async () => late.resolve({ status: "success", data: { share: share("share-b", "Second request", "acknowledged") } }));
    expect(screen.getByText(messages.learningExperience.supportRequests.ackFailed)).toBeTruthy();
    expect(screen.getByText("Status: Acknowledged")).toBeTruthy();
  });

  it.each([failed("stale_version", "AIVO-SVC-409"), { status: "success", data: { share: share("wrong-share", "Wrong", "acknowledged") } }, { status: "success", data: { share: share() } }])("does not treat conflict/invalid ACK receipts as success: %j", async (result) => {
    api.listAdultSharedVoice.mockResolvedValue(ok([share()])); api.acknowledgeLearnerVoiceShare.mockResolvedValue(result);
    render(view()); await screen.findByText("A private request");
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    await screen.findByText(messages.learningExperience.supportRequests.ackFailed);
    expect(screen.queryByText("Status: Acknowledged")).toBeNull();
  });

  it("reconciles a lost ACK response through canonical GET on refresh", async () => {
    api.listAdultSharedVoice.mockResolvedValueOnce(ok([share()])).mockResolvedValue(ok([share("share-a", "A private request", "acknowledged")]));
    api.acknowledgeLearnerVoiceShare.mockRejectedValue(new Error("lost response"));
    render(view()); await screen.findByText("A private request");
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    await screen.findByText(messages.learningExperience.supportRequests.ackFailed);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText("Status: Acknowledged");
    expect(screen.queryByText(messages.learningExperience.supportRequests.ackFailed)).toBeNull();
  });

  it("drops a late ACK after switching accounts", async () => {
    const late = deferred(); api.listAdultSharedVoice.mockResolvedValueOnce(ok([share()])).mockResolvedValue(ok());
    api.acknowledgeLearnerVoiceShare.mockReturnValue(late.promise);
    const page = render(view()); await screen.findByText("A private request");
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    page.rerender(view([learnerA], "adult-b"));
    await screen.findByText(messages.learningExperience.supportRequests.empty);
    await act(async () => late.resolve({ status: "success", data: { share: share("share-a", "A private request", "acknowledged") } }));
    expect(screen.queryByText("A private request")).toBeNull();
    expect(screen.queryByText("Status: Acknowledged")).toBeNull();
  });

  it("does not replace an access denial with a different row's late ACK success", async () => {
    api.listAdultSharedVoice.mockResolvedValue(ok([share(), share("share-b", "Second request")]));
    const late = deferred(); api.acknowledgeLearnerVoiceShare.mockResolvedValueOnce(failed("access_revoked", "AIVO-SVC-403")).mockReturnValueOnce(late.promise);
    render(view()); await screen.findByText("Second request");
    const buttons = screen.getAllByRole("button", { name: "Acknowledge" });
    fireEvent.click(buttons[0]); fireEvent.click(buttons[1]);
    await screen.findByRole("alert");
    await act(async () => late.resolve({ status: "success", data: { share: share("share-b", "Second request", "acknowledged") } }));
    expect(screen.queryByText("Second request")).toBeNull();
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh" }).getAttribute("aria-disabled")).toBe("false");
  });

  it("labels an authorization lookup outage unavailable rather than access ended", async () => {
    api.listAdultSharedVoice.mockResolvedValue({ ...failed("SVC_403", "AIVO-SVC-403"), error: { code: "SVC_403", ref: "AIVO-SVC-403", details: { policy: "authorization_unavailable" } } });
    render(view());
    expect(await screen.findByText("Requests for Learner A are unavailable. Retry.")).toBeTruthy();
  });

  it("loads the authoritative roster on the browser boundary, with loading and retry", async () => {
    const pending = deferred(); rosterRead.mockReturnValueOnce(pending.promise).mockResolvedValue({ status: "success", data: [{ id: "a", firstName: "Learner", lastName: "A" }] });
    const parent = <NextIntlClientProvider locale="en" messages={{ learningExperience: messages.learningExperience }}><ParentSupportRequests actorId="parent-a" enabled /></NextIntlClientProvider>;
    render(parent);
    expect(screen.getByText(messages.learningExperience.supportRequests.loading)).toBeTruthy();
    expect(screen.queryByText(messages.learningExperience.supportRequests.empty)).toBeNull();
    await act(async () => pending.resolve(failed()));
    await screen.findByText(messages.learningExperience.supportRequests.rosterUnavailable);
    expect(api.listAdultSharedVoice).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText(messages.learningExperience.supportRequests.empty);
    expect(rosterRead.mock.calls).toEqual([["parent-a", { authoritative: true }], ["parent-a", { authoritative: true }]]);
    expect(api.listAdultSharedVoice).toHaveBeenCalledWith("a");
  });

  it("discards a late roster when the parent account changes", async () => {
    const pending = deferred(); rosterRead.mockReturnValueOnce(pending.promise).mockResolvedValue({ status: "success", data: [] });
    const parent = (id: string) => <NextIntlClientProvider locale="en" messages={{ learningExperience: messages.learningExperience }}><ParentSupportRequests actorId={id} enabled /></NextIntlClientProvider>;
    const page = render(parent("parent-a")); page.rerender(parent("parent-b"));
    await screen.findByText(messages.learningExperience.supportRequests.empty);
    await act(async () => pending.resolve({ status: "success", data: [{ id: "a", firstName: "Learner", lastName: "A" }] }));
    expect(api.listAdultSharedVoice).not.toHaveBeenCalled();
  });
});
