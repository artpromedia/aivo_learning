// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PreparedBaseline } from "./PreparedBaseline";
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("./LearnerBaselineClient", () => ({
  LearnerBaselineClient: () => <p>Scored runner</p>,
}));
const inputs = {
  accountId: "learner-login",
  firstName: "Ari",
  source: "family" as const,
  cycleId: "round",
  urlLearnerId: "canonical-child",
  urlName: "Ari",
};
beforeEach(() => {
  router.replace.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            tenantId: "tenant",
            source: "family",
            cycleId: "round",
            learnerId: "canonical-child",
            requestedLearnerId: "learner-login",
          }),
        ),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("binds the authenticated login to its distinct canonical child before rendering the scored runner", async () => {
  render(<PreparedBaseline {...inputs} />);
  expect(await screen.findByText("Scored runner")).toBeTruthy();
  expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)).toEqual(
    { op: "findScope", args: ["learner-login", "family"] },
  );
});
it("replaces a copied sibling ID using the bound child before starting", async () => {
  render(<PreparedBaseline {...inputs} urlLearnerId="other-child" />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
  expect(
    new URL(
      router.replace.mock.calls[0][0],
      "https://example.test",
    ).searchParams.get("learnerId"),
  ).toBe("canonical-child");
  expect(screen.queryByText("Scored runner")).toBeNull();
});
it("withholds the runner when the selected collection changed", async () => {
  render(<PreparedBaseline {...inputs} cycleId="older-round" />);
  expect(
    await screen.findByRole("heading", {
      name: "Your discovery is getting ready.",
    }),
  ).toBeTruthy();
  expect(screen.queryByText("Scored runner")).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
});
