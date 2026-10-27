// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import AppError from "../error";
import PlatformError from "../platform/error";

let container: HTMLDivElement;
let root: Root;

async function render(ui: ReactElement) {
  const messages = await loadMessages("en");
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages as AbstractIntlMessages}>
        {ui}
      </NextIntlClientProvider>,
    );
  });
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe.each([
  ["app/error.tsx", AppError],
  ["app/platform/error.tsx", PlatformError],
])("%s", (_name, Boundary) => {
  it("renders the heading, focuses it, and shows the digest reference", async () => {
    const error = Object.assign(new Error("boom"), { digest: "abc123" });
    await render(<Boundary error={error} reset={() => undefined} />);
    const heading = container.querySelector("h1");
    expect(heading?.textContent).toBe("Something went wrong on this page");
    expect(document.activeElement).toBe(heading);
    expect(container.textContent).toContain("The page hit an error. Your work on other pages is not affected.");
    expect(container.textContent).toContain("Reference: abc123");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    const back = Array.from(container.querySelectorAll("a")).find((a) => a.textContent === "Back to overview");
    expect(back?.getAttribute("href")).toBe("/platform");
  });

  it("omits the reference line when there is no digest", async () => {
    await render(<Boundary error={new Error("boom")} reset={() => undefined} />);
    expect(container.textContent).not.toContain("Reference:");
  });

  it("calls reset from Try again", async () => {
    const reset = vi.fn();
    await render(<Boundary error={new Error("boom")} reset={reset} />);
    const retry = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Try again");
    await act(async () => retry?.click());
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
