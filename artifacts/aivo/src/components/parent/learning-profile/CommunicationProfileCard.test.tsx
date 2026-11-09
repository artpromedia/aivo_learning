// @vitest-environment jsdom
/**
 * CommunicationProfileCard — Speech is never academic (D01 16 / 1b):
 *   • with no measured profile it renders the typed PENDING body chosen by
 *     coverage (deferred names the AAC next step) — never simulated data;
 *   • a measured profile renders dimensions + access mode and no grade/score
 *     field (the type carries none);
 *   • no coverage state ever renders as a grade.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import { communicationProfileFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { CommunicationProfileCard } from "./CommunicationProfileCard";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("CommunicationProfileCard — pending", () => {
  it("deferred: names the deferred body and the AAC next step, never a score", async () => {
    r = await renderWithIntl(<CommunicationProfileCard profile={null} coverage="deferred" learnerName="Sam" />);
    const text = r.container.textContent ?? "";
    expect(r.container.querySelector('[data-speech-state="deferred"]')).not.toBeNull();
    expect(text).toContain("Deferred — audio unsupported on this device");
    expect(text).toContain("What happens next:");
    expect(text).toContain("picture-based");
    expect(r.intlErrors).toEqual([]);
  });

  it("not started: renders the not-started body", async () => {
    r = await renderWithIntl(<CommunicationProfileCard profile={null} coverage="not_started" learnerName="Sam" />);
    expect(r.container.querySelector('[data-speech-state="not_started"]')).not.toBeNull();
    expect(r.container.textContent).toContain("Not started yet");
  });

  it("unsupported: renders the no-reviewed-tasks body", async () => {
    r = await renderWithIntl(<CommunicationProfileCard profile={null} coverage="unsupported" learnerName="Sam" />);
    expect(r.container.querySelector('[data-speech-state="unsupported"]')).not.toBeNull();
    expect(r.container.textContent).toContain("No reviewed tasks yet");
  });
});

describe("CommunicationProfileCard — measured", () => {
  it("renders dimensions and the access mode, with no grade/score field", async () => {
    r = await renderWithIntl(
      <CommunicationProfileCard profile={communicationProfileFixture} coverage="provisional" learnerName="Sam" />,
    );
    const text = r.container.textContent ?? "";
    expect(r.container.querySelector('[data-speech-state="measured"]')).not.toBeNull();
    expect(text).toContain("Understanding language"); // receptive dimension label
    expect(text).toContain("Access mode");
    expect(text).toContain("speech_with_aac_backup");
    // The badge states the honest fact: no grade equivalent. The fixture
    // declares no `gradeEquivalent`, so no grade VALUE ("Grade 4", "4.2") shows.
    expect(text).toContain("no grade equivalent");
    expect(text).not.toMatch(/Grade\s?\d|\bGrade [A-Z]\b/);
    expect(r.intlErrors).toEqual([]);
  });
});
