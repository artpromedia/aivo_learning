// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AdultStampComposer } from "./AdultStampComposer";
import { getStampTargets, sendRecognitionStamp } from "@/lib/api/completion-recognition";
import { recognitionFixture as fixture } from "./recognition.fixture";
import type { Result } from "@/lib/contracts/types";
import type { StampDto } from "@aivo/tutor-surface-protocol";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en" }));
vi.mock("@/lib/api/completion-recognition", () => ({ getStampTargets: vi.fn(), sendRecognitionStamp: vi.fn() }));
const targets = { status: "success" as const, data: { learnerId: "learner-one", targets: [{ completionId: fixture.receipt.completionId, sessionId: fixture.receipt.sessionId, grantedAt: fixture.receipt.completedAt, alreadySent: false }] } };
const success: Result<StampDto> = { status: "success", data: { stampId: "447f759f-d5ec-53dd-a9ee-5d7b67855962", completionId: fixture.receipt.completionId, preset: "kept-going", senderRole: "family", createdAt: fixture.receipt.completedAt } };
beforeEach(() => { vi.mocked(getStampTargets).mockResolvedValue(targets); vi.mocked(sendRecognitionStamp).mockReset(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const open = async () => { render(<AdultStampComposer learnerId="learner-one" />); return screen.findByRole("button", { name: "presets.kept-going" }); };

it("has exactly four presets, no free text, and sends once across rapid taps", async () => {
  let settle!: (value: Result<StampDto>) => void;
  vi.mocked(sendRecognitionStamp).mockImplementation(() => new Promise((resolve) => { settle = resolve; }));
  const button = await open();
  expect(screen.getAllByRole("button")).toHaveLength(4);
  expect(screen.queryByRole("textbox")).toBeNull();
  await act(async () => { for (let i = 0; i < 20; i++) fireEvent.click(button); });
  expect(sendRecognitionStamp).toHaveBeenCalledTimes(1);
  expect(vi.mocked(sendRecognitionStamp).mock.calls[0][1].commandId).toMatch(/^[a-f0-9-]{36}$/);
  await act(async () => settle(success));
  expect(screen.getByText("stamps.sent")).toBeTruthy();
  for (const preset of screen.getAllByRole("button")) expect((preset as HTMLButtonElement).disabled).toBe(true);
});
it("reuses the draft's command and preset after a lost response", async () => {
  vi.mocked(sendRecognitionStamp).mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } }).mockResolvedValueOnce(success);
  const button = await open();
  await act(async () => fireEvent.click(button));
  expect(screen.getByRole("alert").textContent).toBe("stamps.error");
  expect((screen.getByRole("button", { name: "presets.great-effort" }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => fireEvent.click(button));
  expect(sendRecognitionStamp).toHaveBeenCalledTimes(2);
  expect(vi.mocked(sendRecognitionStamp).mock.calls[0]).toEqual(vi.mocked(sendRecognitionStamp).mock.calls[1]);
});
it("treats only an already-sent 409 as sent, not a command conflict", async () => {
  vi.mocked(sendRecognitionStamp).mockResolvedValueOnce({ status: "error", error: { code: "SVC_409", message: "conflict", details: { error: "command_conflict" } } })
    .mockResolvedValueOnce({ status: "error", error: { code: "SVC_409", message: "sent", details: { error: "stamp_already_sent" } } });
  const button = await open();
  await act(async () => fireEvent.click(button));
  expect(screen.queryByText("stamps.sent")).toBeNull();
  await act(async () => fireEvent.click(button));
  expect(screen.getByText("stamps.sent")).toBeTruthy();
});
it("renders an honest empty list and read errors without any draft buttons", async () => {
  vi.mocked(getStampTargets).mockResolvedValueOnce({ status: "success", data: { learnerId: "learner-one", targets: [] } });
  const view = render(<AdultStampComposer learnerId="learner-one" />);
  expect(await screen.findByText("stamps.empty")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  vi.mocked(getStampTargets).mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "denied" } });
  view.rerender(<AdultStampComposer learnerId="learner-two" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "presets.kept-going" })).toBeNull();
});
it("keeps previously sent targets disabled", async () => {
  vi.mocked(getStampTargets).mockResolvedValueOnce({ ...targets, data: { ...targets.data, targets: [{ ...targets.data.targets[0], alreadySent: true }] } });
  const button = await open();
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button);
  expect(sendRecognitionStamp).not.toHaveBeenCalled();
});
