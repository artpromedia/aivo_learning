// @vitest-environment jsdom
/**
 * VersionBanner — 01-information-architecture.md mandatory chrome:
 * CURRENT ACTIVE (purple), DRAFT AMENDMENT (amber + watermark), HISTORICAL
 * (gray, always names its successor). A draft never renders active-plan
 * chrome, and every state is announced in TEXT (role="status").
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { VersionBanner } from "./VersionBanner";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const text = () => container!.textContent ?? "";

describe("VersionBanner", () => {
  it("active renders CURRENT ACTIVE with role=status and no draft/historical wording", () => {
    render(<VersionBanner state="active" versionNumber={4} />);
    const el = container!.querySelector("[role='status']");
    expect(el).not.toBeNull();
    expect(text()).toContain("CURRENT ACTIVE");
    expect(text()).toContain("Version 4");
    expect(text()).not.toContain("DRAFT");
    expect(text()).not.toContain("HISTORICAL");
  });

  it("draft renders DRAFT AMENDMENT and states it has no legal effect yet — never active chrome", () => {
    render(<VersionBanner state="draft" versionNumber={5} />);
    expect(text()).toContain("DRAFT AMENDMENT");
    expect(text()).toMatch(/not yet part of the legal record/i);
    expect(text()).not.toContain("CURRENT ACTIVE");
  });

  it("historical always names its successor when one is known", () => {
    render(<VersionBanner state="historical" versionNumber={2} supersededByVersionNumber={3} />);
    expect(text()).toContain("HISTORICAL");
    expect(text()).toContain("Superseded by Version 3");
  });

  it("historical states the successor is unavailable rather than omitting the fact honestly", () => {
    render(<VersionBanner state="historical" versionNumber={2} supersededByVersionNumber={null} />);
    expect(text()).toMatch(/successor version is unavailable/i);
  });

  it("superseded is treated the same as historical (names successor, gray chrome)", () => {
    render(<VersionBanner state="superseded" versionNumber={6} supersededByVersionNumber={7} />);
    expect(text()).toContain("SUPERSEDED");
    expect(text()).toContain("Superseded by Version 7");
  });

  it("scheduled renders SCHEDULED and states it is not yet in force — never CURRENT ACTIVE", () => {
    render(<VersionBanner state="scheduled" versionNumber={5} effectiveStart="2099-02-01" effectiveEnd="2099-12-31" />);
    expect(text()).toContain("SCHEDULED");
    expect(text()).toContain("Version 5");
    expect(text()).toContain("2099-02-01");
    expect(text()).toMatch(/not yet in force/i);
    expect(text()).not.toContain("CURRENT ACTIVE");
  });

  it("an active version with a future effectiveStart renders SCHEDULED instead of CURRENT ACTIVE", () => {
    render(<VersionBanner state="active" versionNumber={6} effectiveStart="2099-05-01" />);
    expect(text()).toContain("SCHEDULED");
    expect(text()).not.toContain("CURRENT ACTIVE");
  });

  it("lapsed renders LAPSED and names the ended effective period — never CURRENT ACTIVE", () => {
    render(<VersionBanner state="lapsed" versionNumber={3} effectiveStart="2024-09-01" effectiveEnd="2025-09-01" />);
    expect(text()).toContain("LAPSED");
    expect(text()).toContain("2025-09-01");
    expect(text()).not.toContain("CURRENT ACTIVE");
  });
});
