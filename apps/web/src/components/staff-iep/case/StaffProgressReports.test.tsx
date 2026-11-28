// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { StaffProgressReports } from "./StaffProgressReports";

const planId = "plan-1";
const learnerId = "learner-1";
const goal = { id: "goal-1", statement: "Read an adapted passage aloud", domain: "reading", progress: null };
const narrative = "The team reviewed three recent samples.";
const draft = {
  id: "report-1",
  planId,
  learnerId,
  reportingPeriodLabel: "Fall report",
  goals: [{ goalId: goal.id, narrative }],
  contentHash: "report-hash",
  releasedAt: null,
};

function renderReports() {
  const { actions, states } = messages.common;
  render(
    <NextIntlClientProvider locale="en" messages={{ staffIep: { case: { reports: messages.staffIep.case.reports } }, common: { actions, states } }}>
      <StaffProgressReports planId={planId} learnerId={learnerId} goals={[goal]} />
    </NextIntlClientProvider>,
  );
}

async function fillAndSubmitDraft() {
  const submit = await screen.findByRole("button", { name: "Save report draft" });
  fireEvent.change(screen.getByLabelText("Reporting period"), { target: { value: "Fall report" } });
  fireEvent.change(screen.getByLabelText("Period start date"), { target: { value: "2026-10-01" } });
  fireEvent.change(screen.getByLabelText("Period end date"), { target: { value: "2026-10-31" } });
  fireEvent.change(screen.getByLabelText(`Progress note for ${goal.statement}`), { target: { value: narrative } });
  fireEvent.click(submit);
}

describe("StaffProgressReports", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("saves a canonical draft, previews the goal and note, then releases the exact saved report", async () => {
    const released = { ...draft, releasedAt: "2026-11-01T15:00:00.000Z" };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(draft, { status: 201 }))
      .mockResolvedValueOnce(Response.json([draft]))
      .mockResolvedValueOnce(Response.json(released))
      .mockResolvedValueOnce(Response.json([released]));
    vi.stubGlobal("fetch", fetch);

    renderReports();
    await fillAndSubmitDraft();
    const row = within(await screen.findByRole("listitem"));
    expect(row.getByText(goal.statement)).toBeTruthy();
    expect(row.getByText(narrative)).toBeTruthy();
    const [draftPath, draftRequest] = fetch.mock.calls[1]!;
    expect(draftPath).toBe("/api/iep-canonical/plans/plan-1/progress-reports");
    expect(draftRequest.method).toBe("POST");
    expect(JSON.parse(draftRequest.body)).toEqual({
      reportingPeriod: { start: "2026-10-01", end: "2026-10-31", label: "Fall report" },
      goals: [{ goalId: "goal-1", narrative }],
      language: "en",
    });

    fireEvent.click(row.getByRole("button", { name: "Release to family" }));
    expect(await screen.findByText("Report released to the family.")).toBeTruthy();
    expect(await row.findByText("Released", { exact: true })).toBeTruthy();
    const [releasePath, releaseRequest] = fetch.mock.calls[3]!;
    expect(releasePath).toBe("/api/iep-canonical/progress-reports/report-1/release");
    expect(releaseRequest).toMatchObject({ method: "POST", headers: { "x-idempotency-key": "pr-release-report-1" } });
    expect(JSON.parse(releaseRequest.body)).toEqual({ deliveryMethod: "portal" });
    expect(row.queryByRole("button", { name: "Release to family" })).toBeNull();
  });

  it("preserves the note and exposes the missing canonical snapshot when draft creation fails", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ code: "missing_snapshot" }, { status: 400 })));
    renderReports();
    await fillAndSubmitDraft();
    expect((await screen.findByRole("alert")).textContent).toContain("A selected goal is missing a progress snapshot.");
    expect((screen.getByLabelText(`Progress note for ${goal.statement}`) as HTMLTextAreaElement).value).toBe(narrative);
    expect(screen.queryByText("Report draft saved.")).toBeNull();
  });
});
