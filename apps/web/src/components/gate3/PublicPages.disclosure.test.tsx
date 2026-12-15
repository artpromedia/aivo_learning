// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Trust } from "./PublicPages";

vi.mock("@/components/marketing/ConsentBanner", () => ({ ReopenConsentButton: () => null }));

const { records } = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../../packages/public-claims-registry/src/records.json"), "utf8"),
) as { records: { claimId: string; publicText: string }[] };
const disclosure = records.find((record) => record.claimId === "model-disclosure");

afterEach(cleanup);

it.each(["home", "providers", "ai"] as const)("publishes the approved disclosure on %s", (page) => {
  const { container } = render(<Trust page={page} />);
  expect(disclosure?.publicText).toBeTruthy();
  expect(container.textContent).toContain(disclosure?.publicText);
  if (page === "home") {
    expect(screen.getByText("Understand what the Aivo Adaptive Learning Engine does in a lesson.")).toBeTruthy();
  }
});
