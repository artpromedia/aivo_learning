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
vi.mock("next/navigation", () => ({
  usePathname: () => "/therapist",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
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
const { therapist, states, errors } = messages;
const { actions, states: commonStates, nameUnavailable } = messages.common;
const common = { actions, states: commonStates, nameUnavailable };

function openPage(page: ReactElement) {
  render(
    <NextIntlClientProvider locale="en" messages={{ therapist, common, states, errors }} timeZone="UTC">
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

  it("does not suggest enrollment if the profile source failed alongside an empty scope", async () => {
    access.listAccessibleLearners.mockResolvedValue({ learners: [] });
    reads.listCaseload.mockResolvedValueOnce(failure);
    openPage(<Caseload />);
    await screen.findByRole("alert");
    expect(screen.queryByText(therapist.caseload.noAccessBody)).toBeNull();
    retry();
    await screen.findByText(therapist.caseload.noAccessTitle);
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
    ["goals", Goals, therapist.goals.empty],
    ["notes", Notes, therapist.notes.noSessions],
  ] as const)("retries a failed profile read on %s without reloading permissions", async (_, Page, recovered) => {
    reads.listCaseload.mockResolvedValue(failure);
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
    if (Page === Notes) await screen.findByRole("heading", { name: /Sam R\./ });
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
