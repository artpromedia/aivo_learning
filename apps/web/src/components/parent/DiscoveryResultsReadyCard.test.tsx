// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/link", () => ({ default: ({ href, children, ...props }: React.PropsWithChildren<{ href: string }>) => <a href={href} {...props}>{children}</a> }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    key === "discoveryResultsReady" ? "Discovery results are ready" : "Review results",
}));

import { DiscoveryResultsReadyCard } from "./DiscoveryResultsReadyCard";

describe("DiscoveryResultsReadyCard", () => {
  it("links to the existing discovery review screen for the selected learner", () => {
    const html = renderToStaticMarkup(<DiscoveryResultsReadyCard learnerId="learner 1" name="Sam" />);
    expect(html).toContain("Discovery results are ready");
    expect(html).toContain("Review results");
    expect(html).toContain("/onboarding/brain-review?learnerId=learner%201&amp;name=Sam");
  });
});
