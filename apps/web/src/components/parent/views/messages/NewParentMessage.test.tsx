// @vitest-environment jsdom
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { listParentMessageRecipients, startParentMessage } from "@/lib/api/parent-messages";
import { NewParentMessage } from "./NewParentMessage";

vi.mock("@/lib/api/parent-messages", () => ({ listParentMessageRecipients: vi.fn(), startParentMessage: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string, vars: Record<string, string> = {}) =>
  key === "participants.entry" ? vars.name : key === "start.heading" ? vars.learner : key }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("keeps the learner and recipient pinned across an ambiguous failure and reloads the inbox after confirmation", async () => {
  vi.mocked(listParentMessageRecipients).mockResolvedValue({ status: "success", data: [{ userId: "teacher", name: "Ms. Cole", role: "teacher" }] });
  vi.mocked(startParentMessage).mockResolvedValueOnce({ status: "error", error: { code: "SVC_TIMEOUT", message: "Timed out", ref: "timeout" } })
    .mockResolvedValueOnce({ status: "success", data: "thread" });
  const sent = vi.fn();
  render(<NewParentMessage learnerId="learner-a" name="Mia" onSent={sent} />);
  fireEvent.click(screen.getByRole("button", { name: "start.open" }));
  await screen.findByRole("option", { name: "Ms. Cole" });
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "teacher" } });
  fireEvent.change(screen.getByLabelText("start.subject"), { target: { value: "Reading" } });
  fireEvent.change(screen.getByLabelText("start.body"), { target: { value: "Can we meet?" } });
  fireEvent.click(screen.getByRole("button", { name: "send" }));
  await screen.findByRole("alert");
  expect(sent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "send" }));
  await waitFor(() => expect(sent).toHaveBeenCalledOnce());
  const [first, retry] = vi.mocked(startParentMessage).mock.calls;
  expect(first).toEqual(["learner-a", "teacher", "Reading", "Can we meet?", expect.any(String)]);
  expect(retry).toEqual(first);
});

it("keeps sending disabled if no eligible recipient exists", async () => {
  vi.mocked(listParentMessageRecipients).mockResolvedValue({ status: "success", data: [] });
  render(<NewParentMessage learnerId="learner-a" name="Mia" onSent={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "start.open" }));
  await screen.findByText("start.none");
  expect((screen.getByRole("button", { name: "send" }) as HTMLButtonElement).disabled).toBe(true);
});
