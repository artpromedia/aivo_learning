// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { WelcomeScreen } from "./WelcomeScreen";

vi.mock("@/lib/api", () => ({ recordOnboardingConfirmations: vi.fn() }));
vi.mock("@/lib/api/signupPlan", () => ({ rememberSignupPlan: vi.fn() }));
afterEach(cleanup);

function show(locale: string) {
  const { auth } = JSON.parse(
    readFileSync(resolve(__dirname, "../../../../messages", locale + ".json"), "utf8"),
  );
  render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={{ auth }}>
      <WelcomeScreen maskedEmail={null} />
    </NextIntlClientProvider>,
  );
  return auth.bootstrap.newTab;
}

it("keeps separate, visible controls for the agreement and the guardian attestation", () => {
  show("en");
  const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
  expect(boxes).toHaveLength(2);
  for (const box of boxes) {
    expect(box.classList.contains("border-[color:var(--access-control)]")).toBe(true);
  }
  fireEvent.click(boxes[0]!);
  expect(boxes.map((box) => box.checked)).toEqual([true, false]);
});

it.each(SUPPORTED_LOCALES)("announces each new tab in the %s consent links", (locale) => {
  const warning = show(locale);
  expect(warning).toMatch(/\S/);
  const links = screen.getAllByRole("link") as HTMLAnchorElement[];
  expect(links.map((a) => a.getAttribute("href"))).toEqual(["/legal/terms", "/legal/privacy"]);
  for (const link of links) {
    expect(link.target).toBe("_blank");
    expect(link.relList.contains("noopener")).toBe(true);
    expect(link.textContent).toContain(warning);
  }
});
