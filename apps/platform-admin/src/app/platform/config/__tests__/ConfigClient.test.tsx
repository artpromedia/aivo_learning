// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";
import { ConfigClient } from "../ConfigClient";

/**
 * Platform configuration console on workforce authority (API064). Every response here is a
 * synthetic owner document shaped exactly like admin-svc / identity-svc answer; nothing the
 * page renders is produced by the page itself.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { verifyAction } = vi.hoisted(() => ({ verifyAction: vi.fn(async (_hash: unknown) => "00000000-0000-4000-8000-0000000000aa") }));
vi.mock("@/components/workforce/api", async (original) => ({
  ...(await original<typeof import("@/components/workforce/api")>()),
  verifyAction,
}));

const copy = messages.platformB.configWork;
const CHANGES = "/api/staff/v1/operations/config/changes";
const APPROVAL = "00000000-0000-4000-8000-000000000003";
const HASH = "b".repeat(64);
const me = (permissions: string[], role = "sys") => ({
  staffId: "00000000-0000-4000-8000-000000000001", activeRole: role, permissions, scopeKeys: ["platform"], mfaAt: Date.now(),
  assignments: [], assignment: { id: "00000000-0000-4000-8000-000000000002", kind: "permanent" },
  principal: { epoch: 1, expiresAtMs: Date.now() + 3600000, lastActiveAtMs: Date.now(), authenticatedAtMs: Date.now() },
});
const maker = me(["settings.view", "settings.edit"]);
const domain = {
  key: "platform-limits", label: "Platform limits", version: 2, values: { maxFileUploadMb: "10" }, maskedFields: [],
  history: [{ version: 2, appliedAt: "2026-11-24T10:00:00.000Z", rolledBackTo: null }, { version: 1, appliedAt: "2026-11-23T10:00:00.000Z", rolledBackTo: null }],
};
const pending = { state: "pending_review", approvalId: APPROVAL, actionHash: HASH, expiresAt: "2026-11-25T12:00:00.000Z",
  domain: "platform-limits", operation: "apply", baseVersion: 2, requiredReviewerCount: 1 };
const receipt = {
  receiptVersion: "staff-config-change/v1", operationId: APPROVAL, approvalId: APPROVAL, domain: "platform-limits", operation: "apply",
  version: 3, previousVersion: 2, rolledBackTo: null, changeRef: "CHG-7", diff: [{ field: "maxFileUploadMb", before: "10", after: "12", masked: false }],
  appliedAt: "2026-11-25T11:00:00.000Z", auditEventId: "00000000-0000-4000-8000-0000000000ee", auditEventHash: "c".repeat(64),
  auditSequence: "41", policyVersion: "workforce.v1",
};
const approvedItem = { id: APPROVAL, kind: "settings", maker_id: maker.staffId, payload_hash: HASH, decision: "approve", consumed_at: null,
  expires_at: new Date(Date.now() + 600000).toISOString(),
  config_change: { domain: "platform-limits", operation: "apply", baseVersion: 2, values: { maxFileUploadMb: 12 }, toVersion: null,
    justification: "Raise the upload cap", changeRef: "CHG-7", appliedVersion: null } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Route = (url: string, init?: RequestInit) => Response | undefined;
function stub(routes: { me?: unknown; meStatus?: number; registry?: unknown; registryStatus?: number; approvals?: unknown[]; change?: Route }) {
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/staff/v1/me") return json(routes.me ?? {}, routes.meStatus ?? 200);
    if (url === "/api/staff/v1/approvals") return json({ items: routes.approvals ?? [] });
    if (url.endsWith("/validate")) return json({ ok: true, errors: [] });
    if (url === "/api/bff/admin/api/admin-svc/platform-config") return json(routes.registry ?? { domains: [domain] }, routes.registryStatus ?? 200);
    if (url === CHANGES) return routes.change?.(url, init) ?? json({ error: "policy_owner_unavailable" }, 503);
    throw new Error("unexpected request " + url);
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
const changeCalls = (fetcher: ReturnType<typeof stub>) => fetcher.mock.calls.filter(([url]) => String(url) === CHANGES);
const legacyCalls = (fetcher: ReturnType<typeof stub>) =>
  fetcher.mock.calls.filter(([url]) => /platform-config\/[^/]+\/(apply|rollback)$/.test(String(url)));

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove(); host = null; root = null;
  vi.unstubAllGlobals(); vi.clearAllMocks();
});
async function mount(node: ReactNode) {
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale="en" messages={messages}>{node}</NextIntlClientProvider>));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host;
}
async function click(text: string, within: ParentNode = document) {
  const button = Array.from(within.querySelectorAll("button")).find((b) => b.textContent?.trim() === text);
  expect(button, text).toBeDefined();
  await act(async () => button!.click());
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
async function type(element: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const dialog = () => document.querySelector('[role="dialog"]')!;
async function draftAndSubmit(el: HTMLElement) {
  await click(copy.draftChange);
  await type(el.querySelector("input")!, "12");
  await click(copy.validate);
  const fields = el.querySelectorAll("input");
  await type(fields[1], "Raise the upload cap");
  await type(fields[2], "CHG-7");
  await click(copy.proposeLabel);
  await click(copy.proposeLabel, dialog());
}

describe("ConfigClient workforce states", () => {
  it("asks a console session without a workforce sign-in to sign in and reads nothing else", async () => {
    const fetcher = stub({ meStatus: 401, me: { error: "workforce_session_required" } });
    const el = await mount(<ConfigClient />);
    expect(el.textContent).toContain(copy.signInTitle);
    expect(el.querySelector('a[href="/login"]')?.textContent).toBe(copy.signIn);
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual(["/api/staff/v1/me"]);
  });

  it("refuses an assignment without configuration access", async () => {
    stub({ me: me(["reports.view"], "ops") });
    const el = await mount(<ConfigClient />);
    expect(el.textContent).toContain(copy.refusedTitle);
    expect(el.textContent).not.toContain(domain.label);
  });

  it("shows the registry read-only to a viewer, with history and no change controls", async () => {
    const fetcher = stub({ me: me(["settings.view"], "ops") });
    const el = await mount(<ConfigClient />);
    expect(el.textContent).toContain(copy.readOnly);
    expect(el.textContent).toContain(domain.label);
    expect(el.textContent).toContain(copy.versionHistory);
    expect(Array.from(el.querySelectorAll("button")).some((b) => b.textContent?.includes(copy.draftChange))).toBe(false);
    expect(fetcher.mock.calls.some(([url]) => String(url) === "/api/staff/v1/approvals")).toBe(false);
  });

  it("keeps an unavailable registry in its error state until a retry reads it", async () => {
    const fetcher = stub({ me: maker, registryStatus: 503, registry: { error: "workforce_inventory_unavailable" } });
    const el = await mount(<ConfigClient />);
    expect(el.textContent).toContain(copy.loadFailedBody);
    stub({ me: maker });
    await click(copy.retry);
    expect(el.textContent).toContain(domain.label);
    expect(fetcher).toHaveBeenCalled();
  });

  it("validates, then submits the exact drafted change for independent review", async () => {
    const fetcher = stub({ me: maker, change: () => json(pending, 202) });
    const el = await mount(<ConfigClient />);
    await draftAndSubmit(el);
    const [[, init]] = changeCalls(fetcher);
    expect(JSON.parse(String(init!.body))).toEqual({ operation: "apply", domain: "platform-limits", baseVersion: 2,
      values: { maxFileUploadMb: "12" }, justification: "Raise the upload cap", changeRef: "CHG-7" });
    expect(new Headers(init!.headers).get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Headers(init!.headers).get("x-step-up-handle")).toBeNull();
    expect(el.textContent).toContain(APPROVAL);
    expect(legacyCalls(fetcher)).toHaveLength(0);
  });

  it("asks for a fresh verification when the owner requires step-up, then retries", async () => {
    let attempts = 0;
    const fetcher = stub({ me: maker, change: () => (++attempts === 1 ? json({ error: "step_up_required" }, 403) : json(pending, 202)) });
    const el = await mount(<ConfigClient />);
    await draftAndSubmit(el);
    expect(el.textContent).toContain(copy.stepUpTitle);
    await click(copy.verifyAndRetry);
    expect(verifyAction).toHaveBeenCalledTimes(1);
    expect(changeCalls(fetcher)).toHaveLength(2);
    expect(el.textContent).toContain(APPROVAL);
  });

  it("lists pending and approved proposals and applies an approved one with a bound verification and receipt", async () => {
    const pendingItem = { ...approvedItem, id: "00000000-0000-4000-8000-000000000004", decision: null };
    const fetcher = stub({ me: maker, approvals: [approvedItem, pendingItem], change: () => json({ state: "applied", receipt }) });
    const el = await mount(<ConfigClient />);
    expect(el.textContent).toContain(copy.statusPending);
    expect(el.textContent).toContain(copy.statusApproved);
    await click(copy.applyApproved);
    expect(verifyAction).toHaveBeenCalledWith(HASH);
    const [[, init]] = changeCalls(fetcher);
    expect(JSON.parse(String(init!.body))).toEqual({ operation: "apply", domain: "platform-limits", baseVersion: 2,
      values: { maxFileUploadMb: 12 }, justification: "Raise the upload cap", changeRef: "CHG-7", approvalId: APPROVAL });
    expect(new Headers(init!.headers).get("x-step-up-handle")).toBe("00000000-0000-4000-8000-0000000000aa");
    expect(el.textContent).toContain(copy.receiptTitle);
    expect(el.textContent).toContain(copy.receiptApply.replace("{version}", "3").replace("{previous}", "2").replace("{reference}", "CHG-7"));
    expect(el.textContent).toContain(receipt.auditEventId);
  });

  it("submits a rollback as a governed change restoring the selected version", async () => {
    const fetcher = stub({ me: maker, change: () => json({ ...pending, operation: "rollback" }, 202) });
    const el = await mount(<ConfigClient />);
    await click(copy.rollbackVersion.replace("{version}", "1"));
    await type(el.querySelector("input")!, "Restore the reviewed cap");
    await click(copy.rollbackSubmit);
    await click(copy.rollbackSubmit, dialog());
    const [[, init]] = changeCalls(fetcher);
    expect(JSON.parse(String(init!.body))).toEqual({ operation: "rollback", domain: "platform-limits", baseVersion: 2, toVersion: 1,
      justification: "Restore the reviewed cap" });
    expect(legacyCalls(fetcher)).toHaveLength(0);
  });

  it("names refusals, reloads a stale draft and never shows a malformed owner answer as success", async () => {
    let answer = json({ error: "outside_assignment" }, 403);
    stub({ me: maker, change: () => answer });
    const el = await mount(<ConfigClient />);
    await draftAndSubmit(el);
    expect(el.textContent).toContain(copy.refusedAction.replace("{code}", "outside assignment"));
    // A refusal keeps the draft and its entries open; the stale-version answer closes and reloads it.
    answer = json({ error: "version_changed", currentVersion: 3 }, 409);
    await click(copy.proposeLabel);
    await click(copy.proposeLabel, dialog());
    expect(el.textContent).toContain(copy.versionChanged);
    expect(Array.from(el.querySelectorAll("button")).some((b) => b.textContent?.trim() === copy.draftChange)).toBe(true);
    answer = json({ state: "applied", receipt: { version: 9 } });
    await draftAndSubmit(el);
    expect(el.textContent).toContain(copy.unavailableAction);
    expect(el.textContent).not.toContain(copy.receiptTitle);
  });
});
