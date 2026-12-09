// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ForgotForm } from "../ForgotForm";
import { ResetPasswordView } from "../ResetPasswordView";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const request = vi.fn();
beforeEach(() => { vi.stubGlobal("fetch", request); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

function submitReset() {
  for (const id of ["rp-pw", "rp-confirm"]) {
    fireEvent.change(document.getElementById(id)!, { target: { value: "Cedar!Orbit47Moon" } });
  }
  fireEvent.submit(document.querySelector("form")!);
}

for (const body of [{}, { ok: false }, { status: "error" }]) {
  it("keeps a failed email request retryable for " + JSON.stringify(body), async () => {
    request.mockResolvedValueOnce(Response.json(body)).mockResolvedValueOnce(Response.json({ ok: true }));
    render(<ForgotForm />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "a@example.test" } });
    fireEvent.submit(document.querySelector("form")!);
    await screen.findByRole("alert");
    fireEvent.submit(document.querySelector("form")!);
    expect((await screen.findByRole("status")).textContent).toContain("sentTitle");
  });
  it("does not confirm a password update for " + JSON.stringify(body), async () => {
    request.mockResolvedValueOnce(Response.json(body));
    render(<ResetPasswordView token="first" />);
    submitReset();
    await screen.findByRole("alert");
    expect(screen.queryByText("successTitle")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
}

it("renders a localized retry for a structured gateway outage", async () => {
  request.mockResolvedValueOnce(Response.json({ error: { code: "IDENTITY_UNREACHABLE", message: "internal detail" } }, { status: 502 }));
  render(<ResetPasswordView token="first" />);
  submitReset();
  expect((await screen.findByRole("alert")).textContent).toBe("error");
  expect(document.body.textContent).not.toContain("internal detail");
});

it("discards the previous link's password and ignores its late receipt", async () => {
  let send!: (v: Response) => void;
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { send = resolve; }));
  const ui = render(<ResetPasswordView token="first" />);
  submitReset();
  fireEvent.submit(document.querySelector("form")!);
  expect(request).toHaveBeenCalledTimes(1);
  ui.rerender(<ResetPasswordView token="second" />);
  expect((document.getElementById("rp-pw") as HTMLInputElement).value).toBe("");
  await act(async () => { send(Response.json({ ok: true })); });
  expect(screen.queryByText("successTitle")).toBeNull();
  expect(push).not.toHaveBeenCalled();
});

it("cancels automatic sign-in navigation on leaving the success screen", async () => {
  vi.useFakeTimers();
  request.mockResolvedValueOnce(Response.json({ ok: true }));
  const ui = render(<ResetPasswordView token="first" />);
  await act(async () => { submitReset(); });
  expect(screen.getByText("successTitle")).toBeTruthy();
  ui.unmount();
  vi.advanceTimersByTime(2000);
  expect(push).not.toHaveBeenCalled();
});
