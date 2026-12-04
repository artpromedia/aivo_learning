// @vitest-environment jsdom
import { within } from "@testing-library/react";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { LearnerBaselineClient } from "../LearnerBaselineClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams({ learnerId: "learner-1", name: "Jason" }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("opens the pending item with prior progress when baseline start resumes a run", async () => {
  vi.stubEnv("NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED", "false");
  const fetchMock = vi.fn(async (url: string) => Response.json(
    url.endsWith("/api/baseline/learner-1/start")
      ? {
          sessionId: "paused-run",
          resumed: true,
          done: false,
          itemsAnswered: 2,
          item: {
            servedActivityId: "pending-activity",
            servedItemId: "pending-item",
            section: "math",
            prompt: "The saved run's next question",
            choices: [{ id: "a", label: "Choice A" }, { id: "b", label: "Choice B" }],
          },
        }
      : {},
  ));
  vi.stubGlobal("fetch", fetchMock);

  const view = await renderWithIntl(<LearnerBaselineClient />);
  try {
    const page = within(view.container);
    await act(async () => page.getByRole("button", { name: "I'm ready" }).click());
    await act(async () => page.getByRole("button", { name: "Yes, let's go!" }).click());
    await act(async () => page.getByTestId("baseline-mode-touch").click());
    await act(async () => page.getByRole("button", { name: "Let's start!" }).click());

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/bff/assessment/api/baseline/learner-1/start"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(page.getByText("The saved run's next question")).toBeTruthy();
    expect(page.getByText(/Welcome back, Jason/)).toBeTruthy();
    expect(page.getByText("2 done")).toBeTruthy();
  } finally {
    view.unmount();
  }
});
