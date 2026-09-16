// @vitest-environment jsdom
/**
 * AccountDeletionSection (store compliance — Apple 5.1.1(v) + Play policy):
 *   • the pending card renders ONLY from GET /api/account/deletion-request —
 *     both on load and after a successful POST (re-read, never optimistic);
 *   • the type-to-confirm dialog gates the request on the exact confirm word;
 *   • a failed POST surfaces the server error and does NOT flip to pending;
 *   • a pending request offers cancel; processing explains why it cannot.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AccountDeletionRequestView } from "@/lib/api";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const raw = lookup(`${ns}.${key}`);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      t.raw = (key: string) => lookup(`${ns}.${key}`);
      return t;
    },
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const toastSpy = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

const getMock = vi.fn();
const postMock = vi.fn();
const cancelMock = vi.fn();
vi.mock("@/lib/api", () => ({
  getAccountDeletionRequest: () => getMock(),
  requestAccountDeletion: () => postMock(),
  cancelAccountDeletionRequest: () => cancelMock(),
}));

import { AccountDeletionSection } from "./AccountDeletionSection";

const OPEN: AccountDeletionRequestView = {
  id: "req-1",
  status: "pending",
  scope: "account",
  requestedAt: "2026-07-30T10:00:00.000Z",
  reason: null,
  cancelledAt: null,
};
const ok = (data: unknown) => Promise.resolve({ status: "success", data });
/** A realistic failure envelope: services return a structured CODE, and the
 *  code — not the message — is what the UI is allowed to present. */
const err = (message: string, code = "SVC_429") =>
  Promise.resolve({ status: "error", error: { code, message, ref: "AIVO-X" } });
const tick = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  toastSpy.mockReset();
  getMock.mockReset();
  postMock.mockReset();
  cancelMock.mockReset();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
  await tick();
}
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const buttonByText = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);

describe("AccountDeletionSection", () => {
  it("renders the pending card from GET on load (requested date + cancel)", async () => {
    getMock.mockReturnValue(ok(OPEN));
    await render(<AccountDeletionSection />);
    expect(document.body.textContent).toContain("Account deletion requested");
    expect(buttonByText("Cancel deletion request")).toBeTruthy();
    // No delete entry point while a request is open.
    expect(buttonByText("Delete my account")).toBeUndefined();
  });

  it("processing: cancel control is replaced by an explanation (reason, not a silent disable)", async () => {
    getMock.mockReturnValue(ok({ ...OPEN, status: "processing" }));
    await render(<AccountDeletionSection />);
    expect(buttonByText("Cancel deletion request")).toBeUndefined();
    expect(document.body.textContent).toContain("can no longer be cancelled here");
  });

  it("type-to-confirm gates the POST; pending renders only from the re-read GET", async () => {
    getMock.mockReturnValueOnce(ok(null));
    await render(<AccountDeletionSection />);
    expect(document.body.textContent).toContain("What gets removed");

    click(buttonByText("Delete my account")!);
    await tick();
    const confirm = buttonByText("Request deletion")!;
    expect(confirm).toBeTruthy();
    expect((confirm as HTMLButtonElement).disabled).toBe(true); // nothing typed yet
    expect(postMock).not.toHaveBeenCalled();

    const input = document.querySelector<HTMLInputElement>("input[placeholder='DELETE']")!;
    const setValue = (v: string) =>
      act(() => {
        const proto = Object.getPrototypeOf(input) as object;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
        setter.call(input, v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    setValue("delete"); // case-sensitive → still gated
    expect((buttonByText("Request deletion") as HTMLButtonElement).disabled).toBe(true);
    setValue("DELETE");
    expect((buttonByText("Request deletion") as HTMLButtonElement).disabled).toBe(false);

    postMock.mockReturnValue(ok({ ...OPEN, alreadyRequested: false }));
    getMock.mockReturnValue(ok(OPEN)); // the re-read that is allowed to flip the UI
    click(buttonByText("Request deletion")!);
    await tick();
    await tick();
    expect(postMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls.length).toBeGreaterThanOrEqual(2); // initial + re-read
    expect(document.body.textContent).toContain("Account deletion requested");
    expect(toastSpy).toHaveBeenCalledWith("Deletion request received.", { tone: "success" });
  });

  it("a failed POST explains the failure and never fakes the pending state", async () => {
    getMock.mockReturnValue(ok(null));
    await render(<AccountDeletionSection />);
    click(buttonByText("Delete my account")!);
    await tick();
    const input = document.querySelector<HTMLInputElement>("input[placeholder='DELETE']")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")!.set!;
      setter.call(input, "DELETE");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    postMock.mockReturnValue(err("Too many requests — slow down"));
    click(buttonByText("Request deletion")!);
    await tick();
    await tick();
    // Reviewed copy for the rate-limit code; the service's own sentence must
    // not reach the account holder as product text.
    expect(document.body.textContent).toContain("Too many attempts.");
    expect(document.body.textContent).not.toContain("Too many requests — slow down");
    expect(document.body.textContent).not.toContain("Account deletion requested");
  });

  it("cancel calls DELETE and re-reads: the section returns to the request state", async () => {
    getMock.mockReturnValueOnce(ok(OPEN));
    await render(<AccountDeletionSection />);
    cancelMock.mockReturnValue(ok({ ...OPEN, status: "cancelled" }));
    getMock.mockReturnValue(ok(null)); // re-read shows no open request
    click(buttonByText("Cancel deletion request")!);
    await tick();
    await tick();
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("What gets removed");
    expect(toastSpy).toHaveBeenCalledWith("Deletion request cancelled — your account stays active.", { tone: "success" });
  });
});
