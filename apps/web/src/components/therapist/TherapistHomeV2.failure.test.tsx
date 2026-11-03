/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { TherapistHomeV2 } from "./TherapistHomeV2";

const mocks = vi.hoisted(() => ({
  useResult: vi.fn(),
  useRoleTaskFeed: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: (...args: unknown[]) => mocks.useResult(...args),
}));

vi.mock("@/components/home/useRoleTaskFeed", () => ({
  useRoleTaskFeed: (...args: unknown[]) => mocks.useRoleTaskFeed(...args),
}));

const messages = en as unknown as AbstractIntlMessages;

describe("TherapistHomeV2 unavailable state", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("offers exactly one primary action to the therapist client list when both core reads fail", () => {
    const failure = { status: "error", error: { code: "SVC_503" }, reload: vi.fn() };
    const empty = { status: "success", data: [], reload: vi.fn() };
    mocks.useResult
      .mockReturnValueOnce(failure)
      .mockReturnValueOnce({ status: "success", data: { count: 0 }, reload: vi.fn() })
      .mockReturnValueOnce(failure)
      .mockReturnValueOnce(empty);
    mocks.useRoleTaskFeed.mockReturnValue({
      status: "success",
      data: { role: "therapist", tasks: [], coverage: [] },
      reload: vi.fn(),
    });

    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TherapistHomeV2 name="Therapist" />
      </NextIntlClientProvider>,
    );

    const actions = container.querySelectorAll("[data-primary-action]");
    expect(actions).toHaveLength(1);
    expect(actions[0].getAttribute("href")).toBe("/therapist/clients");
  });
});
