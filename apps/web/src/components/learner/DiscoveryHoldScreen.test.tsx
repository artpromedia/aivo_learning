// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const mocks = vi.hoisted(() => ({
  readiness: { status: "error" as "error" | "success" | "loading", data: null as unknown },
  push: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({ ...mocks.readiness, reload: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@aivo/studio-slices/web", () => ({
  StudioStatusScreen: (props: {
    status: string;
    title: string;
    message: string;
    messageRole?: string;
    actions: Array<{ label: string; onPress: () => void }>;
  }) => (
    <section data-status={props.status}>
      <h1>{props.title}</h1>
      <p role={props.messageRole}>{props.message}</p>
      {props.actions.map((action) => (
        <button key={action.label} onClick={action.onPress}>{action.label}</button>
      ))}
    </section>
  ),
}));

import { DiscoveryHoldScreen } from "./DiscoveryHoldScreen";

let rendered: IntlRender | null = null;
afterEach(() => {
  rendered?.unmount();
  rendered = null;
  mocks.push.mockReset();
  mocks.readiness = { status: "error", data: null };
});

describe("DiscoveryHoldScreen", () => {
  it("shows loading copy while readiness is being checked", async () => {
    mocks.readiness = { status: "loading", data: null };
    rendered = await renderWithIntl(<DiscoveryHoldScreen learnerId="learner-1" />);
    expect(screen.getByRole("heading", { name: "Checking your learning setup…" })).toBeTruthy();
    expect(screen.getByText("One moment while we check what is ready for you.")).toBeTruthy();
    expect(screen.getByRole("status").parentElement?.getAttribute("data-status")).toBe("loading");
  });

  it("offers the existing Discovery player only while readiness allows it", async () => {
    mocks.readiness = {
      status: "success",
      data: { canStart: true, learnerDiscovery: { state: "in_progress" } },
    };
    rendered = await renderWithIntl(<DiscoveryHoldScreen learnerId="learner-1" />);
    expect(screen.getByRole("heading", { name: "Let's finish getting to know you" })).toBeTruthy();
    expect(screen.getByText("A few more questions will help us choose learning activities that fit you.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Keep going" })));
    expect(mocks.push).toHaveBeenCalledWith("/discovery/learner-1");
    expect(screen.getByRole("button", { name: "Back to Today" })).toBeTruthy();
  });

  it("uses the waiting state without learner action when readiness is complete or unavailable", async () => {
    mocks.readiness = {
      status: "success",
      data: { canStart: false, learnerDiscovery: { state: "complete" } },
    };
    rendered = await renderWithIntl(<DiscoveryHoldScreen learnerId="learner-1" />);
    expect(screen.getByRole("heading", { name: "Almost ready" })).toBeTruthy();
    expect(screen.getByText("A grown-up is finishing your learning setup. Ask them to check their Aivo app.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep going" })).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("shows the temporary retry state with one manual retry and a way back", async () => {
    const onRetry = vi.fn();
    rendered = await renderWithIntl(<DiscoveryHoldScreen learnerId="learner-1" temporary onRetry={onRetry} />);
    expect(screen.getByRole("heading", { name: "Let's try again in a little while" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Nothing was lost.");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Back to Today" })).toBeTruthy();
  });
});
