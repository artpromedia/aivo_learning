// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessSecurity } from "./AccessSecurity";

const fixture = vi.hoisted(() => ({
  request: vi.fn(),
  user: { getSessions: vi.fn(), updatePassword: vi.fn(), passwordEnabled: false },
  tx: (key: string) => key,
}));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: fixture.user }),
  useAuth: () => ({ sessionId: "this-session" }),
  useReverification: (operation: unknown) => operation,
}));
vi.mock("next-intl", () => ({ useTranslations: () => fixture.tx }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
const ok = (data: unknown) => ({ ok: true, json: async () => data });

beforeEach(() => {
  fixture.request.mockReset();
  fixture.user.getSessions.mockReset().mockResolvedValue([]);
  vi.stubGlobal("fetch", fixture.request);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function startChallenge() {
  fixture.request.mockResolvedValueOnce(ok({ available: true, phone: null }))
    .mockResolvedValueOnce(ok({ challengeId: "sample-challenge" }));
  render(<AccessSecurity />);
  fireEvent.change(await screen.findByLabelText("access.phoneNumber"), { target: { value: "+12025550108" } });
  fireEvent.click(screen.getByRole("button", { name: "access.sendVerification" }));
  const code = await screen.findByLabelText("security.codeLabel");
  fireEvent.change(code, { target: { value: "482611" } });
}

describe("signed-in recovery contact", () => {
  it("requires confirmation before showing the verified number or removing it", async () => {
    await startChallenge();
    expect(screen.queryByText("access.phoneVerified")).toBeNull();
    fixture.request.mockResolvedValueOnce(ok({ phone: { ending: "0108" } }));
    fireEvent.click(screen.getByRole("button", { name: "access.verify" }));
    expect(await screen.findByText("access.phoneVerified")).toBeTruthy();
    const [url, options] = fixture.request.mock.calls[2];
    expect(url).toBe("/api/account/recovery-contact/phone/confirm");
    expect(JSON.parse(options.body)).toEqual({ challengeId: "sample-challenge", code: "482611" });
    fireEvent.click(screen.getByRole("button", { name: "access.removePhone" }));
    expect(fixture.request).toHaveBeenCalledTimes(3);
    fixture.request.mockResolvedValueOnce(ok({}));
    fireEvent.click(screen.getByRole("button", { name: "access.confirmRemoval" }));
    expect(await screen.findByText("access.phoneRemoved")).toBeTruthy();
    expect(fixture.request.mock.calls[3][1].method).toBe("DELETE");
    expect(screen.queryByText(/0108/)).toBeNull();
  });

  it("does not mark the phone verified when the proof fails", async () => {
    await startChallenge();
    fixture.request.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    fireEvent.click(screen.getByRole("button", { name: "access.verify" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("access.service"));
    expect(screen.queryByText("access.phoneVerified")).toBeNull();
    expect(screen.getByLabelText("security.codeLabel")).toBeTruthy();
  });

  it("keeps phone enrollment off the page when the policy disables it", async () => {
    fixture.request.mockResolvedValueOnce(ok({ available: false, phone: null }));
    render(<AccessSecurity />);
    await waitFor(() => expect(fixture.request).toHaveBeenCalledOnce());
    expect(screen.queryByRole("button", { name: "access.sendVerification" })).toBeNull();
  });
});
