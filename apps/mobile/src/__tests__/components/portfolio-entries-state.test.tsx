import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { PortfolioEntries } from "@mobile/components/learning-experience/PortfolioEntries";
import * as api from "@mobile/lib/learning-experience/api";
import type { PortfolioEntry } from "@mobile/lib/learning-experience/types";

jest.mock("@mobile/lib/learning-experience/api", () => ({
  getPortfolio: jest.fn(), getSharedPortfolio: jest.fn(), getPinnedRevision: jest.fn(),
  getSupportAudiences: jest.fn(), previewPortfolioShare: jest.fn(),
  revokePortfolioShare: jest.fn(), sharePortfolioEntry: jest.fn(),
}));

const entry: PortfolioEntry = {
  entryId: "entry-1", projectId: "project-1", artifactId: "artifact-1", revisionId: "revision-1",
  title: "Garden plan", visibility: "shared", shares: [],
};
const ready = (entries: PortfolioEntry[]) => ({ ok: true as const, data: { entries } });
const unavailable = { ok: false as const, kind: "unavailable" as const, status: 503, error: "unavailable", body: null };

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(api.getSupportAudiences).mockResolvedValue({ ok: true, data: { audiences: [] } });
  jest.mocked(api.getPinnedRevision).mockResolvedValue(unavailable);
});

describe.each([false, true])("portfolio parent=%s", (parent) => {
  const emptyCopy = parent ? "There’s no work shared with you yet."
    : "Nothing here yet. You can add a project version to your portfolio when you’re ready.";
  const request = () => jest.mocked(parent ? api.getSharedPortfolio : api.getPortfolio);
  const expectUnknownIsNotEmpty = () => {
    expect(screen.queryByText(emptyCopy)).toBeNull();
    expect(screen.queryByText("0")).toBeNull();
  };

  it("shows loading, not unavailable or confirmed empty, while awaiting the list", () => {
    request().mockReturnValue(new Promise(() => {}));
    render(<PortfolioEntries parent={parent} learnerId="learner-1" />);
    expect(screen.getByTestId("portfolio-loading")).toBeTruthy();
    expect(screen.queryByTestId("portfolio-unavailable")).toBeNull();
    expectUnknownIsNotEmpty();
  });

  it("shows empty only after a successful empty response", async () => {
    request().mockResolvedValue(ready([]));
    render(<PortfolioEntries parent={parent} learnerId="learner-1" />);
    expect(await screen.findByText(emptyCopy)).toBeTruthy();
    expect(screen.queryByTestId("portfolio-loading")).toBeNull();
    expect(screen.queryByTestId("portfolio-unavailable")).toBeNull();
  });

  it("renders confirmed entries without fabricating an empty list", async () => {
    request().mockResolvedValue(ready([entry]));
    render(<PortfolioEntries parent={parent} learnerId="learner-1" />);
    expect(await screen.findByText("Garden plan")).toBeTruthy();
    expectUnknownIsNotEmpty();
  });

  it.each(["response", "rejection"])("shows unavailable for a failed %s and retries through loading to ready", async (failure) => {
    if (failure === "response") request().mockResolvedValueOnce(unavailable);
    else request().mockRejectedValueOnce(new Error("Network unavailable"));
    let resolve!: (result: Awaited<ReturnType<typeof api.getPortfolio>>) => void;
    request().mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    render(<PortfolioEntries parent={parent} learnerId="learner-1" />);
    expect(await screen.findByTestId("portfolio-unavailable")).toBeTruthy();
    expect(screen.getByText("Your work is still yours. Try again in a little while.")).toBeTruthy();
    expectUnknownIsNotEmpty();
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(request()).toHaveBeenNthCalledWith(2, "learner-1");
    expect(screen.getByTestId("portfolio-loading")).toBeTruthy();
    expect(screen.queryByTestId("portfolio-unavailable")).toBeNull();
    expectUnknownIsNotEmpty();
    await act(async () => resolve(ready([entry])));
    expect(screen.getByText("Garden plan")).toBeTruthy();
    expect(screen.queryByTestId("portfolio-loading")).toBeNull();
    expectUnknownIsNotEmpty();
  });

  it("does not request or claim empty work without a learner identity", () => {
    render(<PortfolioEntries parent={parent} learnerId={null} />);
    expect(screen.getByTestId("portfolio-unavailable")).toBeTruthy();
    expect(request()).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expectUnknownIsNotEmpty();
  });

  it("ignores an old learner's response after the identity changes", async () => {
    let resolve!: (result: Awaited<ReturnType<typeof api.getPortfolio>>) => void;
    request().mockReturnValueOnce(new Promise((done) => { resolve = done; })).mockResolvedValueOnce(ready([]));
    const view = render(<PortfolioEntries parent={parent} learnerId="learner-1" />);
    view.rerender(<PortfolioEntries parent={parent} learnerId="learner-2" />);
    expect(await screen.findByText(emptyCopy)).toBeTruthy();
    await act(async () => resolve(ready([entry])));
    expect(screen.queryByText("Garden plan")).toBeNull();
    expect(screen.getByText(emptyCopy)).toBeTruthy();
  });
});
