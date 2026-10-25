// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../../messages/en.json";

const enMessages = en as unknown as AbstractIntlMessages;
import { ErrorState } from "../ErrorState";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(ui: React.ReactElement) {
  act(() =>
    root.render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        {ui}
      </NextIntlClientProvider>,
    ),
  );
}

describe("ErrorState connection copy (F02)", () => {
  it("REQUEST_TIMEOUT shows timeout copy, focuses the heading, and offers Try again first", () => {
    render(<ErrorState code="REQUEST_TIMEOUT" onRetry={() => {}} />);
    const heading = host.querySelector("h3")!;
    expect(heading.textContent).toBe("This is taking too long");
    expect(host.textContent).toContain("Check your connection, then try again.");
    expect(document.activeElement).toBe(heading);
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.querySelector("button")?.textContent).toContain("Try again");
  });

  it("SERVICE_UNREACHABLE shows unreachable copy", () => {
    render(<ErrorState code="SERVICE_UNREACHABLE" onRetry={() => {}} />);
    expect(host.querySelector("h3")?.textContent).toBe("We can't reach AIVO right now");
    expect(host.textContent).toContain("Check your connection, then try again.");
  });

  it("the learner variant uses calmer copy", () => {
    render(<ErrorState code="REQUEST_TIMEOUT" variant="learner" onRetry={() => {}} />);
    expect(host.querySelector("h3")?.textContent).toBe("Let's try that again");
    expect(host.textContent).toContain("The internet is slow right now.");
  });

  it("a view's own title and body still win, and other codes keep the generic copy without stealing focus", () => {
    render(<ErrorState code="REQUEST_TIMEOUT" title="Custom" body="Own body" />);
    expect(host.querySelector("h3")?.textContent).toBe("Custom");
    act(() => root.render(<NextIntlClientProvider locale="en" messages={enMessages}><ErrorState code="SVC_400" /></NextIntlClientProvider>));
    expect(host.querySelector("h3")?.textContent).toBe(en.common.states.errorTitle);
  });
});
