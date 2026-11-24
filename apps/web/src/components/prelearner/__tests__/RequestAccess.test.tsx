// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PreparationWorkspace } from "../PreparationWorkspace";
vi.mock("@/components/brand/AivoLogo", () => ({
  AivoLogo: () => <img alt="Aivo Learning" />,
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("keeps a private request neutral and carries precisely that link through sign-in and account creation", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const token = "a".repeat(43);
  render(
    <PreparationWorkspace entry={{ kind: "link", token }} principal={null} />,
  );
  expect(
    screen.getByRole("heading", { name: "You have an assessment request" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open private request" }));
  for (const [text, path] of [
    ["Sign in", "/signin"],
    ["Create and verify account", "/signup"],
  ]) {
    const link = screen.getByRole("link", { name: text });
    expect(link.getAttribute("href")).toBe(
      path + "?returnTo=" + encodeURIComponent("/assessment-request/" + token),
    );
  }
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Back to message" }));
  expect(
    screen.getByRole("heading", { name: "You have an assessment request" }),
  ).toBeTruthy();
});
