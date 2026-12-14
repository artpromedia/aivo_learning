// @vitest-environment jsdom
/**
 * D18 T13 (SD-9): DeniedState renders honest copy naming who grants access,
 * moves focus to the heading on mount, and provides a >= 44px link back.
 */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DeniedState } from "../DeniedState";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("D18 T13 (SD-9) — DeniedState focuses heading on mount", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("renders honest denied copy naming who grants access and focuses the heading", () => {
    act(() => {
      root.render(
        <DeniedState
          title="Access denied"
          subtitle="You do not have permission for this area."
          body="Your platform role does not include the permission required for this resource. If you believe this is an error, contact platform security with the resource and your role."
          backLabel="Back to overview"
        />,
      );
    });

    const heading = container.querySelector<HTMLHeadingElement>("h1");
    expect(heading).toBeTruthy();
    expect(heading?.textContent).toBe("Access denied");
    expect(heading?.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(heading);
    expect(container.textContent).toContain("contact platform security");

    const backLink = container.querySelector<HTMLAnchorElement>('a[href="/platform"]');
    expect(backLink).toBeTruthy();
    expect(backLink?.textContent).toContain("Back to overview");
  });
});
