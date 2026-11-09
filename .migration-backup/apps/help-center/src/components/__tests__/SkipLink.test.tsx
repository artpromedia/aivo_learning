// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { SkipLink } from "../SkipLink";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <>
        <SkipLink label="Skip to content" />
        <header><button type="button">Menu</button></header>
        <main id="main" tabIndex={-1}>Body</main>
      </>,
    ),
  );
  return host;
}

describe("help-center SkipLink", () => {
  it("is the first focusable element and targets main#main", () => {
    const el = mount();
    const first = el.querySelector<HTMLElement>("a[href], button, input, [tabindex]:not([tabindex='-1'])");
    expect(first?.textContent).toBe("Skip to content");
    expect(first?.getAttribute("href")).toBe("#main");
    first!.focus();
    expect(document.activeElement).toBe(first);
  });

  it("its target can take programmatic focus (what the browser does on Enter)", () => {
    const el = mount();
    const main = el.querySelector<HTMLElement>("main#main")!;
    expect(main.tabIndex).toBe(-1);
    main.focus();
    expect(document.activeElement).toBe(main);
  });
});
