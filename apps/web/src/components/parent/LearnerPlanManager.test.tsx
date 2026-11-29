// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { LearnerPlanManager } from "./LearnerPlanManager";

// en.json carries a `_meta` block with list values, which next-intl's message
// type rejects; the other catalog tests cast the same way (ParentTopbar.test.tsx).
const messages = en as unknown as AbstractIntlMessages;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([
  ["enterprise_seat_lookup_failed", "We couldn’t verify your learner’s seat.", 503],
  ["seat_pool_lookup_failed", "We couldn’t verify your learner’s plan tier.", 503],
  ["SERVICE_UNREACHABLE", "couldn’t reach", 502],
])("shows the reason when the plan request fails with %s", async (code, reason, status) => {
  const request = vi.fn(async (url: string) => {
    if (url.includes("/api/bff/billing/") && url.endsWith("/plan")) {
      return Response.json({ error: { code, message: "raw database detail", retryable: true } }, { status });
    }
    return Response.json({ status: "success", data: { planId: "free", displayName: "Aivo Free" } });
  });
  vi.stubGlobal("fetch", request);

  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <LearnerPlanManager learnerId="synthetic-learner" />
    </NextIntlClientProvider>,
  );

  const alert = await screen.findByRole("alert");
  expect(screen.getByRole("heading", { level: 2, name: "Your plan could not be loaded" })).toBeTruthy();
  expect(alert.textContent?.toLowerCase()).toContain(reason.toLowerCase());
  expect(alert.textContent).not.toContain("raw database detail");
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  expect(request.mock.calls.some(([url]) => url === "/api/billing/learners/synthetic-learner/plan")).toBe(false);
  expect(screen.queryByText("Current plan")).toBeNull();
});
