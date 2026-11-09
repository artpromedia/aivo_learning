/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { PriorityInbox } from "./PriorityInbox";

const messages = en as unknown as AbstractIntlMessages;

afterEach(cleanup);

describe("PriorityInbox partial data copy", () => {
  it("shows only the partial-data warning when no tasks are returned", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PriorityInbox
          role="teacher"
          tasks={[]}
          sourceStatus="failed"
          degraded={{ message: "Some sources could not be loaded" }}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("status").textContent).toContain("Some sources could not be loaded");
    expect(screen.queryByText(/0 shown · more may exist/)).toBeNull();
  });

  it("omits the zero-count line for a complete empty result", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PriorityInbox role="teacher" tasks={[]} sourceStatus="success" />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByText(/0 shown · more may exist/)).toBeNull();
  });
});
