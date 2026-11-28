// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FacilitatorWorkspace } from "../FacilitatorWorkspace";

vi.mock("@/components/brand/AivoLogo", () => ({
  AivoLogo: () => <span data-testid="aivo-logo">AIVO</span>,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("CMP10 FacilitatorWorkspace", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("renders official Aivo logo, cohort roster from family-svc, and submits audited session check-in", async () => {
    const workspacePayload = {
      orgName: "Horizon Learning Foundation",
      facilitatorName: "Samira Patel",
      cohorts: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          name: "After-School Discovery Fall 2026",
          siteLabel: "Eastside Community Lab",
          status: "active",
        },
      ],
      summary: {
        assignedLearners: 1,
        checkinsThisWeek: 3,
        learnersNeedingCalmSupport: 0,
      },
      roster: [
        {
          learnerId: "00000000-0000-4000-8000-000000000101",
          displayName: "Leo R.",
          gradeBand: "K–5",
          gradeLevel: "2",
          cohortId: "00000000-0000-4000-8000-000000000001",
          cohortName: "After-School Discovery Fall 2026",
          approvedSupportCue: "Read-aloud + visual timer",
          weeklyCheckins: 3,
          needsCalmSupport: false,
          lastCheckinAt: "2026-11-26T18:00:00.000Z",
        },
      ],
      recentCheckins: [],
    };

    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => workspacePayload })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ checkin: { id: "c1" } }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...workspacePayload,
          summary: { ...workspacePayload.summary, checkinsThisWeek: 4 },
        }),
      });

    render(<FacilitatorWorkspace initialName="Samira" />);

    expect(screen.getByTestId("aivo-logo")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Leo R.")).toBeTruthy());
    expect(screen.getByText("Read-aloud + visual timer")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    fireEvent.change(screen.getByPlaceholderText(/Completed 20 min/), {
      target: { value: "Focused reading session" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Audited Check-In" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/family/api/family/facilitator/checkins",
        expect.objectContaining({ method: "POST" }),
      ),
    );
  });
});
