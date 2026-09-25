// @vitest-environment jsdom
/**
 * SELProfileCard — described, never scored (D01 16 / 1b):
 *   • with no profile it renders the typed PENDING body chosen by coverage;
 *   • a measured profile shows strengths, skills and supports, with a skill
 *     that has no description reading "Not yet described";
 *   • a conflict keeps BOTH reports side by side — never averaged;
 *   • no numeric SEL field exists by type, so none renders.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import { selProfileFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { SELProfileCard } from "./SELProfileCard";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("SELProfileCard — pending", () => {
  it("not started: renders the not-started body", async () => {
    r = await renderWithIntl(<SELProfileCard profile={null} coverage="not_started" />);
    expect(r.container.querySelector('[data-sel-state="not_started"]')).not.toBeNull();
    expect(r.container.textContent).toContain("Not started yet");
    expect(r.intlErrors).toEqual([]);
  });

  it("provisional (learner tasks, no adult observation): asks for more evidence", async () => {
    r = await renderWithIntl(<SELProfileCard profile={null} coverage="provisional" />);
    expect(r.container.querySelector('[data-sel-state="provisional"]')).not.toBeNull();
    expect(r.container.textContent).toContain("More evidence needed");
  });
});

describe("SELProfileCard — measured", () => {
  it("renders strengths, skills and supports, and 'not yet described' for an undescribed skill", async () => {
    r = await renderWithIntl(<SELProfileCard profile={selProfileFixture} coverage="sufficient" />);
    const text = r.container.textContent ?? "";
    expect(r.container.querySelector('[data-sel-state="described"]')).not.toBeNull();
    expect(text).toContain("Names feelings with a visual scale"); // strength
    expect(text).toContain("Emotional awareness"); // skill label
    expect(text).toContain("Not yet described"); // social_interaction has no description
    expect(text).toContain("Movement break every 15 minutes"); // support
    expect(r.intlErrors).toEqual([]);
  });

  it("a conflict keeps BOTH reports side by side, never averaged", async () => {
    r = await renderWithIntl(<SELProfileCard profile={selProfileFixture} coverage="sufficient" />);
    const text = r.container.textContent ?? "";
    expect(text).toContain("both kept, never averaged");
    // The regulation skill's two conflicting descriptions are both present.
    expect(text).toContain("Takes a break after an adult prompt");
    expect(text).toContain("Asks for a break independently");
  });
});
