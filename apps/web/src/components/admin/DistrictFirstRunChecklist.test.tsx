// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DistrictFirstRunChecklist } from "./DistrictFirstRunChecklist";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DistrictFirstRunChecklist (J2.5)", () => {
  it("loads /api/bff/identity/api/district/setup, shows all 7 first-run items, and completes setup via PATCH", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            district: { id: "d-1", name: "Oakridge Unified" },
            setupComplete: false,
            canComplete: true,
            counts: { schools: 2, staff: 4, learners: 30, pendingInvites: 1 },
            checklist: {
              schools: true,
              staff: true,
              branding: true,
              sso: false,
              rostering: true,
              dataAgreement: false,
              seats: true,
              learnerCredentials: true,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, setupComplete: true }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            district: { id: "d-1", name: "Oakridge Unified" },
            setupComplete: true,
            canComplete: true,
            counts: { schools: 2, staff: 4, learners: 30, pendingInvites: 1 },
            checklist: {
              schools: true,
              staff: true,
              branding: true,
              sso: false,
              rostering: true,
              dataAgreement: false,
              seats: true,
              learnerCredentials: true,
            },
          }),
          { status: 200 },
        ),
      );

    render(<DistrictFirstRunChecklist />);

    expect(await screen.findByTestId("district-first-run-checklist")).toBeTruthy();
    expect(screen.getByText(/Oakridge Unified/)).toBeTruthy();
    expect(screen.getByText("Single Sign-On (SAML / OIDC)")).toBeTruthy();
    expect(screen.queryByText(/Clever|ClassLink/i)).toBeNull();
    expect(screen.getByText(/Class & SIS Rostering/)).toBeTruthy();
    expect(screen.getByText(/Data Privacy Agreement/)).toBeTruthy();
    expect(screen.getByText(/Learner Sign-In/)).toBeTruthy();

    fireEvent.click(screen.getByTestId("district-complete-setup-button"));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/bff/identity/api/district/settings/complete",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    await waitFor(() => expect(screen.queryByTestId("district-first-run-checklist")).toBeNull());
  });
});
