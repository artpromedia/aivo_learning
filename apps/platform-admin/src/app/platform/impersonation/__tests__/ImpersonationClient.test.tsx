// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages, loadMessages } from "@/i18n/messages";
import { ImpersonationClient } from "../ImpersonationClient";
import { endImpersonationSession } from "@/lib/platform-api";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";

vi.mock("@/lib/platform-api", () => ({ endImpersonationSession: vi.fn() }));
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: async (_operation: string, _title: string, attempt: (token: string) => Promise<unknown>) => attempt("step-up-token"), node: null }) }));
vi.mock("@/components/ui/AdminDataGrid", () => ({ AdminDataGrid: ({ heading, emptyTitle, emptyBody, rowActions }: { heading: string; emptyTitle: string; emptyBody: string; rowActions: (row: unknown) => { label: string; onSelect: (row: unknown) => void }[] }) => {
  const row = { id: "session-1", actor: "Operator", subject: "Learner", status: "active" };
  const action = rowActions(row)[0]!;
  return <section><h2>{heading}</h2><p>{emptyTitle}</p><p>{emptyBody}</p><button onClick={() => action.onSelect(row)}>{action.label}</button></section>;
} }));
vi.mock("@/components/ui/ConfirmDialog", () => ({ ConfirmDialog: ({ config }: { config: ConfirmConfig | null }) => config ? <div role="dialog"><h3>{config.title}</h3><p>{config.body}</p><button onClick={() => config.onConfirm("SUP-1234")}>{config.confirmLabel}</button></div> : null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.clearAllMocks(); });
async function mount() {
  const messages = await loadMessages("de");
  const t = createTranslator({ locale: "de", messages, namespace: "platformB.impersonation.client" });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(messages, ["impersonation"]) as AbstractIntlMessages} onError={error => { throw error; }}><ImpersonationClient canManage operator={{ name: "Operator", email: "op@example.test", initials: "OP" }} /></NextIntlClientProvider>));
  expect(host.textContent).toContain(t("allSessions"));
  expect(host.textContent).toContain(t("noImpersonationSessions"));
  await act(async () => host!.querySelector("button")!.click());
  const dialog = host.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain(t("endBody", { actor: "Operator", subject: "Learner" }));
  await act(async () => dialog.querySelector("button")!.click());
  expect(endImpersonationSession).toHaveBeenCalledWith("session-1", "SUP-1234", "step-up-token");
  return { page: host, t };
}
describe("localized impersonation controls with scoped client messages", () => {
  it.each([false, true])("renders successful receipt (already ended: %s)", async alreadyEnded => {
    vi.mocked(endImpersonationSession).mockResolvedValue({ status: "success", data: { ended: true, sessionId: "session-1", alreadyEnded } });
    const { page, t } = await mount();
    expect(page.querySelector('[role="status"]')?.textContent).toBe(t(alreadyEnded ? "alreadyEndedReceipt" : "endedReceipt", { id: "session-1" }));
  });
  it("renders an unchanged-state error without translating the API code", async () => {
    vi.mocked(endImpersonationSession).mockResolvedValue({ status: "error", error: "UNREACHABLE" });
    const { page, t } = await mount();
    expect(page.querySelector('[role="alert"]')?.textContent).toBe(t("endFailure", { id: "session-1", error: "UNREACHABLE" }));
  });
  it("does not claim completion while step-up is required", async () => {
    vi.mocked(endImpersonationSession).mockResolvedValue({ status: "error", error: "step_up_required" });
    const { page } = await mount();
    expect(page.querySelector('[role="status"]')).toBeNull();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });
});
