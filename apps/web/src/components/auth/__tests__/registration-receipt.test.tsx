// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SignupForm } from "../SignupForm";
import { VerifyEmailView } from "../VerifyEmailView";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: { email?: string }) => values?.email ? key + " " + values.email : key,
}));

const email = "alex+family@example.test";
const returnTo = "/invite/opaque%2Btoken?source=parent&mode=review";
const signIn = "/signin?returnTo=" + encodeURIComponent(returnTo);
const request = vi.fn();
beforeEach(() => { vi.stubGlobal("fetch", request); });
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function submit() {
  for (const [id, value] of [["name", "Alex Smith"], ["email", email], ["password", "Quality!8Cedar-River8"]]) {
    fireEvent.change(document.getElementById("su-" + id)!, { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "create" }));
}

describe("registration receipts", () => {
  it("keeps an invitation for either existing-account sign-in or the check-email receipt", async () => {
    request.mockResolvedValueOnce(Response.json({ status: "success", data: { next: "check_email" } }));
    render(<SignupForm plan="pro" returnTo={returnTo} />);
    expect(screen.getByRole("link", { name: "signin" }).getAttribute("href")).toBe(signIn);
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith(
      "/verify-email?email=" + encodeURIComponent(email) + "&returnTo=" + encodeURIComponent(returnTo),
    ));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe("/api/auth/register");
  });

  it("keeps the parent plan through sign-in without an explicit destination", async () => {
    request.mockResolvedValueOnce(Response.json({ status: "success", data: { next: "check_email" } }));
    render(<SignupForm plan="pro" />);
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    const destination = new URL(push.mock.calls[0][0], "https://example.test").searchParams.get("returnTo");
    expect(destination).toBe("/onboarding/learner/new?plan=pro");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/signin?returnTo=" + encodeURIComponent(destination!));
  });

  it("does not advance on a malformed success response", async () => {
    request.mockResolvedValueOnce(Response.json({ status: "success", data: {} }));
    render(<SignupForm />);
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("error");
    expect(push).not.toHaveBeenCalled();
  });

  it("announces a retryable resend failure and one neutral acknowledgment", async () => {
    request.mockResolvedValueOnce(Response.json({ error: "private" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    render(<VerifyEmailView token={null} email={email} returnTo={returnTo} />);
    expect(screen.getByRole("status").textContent).toContain(email);
    expect(screen.getByRole("link").getAttribute("href")).toBe(signIn);
    fireEvent.click(screen.getByRole("button", { name: "resend" }));
    expect((await screen.findByRole("alert")).textContent).toBe("resendFailed");
    fireEvent.click(screen.getByRole("button", { name: "resend" }));
    await screen.findByText("resent");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelectorAll("[aria-live] [aria-live]").length).toBe(0);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("redeems a single-use token only once under StrictMode and signs in explicitly", async () => {
    request.mockImplementation(async () => Response.json({ ok: true }));
    render(<StrictMode><VerifyEmailView token="verified-token" email={null} returnTo={returnTo} /></StrictMode>);
    expect((await screen.findByRole("link", { name: "signinCta" })).getAttribute("href")).toBe(signIn);
    expect(request).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("does not report verification without an affirmative acknowledgment", async () => {
    request.mockResolvedValueOnce(Response.json({ ok: false }));
    render(<VerifyEmailView token="invalid" email={null} />);
    await screen.findByRole("heading", { name: "errorTitle" });
    expect(screen.queryByText("successTitle")).toBeNull();
  });

  it("handles a structured outage without displaying private diagnostics", async () => {
    request.mockResolvedValueOnce(Response.json({ error: { message: "internal detail" } }, { status: 503 }));
    render(<VerifyEmailView token="unavailable" email={email} />);
    expect((await screen.findByRole("alert")).textContent).toBe("network");
    expect(document.body.textContent).not.toContain("internal detail");
  });

  it.each(["//other.test", "/\\other.test", "/\n/other.test"])("drops an unsafe destination %j", (unsafe) => {
    render(<VerifyEmailView token={null} email={email} returnTo={unsafe} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/signin");
  });
});
