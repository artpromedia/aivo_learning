// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { useState } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../messages/en.json";
import arMessages from "../../../../messages/ar.json";
import { AdminDataGrid } from "../AdminDataGrid";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig, type ConfirmOutcome } from "../ConfirmDialog";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

function Harness({ onConfirm }: { onConfirm: ConfirmConfig["onConfirm"] }) {
  const [config, setConfig] = useState<ConfirmConfig | null>(null);
  const makeConfig = (tenant: string): ConfirmConfig => ({
    operationKey: `tenant.reactivate:${tenant}`,
    title: `Reactivate ${tenant}?`,
    needReason: true,
    onConfirm,
  });
  return (
    <>
      <button onClick={() => setConfig(makeConfig("A"))}>Open A</button>
      <button onClick={() => setConfig(makeConfig("B"))}>Open B</button>
      <ConfirmDialog config={config} onClose={() => setConfig(null)} />
    </>
  );
}

function mount(onConfirm: ConfirmConfig["onConfirm"], locale = "en", messages = enMessages) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <NextIntlClientProvider locale={locale} messages={messages as AbstractIntlMessages}>
        <Harness onConfirm={onConfirm} />
      </NextIntlClientProvider>,
    );
  });
  return container;
}

function click(element: Element) {
  act(() => (element as HTMLElement).click());
}

function setReason(dialog: Element, value: string) {
  const textarea = dialog.querySelector("textarea")!;
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function renderDialog(
  locale: string,
  messages: Record<string, unknown>,
  config: ConfirmConfig,
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages as AbstractIntlMessages}>
      <ConfirmDialog config={config} onClose={() => undefined} />
    </NextIntlClientProvider>,
  );
}

describe("ConfirmDialog operation outcomes", () => {
  it("keeps a failed reactivation and its reason open for a successful retry", async () => {
    const onConfirm = vi.fn()
      .mockResolvedValueOnce({ status: "failed", message: "Tenant service unavailable." })
      .mockResolvedValueOnce({ status: "succeeded" });
    const view = mount(onConfirm);
    click(view.querySelector("button")!);
    const dialog = view.querySelector('[role="dialog"]')!;
    setReason(dialog, "Restore after billing review");

    await act(async () => (Array.from(dialog.querySelectorAll("button")).at(-1) as HTMLButtonElement).click());

    expect(view.querySelector('[role="dialog"]')).not.toBeNull();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain("Tenant service unavailable.");
    expect((view.querySelector("textarea") as HTMLTextAreaElement).value).toBe("Restore after billing review");

    await act(async () => (Array.from(dialog.querySelectorAll("button")).at(-1) as HTMLButtonElement).click());
    expect(onConfirm).toHaveBeenCalledTimes(2);
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });

  it("uses a localized support-reference formatter for sanitized failures", () => {
    const result = outcomeFromResult(
      { status: "error", error: "Request failed. Support reference: ABCD-1234" },
      "The operation failed.",
      (requestId) => `Référence d’assistance : ${requestId}.`,
    );
    expect(result).toEqual({
      status: "failed",
      message: "The operation failed. Référence d’assistance : ABCD-1234.",
    });
  });

  it("allows one mutation for repeated activation and ignores Escape/backdrop while busy", async () => {
    let settle!: (outcome: ConfirmOutcome) => void;
    const onConfirm = vi.fn(() => new Promise<ConfirmOutcome>((resolve) => { settle = resolve; }));
    const view = mount(onConfirm);
    click(view.querySelector("button")!);
    const dialog = view.querySelector('[role="dialog"]')!;
    setReason(dialog, "Approved by operations");
    const confirm = Array.from(dialog.querySelectorAll("button")).at(-1)!;

    act(() => {
      (confirm as HTMLElement).click();
      (confirm as HTMLElement).click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(dialog.getAttribute("aria-busy")).toBe("true");
    expect((dialog.querySelector("button") as HTMLButtonElement).disabled).toBe(true);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      (view.querySelector(".fixed.inset-0") as HTMLElement).click();
    });
    expect(view.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => settle({ status: "failed", message: "Try again." }));
  });

  it("keeps the reason and neutral message when step-up is cancelled", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ status: "step_up_cancelled" });
    const view = mount(onConfirm);
    click(view.querySelector("button")!);
    const dialog = view.querySelector('[role="dialog"]')!;
    setReason(dialog, "Security review");
    await act(async () => (Array.from(dialog.querySelectorAll("button")).at(-1) as HTMLButtonElement).click());
    expect(view.querySelector('[role="status"]')?.textContent).toBe("Verification was cancelled — nothing was changed.");
    expect((view.querySelector("textarea") as HTMLTextAreaElement).value).toBe("Security review");
  });

  it("resets the reason when changing tenants", () => {
    const view = mount(vi.fn().mockResolvedValue({ status: "failed", message: "Failed." }));
    click(view.querySelectorAll("button")[0]);
    setReason(view.querySelector('[role="dialog"]')!, "Tenant A reason");
    click(view.querySelectorAll("button")[1]);
    expect((view.querySelector("textarea") as HTMLTextAreaElement).value).toBe("");
  });

  it("closes on idle Escape, restores opener focus, and exposes an accessible name", () => {
    const view = mount(vi.fn().mockResolvedValue({ status: "succeeded" }));
    const opener = view.querySelector("button")!;
    opener.focus();
    click(opener);
    const dialog = view.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog.querySelector(`#${dialog.getAttribute("aria-labelledby")}`)?.textContent).toBe("Reactivate A?");
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("renders translated Arabic confirmation and grid copy without raw message keys", () => {
    const config: ConfirmConfig = {
      operationKey: "tenant.reactivate:ar",
      title: "إعادة تفعيل المؤسسة؟",
      onConfirm: async () => ({ status: "succeeded" }),
    };
    const dialog = renderDialog("ar", arMessages, config);
    expect(dialog).toContain("تأكيد");
    expect(dialog).not.toContain("confirmDialog.");

    const grid = renderToStaticMarkup(
      <NextIntlClientProvider locale="ar" messages={arMessages as AbstractIntlMessages}>
        <AdminDataGrid
          heading="المؤسسات"
          columns={[{ key: "id", label: "المعرّف", cell: (row: { id: string }) => row.id }]}
          fetcher={async () => ({ rows: [], nextCursor: null, prevCursor: null, total: 0, offset: 1, hiddenColumns: [], missingSources: [], asOf: new Date().toISOString() })}
          rowName={(row: { id: string }) => row.id}
        />
      </NextIntlClientProvider>,
    );
    expect(grid).toContain("جارٍ تحميل البيانات");
    expect(grid).not.toContain("adminDataGrid.");
  });
});
