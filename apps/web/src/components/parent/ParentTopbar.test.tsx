/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { ReactNode } from "react";
import en from "../../../messages/en.json";
import type { User } from "@/lib/contracts/types";
import { ParentTopbar } from "./ParentTopbar";

vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({ status: "success", data: [] }),
}));

vi.mock("./ParentLearnerContext", () => ({
  useParentLearners: () => ({
    learners: [],
    activeLearner: undefined,
    setActiveLearnerId: vi.fn(),
  }),
}));

vi.mock("@/components/auth/SignOutForm", () => ({
  SignOutForm: () => null,
}));

vi.mock("@/components/i18n/LanguageSwitcher", () => ({
  LanguageSwitcher: () => null,
}));

vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: ({
      children,
      href,
    }: {
      children: ReactNode;
      href: string;
    }) => React.createElement("a", { href }, children),
  };
});

const messages = en as unknown as AbstractIntlMessages;
const user = {
  id: "parent-1",
  name: "Parent One",
  initials: "P",
  email: "parent@example.test",
} as User;

describe("ParentTopbar narrow sensory settings", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    delete document.documentElement.dataset.sensory;
  });

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.sensory;
  });

  it("exposes sensory modes in the profile menu and applies the selected mode", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ParentTopbar user={user} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: user.name }));
    const menu = screen.getByRole("menu");
    const sensoryMode = en.parent.shell.sensoryMode;

    expect(within(menu).getByText(sensoryMode)).toBeTruthy();
    expect(
      within(menu).getByRole("menuitemradio", { name: en.parent.shell.sensoryOptions.focus }),
    ).toBeTruthy();
    expect(
      within(menu).getByText(sensoryMode).parentElement?.className,
    ).toContain("min-[360px]:hidden");

    fireEvent.click(
      within(menu).getByRole("menuitemradio", { name: en.parent.shell.sensoryOptions.focus }),
    );

    expect(document.documentElement.dataset.sensory).toBe("focus");
    expect(localStorage.getItem("aivo_sensory")).toBe("focus");
  });
});
