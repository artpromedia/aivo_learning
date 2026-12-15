// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import Caseload from "@/app/therapist/caseload/page";
import Goals from "@/app/therapist/goals/page";
import Notes from "@/app/therapist/notes/page";
import Reports from "@/app/therapist/reports/page";
import Sessions from "@/app/therapist/sessions/page";
import { TherapistScopeProvider } from "@/components/therapist/TherapistScope";

// Keep the scope provider, useResult and the localized retry controls real.
// Fail one input at a time so retrying a different request cannot pass.
const reads = vi.hoisted(() => ({
  listCaseload: vi.fn(),
  contributeToIep: vi.fn(),
  listTherapyGoals: vi.fn(),
  listTherapySessions: vi.fn(),
  listTherapistReports: vi.fn(),
}));
const access = vi.hoisted(() => ({
  listAccessibleLearners: vi.fn(),
  listMyCaseload: vi.fn(),
  getEffectivePermissions: vi.fn(),
}));
vi.mock("@/lib/api", () => reads);
vi.mock("@/lib/api/wire/access", () => access);
const route = vi.hoisted(() => ({ pathname: "/therapist", query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(route.query),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/primitives/Modal", () => ({ Modal: () => null }));
vi.mock("@/components/brain/lens/RoleLens", () => ({ AccessEndedGate: () => null }));
vi.mock("@/components/brain/GentleSessionRollup", () => ({ GentleSessionRollup: () => null }));
vi.mock("@/components/parent/views/GentleLessonShellSummaries", () => ({ GentleLessonShellSummariesSection: () => null }));
vi.mock("@/lib/api/wire/session-notes", () => ({ versionConflictDetail: vi.fn() }));
vi.mock("@/lib/download", () => ({ downloadPdf: vi.fn() }));

const learner = {
  learnerId: "learner-a",
  relationship: "parent_invited_therapist",
  status: "ACCEPTED",
};
const profile = { id: learner.learnerId, name: "Sam R.", provisioning: "parent" };
const success = (data: unknown[]) => ({ status: "success", data });
const failure = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "internal failure" } };
const goal = {
  id: "goal-a", title: "Request a turn", area: "Language", progressPct: null,
  sessionsDone: 1, sessionsTotal: null,
};
const { therapist, states, errors } = messages;
const auth = { password: { cta: messages.auth.password.cta } };
const { actions, states: commonStates, nameUnavailable } = messages.common;
const common = { actions, states: commonStates, nameUnavailable };

function openPage(page: ReactElement, query = "") {
  route.pathname = page.type === Goals ? "/therapist/goals" : page.type === Sessions ? "/therapist/sessions" :
    page.type === Notes ? "/therapist/notes" : page.type === Caseload ? "/therapist/caseload" : "/therapist/reports";
  route.query = query;
  render(
    <NextIntlClientProvider locale="en" messages={{ therapist, common, states, errors, auth }} timeZone="UTC">
      <TherapistScopeProvider>{page}</TherapistScopeProvider>
    </NextIntlClientProvider>,
  );
}

function retry() {
  fireEvent.click(screen.getByRole("button", { name: common.actions.tryAgain }));
}

beforeEach(() => {
  vi.resetAllMocks();
  access.listAccessibleLearners.mockResolvedValue({ learners: [learner] });
  access.listMyCaseload.mockResolvedValue({ caseload: [] });
  access.getEffectivePermissions.mockResolvedValue({
    grants: [{ ...learner, permissions: ["therapist.notes.write"] }],
  });
  reads.listCaseload.mockResolvedValue(success([profile]));
  reads.listTherapyGoals.mockResolvedValue(success([]));
  reads.listTherapySessions.mockResolvedValue(success([]));
  reads.listTherapistReports.mockResolvedValue(success([]));
});

afterEach(cleanup);

describe("S3 therapist reads (ED-19)", () => {
  it("retries the scope when the scope failed", async () => {
    access.listAccessibleLearners.mockRejectedValueOnce(new Error("offline"));
    openPage(<Caseload />);
    await screen.findByRole("alert");
    retry();
    expect(access.listAccessibleLearners).toHaveBeenCalledTimes(2);
    await screen.findByText(profile.name);
  });

  it("keeps a confirmed empty scope distinct from a failed scope", async () => {
    access.listAccessibleLearners.mockResolvedValue({ learners: [] });
    openPage(<Caseload />);
    await screen.findByText(therapist.caseload.noAccessTitle);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not suggest enrollment until a failed scope read confirms no access", async () => {
    access.listAccessibleLearners.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ learners: [] });
    reads.listCaseload.mockResolvedValue(failure);
    openPage(<Caseload />);
    await screen.findByRole("alert");
    expect(screen.queryByText(therapist.caseload.noAccessBody)).toBeNull();
    retry();
    await screen.findByText(therapist.caseload.noAccessTitle);
  });

  it("keeps confirmed no access authoritative even when the profile read fails", async () => {
    access.listAccessibleLearners.mockResolvedValue({ learners: [] });
    reads.listCaseload.mockResolvedValue(failure);
    openPage(<Caseload />);
    await screen.findByText(therapist.caseload.noAccessTitle);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: common.actions.tryAgain })).toBeNull();
  });

  it.each([401, 403])("does not offer a retry for an HTTP %i access failure", async (status) => {
    access.listAccessibleLearners.mockRejectedValue(Object.assign(new Error("internal"), { status }));
    openPage(<Caseload />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(status === 401 ? errors.signedOut : errors.denied);
    expect(screen.queryByRole("button", { name: common.actions.tryAgain })).toBeNull();
    if (status === 401) expect(screen.getByRole("link", { name: auth.password.cta })).toBeTruthy();
  });

  it("keeps goals, contributions and switching usable during a name outage", async () => {
    access.listMyCaseload.mockResolvedValue({
      caseload: [{ learnerId: "learner-d", organizationId: "school", status: "ACCEPTED" }],
    });
    reads.listCaseload.mockResolvedValue(failure);
    reads.listTherapyGoals.mockResolvedValue(success([goal]));
    reads.contributeToIep.mockResolvedValue({ status: "success" });
    openPage(<Goals />);
    await screen.findByText(goal.title);
    expect(screen.getByRole("heading", { name: /Name unavailable/ })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(therapist.caseload.errorTitle);
    expect(screen.queryByText(/learner-d/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: therapist.goals.contribute }));
    expect(reads.contributeToIep.mock.calls).toEqual([["learner-d"]]);
    fireEvent.click(screen.getByRole("button", { name: "Parent-invited learners" }));
    await screen.findByText(goal.title);
    expect(reads.listTherapyGoals.mock.calls).toEqual([["learner-d"], ["learner-a"]]);
    expect(reads.listCaseload).toHaveBeenCalledTimes(1);
  });

  it.each(["", "learner=learner-a"])("keeps sessions when the name read fails (%s)", async (query) => {
    reads.listCaseload.mockResolvedValueOnce(failure);
    reads.listTherapySessions.mockResolvedValue(success([{
      id: "session-a", learnerId: "learner-a", title: "Turn taking", focus: "Language",
      startsAt: "2026-10-01T10:00:00Z", endsAt: "2026-10-01T11:00:00Z",
    }]));
    openPage(<Sessions />, query);
    await screen.findByText("Turn taking");
    await screen.findByText(therapist.caseload.errorTitle);
    retry();
    if (query) await screen.findByRole("heading", { name: /Sam R\./ });
    expect(screen.getByText("Turn taking")).toBeTruthy();
    expect(reads.listCaseload).toHaveBeenCalledTimes(2);
    expect(reads.listTherapySessions).toHaveBeenCalledTimes(1);
    expect(access.listAccessibleLearners).toHaveBeenCalledTimes(1);
  });

  it("does not report zero clients from incomplete provisioning data", async () => {
    reads.listCaseload.mockResolvedValue(success([{ ...profile, provisioning: undefined }]));
    openPage(<Caseload />);
    await screen.findByText(profile.name);
    expect(screen.queryByText(/0 district-funded/)).toBeNull();
  });

  it("distinguishes an unknown goal count from a measured zero", async () => {
    access.listAccessibleLearners.mockResolvedValue({
      learners: [learner, { ...learner, learnerId: "learner-b" }],
    });
    reads.listCaseload.mockResolvedValue(success([
      profile,
      { ...profile, id: "learner-b", name: "Casey R.", goalsCount: 0 },
    ]));
    openPage(<Caseload />);
    await screen.findByText(profile.name);
    expect(screen.getAllByText("0 goals")).toHaveLength(1);
    expect(screen.getByText(states.data.unavailable)).toBeTruthy();
  });

  it.each([
    ["caseload", Caseload, profile.name],
    ["goals", Goals, goal.title],
    ["notes", Notes, therapist.notes.noSessions],
  ] as const)("retries a failed profile read on %s without reloading permissions", async (_, Page, recovered) => {
    reads.listCaseload.mockResolvedValue(failure);
    if (Page === Goals) reads.listTherapyGoals.mockResolvedValue(success([goal]));
    openPage(<Page />);
    await screen.findByText(therapist.caseload.errorTitle);
    expect(reads.listCaseload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(therapist.caseload.noAccessTitle)).toBeNull();
    expect(screen.queryByText("0 goals")).toBeNull();
    if (Page === Goals) expect(screen.queryByText(therapist.goals.empty)).toBeNull();
    reads.listCaseload.mockResolvedValue(success([profile]));
    retry();
    await screen.findByText(recovered);
    expect(reads.listCaseload).toHaveBeenCalledTimes(2);
    if (Page === Goals) expect(reads.listTherapyGoals.mock.calls).toEqual([["learner-a"]]);
    if (Page === Goals || Page === Notes) await screen.findByRole("heading", { name: /Sam R\./ });
    expect(access.listAccessibleLearners).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["goals", Goals, "listTherapyGoals", therapist.goals.empty],
    ["sessions", Sessions, "listTherapySessions", therapist.sessions.empty],
    ["notes", Notes, "listTherapySessions", therapist.notes.noSessions],
    ["reports", Reports, "listTherapistReports", therapist.reports.empty],
  ] as const)("only shows empty on %s after a successful retry", async (_, Page, read, empty) => {
    reads[read].mockResolvedValueOnce(failure);
    openPage(<Page />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(common.states.connectionBody);
    expect(alert.textContent).not.toContain(failure.error.message);
    expect(screen.queryByText(empty)).toBeNull();
    retry();
    await screen.findByText(empty);
    expect(reads[read]).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
