// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrivilegedVerification, STEP_UP_CALL_TIMEOUT_MS } from "./PrivilegedVerification";

const fixture = vi.hoisted(() => ({
  session: {
    factorVerificationAge: null as [number, number] | null,
    startVerification: vi.fn(),
    attemptSecondFactorVerification: vi.fn(),
    getToken: vi.fn(),
  },
  user: { totpEnabled: true, createTOTP: vi.fn(), verifyTOTP: vi.fn() },
  useReverification: vi.fn(),
  done: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({
  useSession: () => ({ session: fixture.session }),
  useUser: () => ({ user: fixture.user }),
  useReverification: fixture.useReverification,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  vi.resetAllMocks();
  fixture.user.totpEnabled = true;
  fixture.session.factorVerificationAge = null;
});
const challenge = { status: "needs_second_factor", supportedSecondFactors: [{ strategy: "totp" }] };
const proceed = () => fireEvent.click(screen.getByRole("button", { name: "start.continueEmail" }));
async function enterCode() {
  fireEvent.change(await screen.findByLabelText("mfa.inputLabel"), { target: { value: "467829" } });
  proceed();
}

describe("verified administrator step-up", () => {
  it("requests a fresh session after a completed authenticator challenge", async () => {
    fixture.session.startVerification.mockResolvedValue(challenge);
    fixture.session.attemptSecondFactorVerification.mockResolvedValue({ status: "complete" });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await enterCode();
    await waitFor(() => expect(fixture.done).toHaveBeenCalledOnce());
    expect(fixture.session.getToken).toHaveBeenCalledWith({ skipCache: true });
  });
  it("requires a separate verified challenge after authenticator enrollment", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.startVerification
      .mockRejectedValueOnce(new Error("no-enrolled-factor"))
      .mockResolvedValueOnce(challenge);
    fixture.user.createTOTP.mockResolvedValue({ secret: "TEST-FIXTURE" });
    fixture.user.verifyTOTP.mockResolvedValue({ verified: true });
    fixture.session.attemptSecondFactorVerification.mockResolvedValue({ status: "needs_second_factor" });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await screen.findByText("TEST-FIXTURE");
    await enterCode();
    await waitFor(() => expect(screen.queryByText("TEST-FIXTURE")).toBeNull());
    expect(fixture.done).not.toHaveBeenCalled();
    await enterCode();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(fixture.done).not.toHaveBeenCalled();
    expect(fixture.session.getToken).not.toHaveBeenCalled();
  });
  it("continues to authenticator enrollment when startVerification answers complete without an enrolled second factor", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.factorVerificationAge = [0, -1];
    fixture.session.startVerification.mockResolvedValue({
      status: "complete",
      supportedSecondFactors: [],
      session: { factorVerificationAge: [0, -1] },
    });
    fixture.user.createTOTP.mockResolvedValue({ secret: "ENROLL-SECRET-A1" });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    expect(await screen.findByText("ENROLL-SECRET-A1")).toBeTruthy();
    expect(screen.getByLabelText("mfa.inputLabel")).toBeTruthy();
    expect(fixture.user.createTOTP).toHaveBeenCalledOnce();
    expect(fixture.done).not.toHaveBeenCalled();
    expect(fixture.session.getToken).not.toHaveBeenCalled();
  });
  it("releases when startVerification answers complete for an enrolled, freshly verified second factor", async () => {
    fixture.user.totpEnabled = true;
    fixture.session.factorVerificationAge = [0, 0];
    fixture.session.startVerification.mockResolvedValue({
      status: "complete",
      supportedSecondFactors: [{ strategy: "totp" }],
      session: { factorVerificationAge: [0, 0] },
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await waitFor(() => expect(fixture.done).toHaveBeenCalledOnce());
    expect(fixture.session.getToken).toHaveBeenCalledWith({ skipCache: true });
    expect(fixture.user.createTOTP).not.toHaveBeenCalled();
  });
  it("releases when startVerification answers complete with another verified second factor on the session", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.factorVerificationAge = [0, 1];
    fixture.session.startVerification.mockResolvedValue({
      status: "complete",
      secondFactorVerification: { status: "verified" },
      session: { factorVerificationAge: [0, 1] },
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await waitFor(() => expect(fixture.done).toHaveBeenCalledOnce());
    expect(fixture.session.getToken).toHaveBeenCalledWith({ skipCache: true });
    expect(fixture.user.createTOTP).not.toHaveBeenCalled();
  });
  it("exposes busy state and surfaces the error banner when startVerification never settles", async () => {
    vi.useFakeTimers();
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockImplementation(() => new Promise(() => {}));
    render(<PrivilegedVerification onVerified={fixture.done} />);
    const button = screen.getByRole("button", { name: "start.continueEmail" }) as HTMLButtonElement;
    fireEvent.click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.disabled).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_UP_CALL_TIMEOUT_MS);
    });

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.disabled).toBe(false);
    expect(fixture.user.createTOTP).not.toHaveBeenCalled();
    expect(fixture.done).not.toHaveBeenCalled();
  });
  it("surfaces the error banner and clears busy when createTOTP never settles", async () => {
    vi.useFakeTimers();
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockResolvedValue({ status: "complete", supportedSecondFactors: [] });
    fixture.user.createTOTP.mockImplementation(() => new Promise(() => {}));
    render(<PrivilegedVerification onVerified={fixture.done} />);
    const button = screen.getByRole("button", { name: "start.continueEmail" }) as HTMLButtonElement;
    fireEvent.click(button);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_UP_CALL_TIMEOUT_MS);
    });

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.disabled).toBe(false);
    expect(fixture.done).not.toHaveBeenCalled();
  });
  it("handles session_reverification_required on createTOTP inside the form without useReverification", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockResolvedValue({ status: "complete", supportedSecondFactors: [] });
    fixture.user.createTOTP.mockRejectedValue({
      errors: [{ code: "session_reverification_required" }],
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("mfa.reverificationRequired");
    expect(document.activeElement?.contains(alert)).toBe(true);
    expect(fixture.useReverification).not.toHaveBeenCalled();
    expect(fixture.done).not.toHaveBeenCalled();
  });
  it("handles session_reverification_required on verifyTOTP inside the form", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockResolvedValue({ status: "complete", supportedSecondFactors: [] });
    fixture.user.createTOTP.mockResolvedValue({ secret: "ENROLL-SECRET-A4" });
    fixture.user.verifyTOTP.mockRejectedValue({
      errors: [{ code: "session_reverification_required" }],
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await screen.findByText("ENROLL-SECRET-A4");
    await enterCode();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("mfa.reverificationRequired");
    expect(document.activeElement?.contains(alert)).toBe(true);
    expect(fixture.useReverification).not.toHaveBeenCalled();
    expect(fixture.done).not.toHaveBeenCalled();
  });
  it("shows enrollment-unavailable copy and moves focus to the banner when TOTP setup is disabled", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockResolvedValue({ status: "complete", supportedSecondFactors: [] });
    fixture.user.createTOTP.mockRejectedValue({
      errors: [{ code: "feature_not_enabled" }],
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("mfa.enrollmentUnavailable");
    expect(document.activeElement?.contains(alert)).toBe(true);
    expect(fixture.done).not.toHaveBeenCalled();
  });
  it("shows enrollment-unavailable copy when createTOTP returns no setup secret", async () => {
    fixture.user.totpEnabled = false;
    fixture.session.startVerification.mockResolvedValue({ status: "complete", supportedSecondFactors: [] });
    fixture.user.createTOTP.mockResolvedValue({ secret: "" });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("mfa.enrollmentUnavailable");
    expect(document.activeElement?.contains(alert)).toBe(true);
  });
  it("shows code-not-accepted copy and moves focus to the banner when an authenticator code is rejected", async () => {
    fixture.session.startVerification.mockResolvedValue(challenge);
    fixture.session.attemptSecondFactorVerification.mockRejectedValue({
      errors: [{ code: "form_code_incorrect" }],
    });
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    await enterCode();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("mfa.incorrect");
    expect(document.activeElement?.contains(alert)).toBe(true);
    expect(screen.getByLabelText("mfa.inputLabel").getAttribute("aria-invalid")).toBe("true");
  });
  it("keeps generic access.service copy for unknown failures and focuses the banner", async () => {
    fixture.session.startVerification.mockRejectedValue(new Error("network-down"));
    render(<PrivilegedVerification onVerified={fixture.done} />);
    proceed();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("access.service");
    expect(document.activeElement?.contains(alert)).toBe(true);
  });
  it("focuses the announced error banner on mount when verificationRejected is true", () => {
    render(<PrivilegedVerification onVerified={fixture.done} verificationRejected />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("access.service");
    expect(document.activeElement?.contains(alert)).toBe(true);
  });
});
