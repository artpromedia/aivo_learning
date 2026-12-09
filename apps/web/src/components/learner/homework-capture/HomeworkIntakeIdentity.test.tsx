// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { HomeworkIntakeClient } from "../HomeworkIntakeClient";

const { push, upload, intake, confirm, reject } = vi.hoisted(() => ({
  push: vi.fn(), upload: vi.fn(), intake: vi.fn(), confirm: vi.fn(), reject: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/hooks/useLearnerPresentation", () => ({ useLearnerPresentation: () => ({ resolution: { mode: "standard" } }) }));
vi.mock("@/components/learner/assignments/AssignedToYou", () => ({ AssignedToYou: () => null }));
vi.mock("@/lib/api", () => ({
  getHomeworkCapabilities: async () => ({ status: "success", data: { ocr: "available" } }),
  listHomework: async () => ({ status: "success", data: [] }),
  uploadHomework: upload,
}));
vi.mock("@/lib/api/lesson-shell", () => ({
  lessonShellHomeworkIntake: intake, confirmHomeworkIntake: confirm, rejectHomeworkIntake: reject,
}));

const show = (learnerId: string) => <HomeworkIntakeClient learnerId={learnerId} speechCaptureEnabled={false} />;
let view: IntlRender;
const find = (pattern: RegExp) => {
  const button = Array.from(view.container.querySelectorAll("button")).find(b => pattern.test(b.textContent?.trim() ?? ""));
  expect(button).toBeTruthy();
  return button!;
};
const open = async () => {
  await act(async () => { find(/^Math$/i).click(); });
  return find(/^Looks right/i);
};
const receipt = { status: "confirmed", intakeId: "intake-1", tutorSlug: "nova" };
const uploaded = { status: "success", data: { id: "page-1", status: "READY", problemCount: 1 } };
beforeEach(async () => {
  vi.resetAllMocks();
  intake.mockResolvedValue({ status: "success", data: { ...receipt, detectedSubject: "math", confidence: "chip", banner: "Math" } });
  confirm.mockResolvedValue({ status: "success", data: receipt });
  reject.mockResolvedValue({ status: "success" });
  view = await renderWithIntl(show("one"));
});
afterEach(() => view?.unmount());

it("claims a subject decision once even when two clicks arrive in one render", async () => {
  const go = await open();
  await act(async () => { go.click(); go.click(); });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledTimes(1);
});
for (const wrong of [{ intakeId: "intake-2" }, { tutorSlug: "spark" }]) {
  it("does not stage a mismatched receipt " + JSON.stringify(wrong), async () => {
    confirm.mockResolvedValueOnce({ status: "success", data: { ...receipt, ...wrong } });
    const go = await open();
    await act(async () => { go.click(); });
    expect(push).not.toHaveBeenCalled();
    await act(async () => { go.click(); });
    expect(push).toHaveBeenCalledWith("/learner/stage/nova?mode=homework&intakeId=intake-1");
  });
}
it("cannot route the next learner to the previous learner's confirmed task", async () => {
  let finish!: (value: unknown) => void;
  confirm.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const go = await open();
  await act(async () => { go.click(); });
  await view.rerender(show("two"));
  await act(async () => finish({ status: "success", data: receipt }));
  expect(push).not.toHaveBeenCalled();
  expect(view.container.querySelector('[data-testid="objective-not-this"]')).toBeNull();
});
it("clears typed work on learner change and ignores a late upload", async () => {
  let finish!: (value: unknown) => void;
  upload.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const box = view.container.querySelector<HTMLTextAreaElement>("#hw-text")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "My private question");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const send = view.container.querySelector<HTMLButtonElement>('[data-testid="hw-typed-send"]')!;
  await act(async () => { send.click(); send.click(); });
  await view.rerender(show("two"));
  await act(async () => finish(uploaded));
  expect(view.container.querySelector<HTMLTextAreaElement>("#hw-text")!.value).toBe("");
  expect(upload).toHaveBeenCalledTimes(1);
  expect(push).not.toHaveBeenCalled();
});
