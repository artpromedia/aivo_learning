// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { LearnerDeletionSection } from "./LearnerDeletionSection";
import { useLearnerDeletion } from "@/lib/api/useLearnerDeletion";

vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ status: "success", learners: [
    { id: "a", firstName: "Ada" }, { id: "b", firstName: "Bo" },
  ] }),
}));
vi.mock("@/lib/api/useLearnerDeletion", () => ({ useLearnerDeletion: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.resetAllMocks());

it("binds typed confirmation to one selected child and keeps completed receipts after roster removal", async () => {
  const submit = vi.fn().mockResolvedValue(true);
  vi.mocked(useLearnerDeletion).mockReturnValue({
    history: { status: "success", reload: vi.fn(), data: [
      { learnerId: "removed", id: "old", status: "completed", receipt: "completion-1" },
    ] }, busy: false, failed: false, reasonFor: () => null, submit,
  } as unknown as ReturnType<typeof useLearnerDeletion>);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  try {
    await React.act(async () => root.render(<NextIntlClientProvider locale="en" messages={messages as unknown as React.ComponentProps<typeof NextIntlClientProvider>["messages"]}>
      <LearnerDeletionSection />
    </NextIntlClientProvider>));
    expect(el.textContent).toContain("Receipt: completion-1");
    const select = el.querySelector("select")!;
    const choose = async (id: string) => React.act(async () => {
      select.value = id; select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const enter = async () => React.act(async () => {
      const input = el.querySelector("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "DELETE");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await choose("a"); await enter();
    const button = el.querySelector<HTMLButtonElement>('[type="submit"]')!;
    expect(button.disabled).toBe(false);
    await choose("b");
    expect(button.disabled).toBe(true);
    expect(el.querySelector("input")!.value).toBe("");
    await enter(); await React.act(async () => button.click());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith("b", "DELETE");
  } finally {
    React.act(() => root.unmount()); el.remove();
  }
});
