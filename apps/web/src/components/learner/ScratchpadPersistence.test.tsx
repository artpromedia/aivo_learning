// @vitest-environment jsdom

import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { HomeworkScratchpadOverlay } from "./homework/HomeworkScratchpadOverlay";
import { ScratchpadOverlay } from "./lesson-shell/ScratchpadOverlay";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const dialogs = {
  lesson: (open: boolean) => (
    <ScratchpadOverlay sessionId="lesson-1" open={open} reducedMotion onClose={() => {}} />
  ),
  homework: (open: boolean, questionNumber = 1) => (
    <HomeworkScratchpadOverlay
      learnerId="learner-1"
      assignmentId="assignment-1"
      assignmentVersion={2}
      questionNumber={questionNumber}
      open={open}
      reducedMotion
      onClose={() => {}}
    />
  ),
};

function withMessages(dialog: React.ReactNode) {
  const scratchpadMessages = {
    learner: { lesson: messages.learner.lesson },
    homeworkHelper: { scratch: messages.homeworkHelper.scratch },
  };
  return <NextIntlClientProvider locale="en" messages={scratchpadMessages} timeZone="UTC">{dialog}</NextIntlClientProvider>;
}

function drawWithKeyboard() {
  fireEvent.keyDown(screen.getByRole("application"), { key: "Enter" });
}

describe.each(Object.entries(dialogs))("%s scratchpad persistence", (_, dialog) => {
  it("shows Saved after local storage succeeds, holds newer work after quota failure, and retries it", () => {
    const view = render(withMessages(dialog(true)));
    const chip = () => view.container.querySelector("[data-saved-chip]");
    const strokes = () => view.container.querySelectorAll("[data-ink-stroke]");

    expect(chip()).toBeNull();
    drawWithKeyboard();
    expect(chip()?.textContent).toContain("Saved");
    expect(strokes()).toHaveLength(1);

    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });
    drawWithKeyboard();
    expect(strokes()).toHaveLength(2);
    expect(chip()).toBeNull();
    expect(screen.getByText(/Couldn’t save on this device/)).toBeTruthy();

    view.rerender(withMessages(dialog(false)));
    expect(screen.queryByRole("dialog")).toBeNull();
    view.rerender(withMessages(dialog(true)));
    expect(strokes()).toHaveLength(2);
    expect(chip()).toBeNull();

    full.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "Try saving again" }));
    expect(chip()?.textContent).toContain("Saved");
    expect(screen.queryByText(/Couldn’t save on this device/)).toBeNull();
    view.unmount();
    const reopened = render(withMessages(dialog(true)));
    expect(reopened.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(2);
  });

  it("retains work in its workspace when even accessing browser storage is restricted", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage is restricted", "SecurityError");
    });
    const view = render(withMessages(dialog(true)));
    drawWithKeyboard();
    expect(view.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
    expect(view.container.querySelector("[data-saved-chip]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try saving again" }));
    expect(view.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
    expect(screen.getByText(/Couldn’t save on this device/)).toBeTruthy();
  });
});

it("keeps a recoverable homework draft on its own question", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Storage is full", "QuotaExceededError");
  });
  const view = render(withMessages(dialogs.homework(true)));
  drawWithKeyboard();
  view.rerender(withMessages(dialogs.homework(true, 2)));
  expect(view.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(0);
  view.rerender(withMessages(dialogs.homework(true, 1)));
  expect(view.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
  expect(view.container.querySelector("[data-saved-chip]")).toBeNull();
});
