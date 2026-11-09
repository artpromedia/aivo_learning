import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";

// next-intl without a provider: stub the hooks so the component renders the
// resolved EN catalog strings exactly as a user would see them.
vi.mock("next-intl", () => {
  const AE: Record<string, (v: Record<string, string>) => string> = {
    "accessEnded.title": (v) => `Your access to ${v.learner}'s profile ended on ${v.date}.`,
    "accessEnded.body": (v) => `Anything you added before ${v.date} stays in ${v.learner}'s history.`,
    "accessEnded.titleNoName": (v) => `Your access to this learner's profile ended on ${v.date}.`,
    "accessEnded.bodyNoName": (v) => `Anything you added before ${v.date} stays in this learner's history.`,
  };
  return {
    useTranslations: () => (key: string, vals: Record<string, string>) => AE[key](vals),
    useLocale: () => "en",
  };
});

import { AccessEndedGate } from "./RoleLens";

describe("AccessEndedGate endedGrants path", () => {
  it("name-less render: no empty possessive, no raw ISO timestamp", () => {
    const html = renderToStaticMarkup(
      <AccessEndedGate learnerId="L1" learnerName="" endedAt="2026-10-15T19:42:55.954Z" />,
    );
    expect(html).not.toContain("''s");
    expect(html).not.toContain(" 's");
    expect(html).not.toContain("T19:42:55");
    expect(html).toContain("this learner");
    expect(html).toContain("Oct");
  });
  it("named render still uses the learner's name", () => {
    const html = renderToStaticMarkup(
      <AccessEndedGate learnerId="L1" learnerName="Sam" endedAt={null} />,
    );
    expect(html).toContain("Sam");
  });
});
