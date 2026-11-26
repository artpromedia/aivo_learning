// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrivilegedVerification } from "./PrivilegedVerification";

const fixture = vi.hoisted(() => ({
  session: { startVerification: vi.fn(), attemptSecondFactorVerification: vi.fn(), getToken: vi.fn() },
  user: { totpEnabled: true, createTOTP: vi.fn(), verifyTOTP: vi.fn() },
  done: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({
  useSession: () => ({ session: fixture.session }),
  useUser: () => ({ user: fixture.user }),
  useReverification: (action: unknown) => action,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  fixture.user.totpEnabled = true;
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
});
