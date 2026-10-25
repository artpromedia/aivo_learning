// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../messages/en.json";
import AppError from "../error";

let container: HTMLDivElement;
let root: Root;

async function render(error: Error & { digest?: string }, reset: () => void) {
  await React.act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" messages={en}>
        <AppError error={error} reset={reset} />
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
  React.act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("help-center error boundary", () => {
  it("renders the heading, focuses it, and shows the digest reference", async () => {
    await render(Object.assign(new Error("boom"), { digest: "def456" }), () => undefined);
    const heading = container.querySelector("h1");
    expect(heading?.textContent).toBe("We couldn't load this page");
    expect(document.activeElement).toBe(heading);
    expect(container.textContent).toContain("Please try again. If it keeps happening, you can still contact support.");
    expect(container.textContent).toContain("Reference: def456");
    expect(container.querySelector("main#main")).not.toBeNull();
    const contact = Array.from(container.querySelectorAll("a")).find((a) => a.textContent === "Contact support");
    expect(contact?.getAttribute("href")).toBe("/contact");
  });

  it("omits the reference line when there is no digest", async () => {
    await render(new Error("boom"), () => undefined);
    expect(container.textContent).not.toContain("Reference:");
  });

  it("calls reset from Try again", async () => {
    const reset = vi.fn();
    await render(new Error("boom"), reset);
    const retry = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Try again");
    await React.act(async () => retry?.click());
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
