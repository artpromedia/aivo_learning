// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/en.json";
import deMessages from "../../../../../messages/de.json";
import { scopedClientMessages } from "@/i18n/messages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({
  listDomainItems: vi.fn(),
  submitDomainItem: vi.fn(),
  approveDomainItem: vi.fn(),
  retireDomainItem: vi.fn(),
  createDomainItem: vi.fn(),
}));
vi.mock("@/lib/platform-api", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ItemBankClient } from "../ItemBankClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  api.listDomainItems.mockReset();
  api.retireDomainItem.mockReset();
  vi.restoreAllMocks();
});

describe("item-bank retirement confirmation", () => {
  it.each(["auto", "adult_review", "unscored", "unknown_mode"])("localizes known scoring modes while preserving unknown wire values (%s)", async (scoringMode) => {
    api.listDomainItems.mockResolvedValue({ status: "success", data: { items: [{
      itemId: "item-1", itemKey: "algebra-1", version: 1, schema: "v1",
      construct: "algebra", scoringMode, status: "approved",
      authoredBy: "author", reviewedBy: "reviewer", hasAnswerKey: true,
    }] } });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(
      <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(deMessages, ["itemBank"]) as AbstractIntlMessages} onError={error => { throw error; }}>
        <ItemBankClient canManage={false} me="operator" operator={{ name: "Operator", email: "ops@example.com", initials: "OP" }} />
      </NextIntlClientProvider>,
    ));
    const labels: Record<string, string> = deMessages.platformB.itemBank.scoringModes;
    expect(container.querySelector("tbody tr td:nth-child(3)")?.textContent).toBe(
      labels[scoringMode] ?? deMessages.platformB.common.unknown,
    );
  });
  it("requires a reason and never invokes a browser confirm or prompt", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("retire");
    api.listDomainItems.mockResolvedValue({
      status: "success",
      data: { items: [{
        itemId: "item-1", itemKey: "algebra-1", version: 1, schema: "v1",
        construct: "algebra", scoringMode: "auto", status: "approved",
        authoredBy: "author", reviewedBy: "reviewer", hasAnswerKey: true,
      }] },
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" messages={messages}>
          <ItemBankClient canManage me="operator" operator={{ name: "Operator", email: "ops@example.com", initials: "OP" }} />
        </NextIntlClientProvider>,
      );
    });
    const retire = [...container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Retire");
    expect(retire).toBeTruthy();
    await act(async () => retire!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Reason");
    expect(dialog?.querySelector("textarea")).toBeTruthy();
    const confirmRetire = [...(dialog?.querySelectorAll("button") ?? [])]
      .find((button) => button.textContent?.trim() === "Retire");
    expect(confirmRetire?.disabled).toBe(true);
    await act(async () => confirmRetire?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(confirm).not.toHaveBeenCalled();
    expect(prompt).not.toHaveBeenCalled();
    expect(api.retireDomainItem).not.toHaveBeenCalled();
  });
});
