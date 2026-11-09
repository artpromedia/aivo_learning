// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { EMPTY_QUERY, type GridFetcher } from "@aivo/admin-contracts/grid";
import { PLATFORM_ADMIN_ROLES, assignableOperatorRoles } from "@aivo/security";
import type { GridColumn, GridRowAction } from "@/components/ui/AdminDataGrid";
import { parseAssignableRolesResponse, type AssignableRoles } from "@/lib/platform-api/operator-access";
import {
  DIRECTORY_CONTRACT,
  OPERATION_CONTRACT,
  PENDING_OPERATION_KEY,
  type AccessRow,
} from "@/lib/platform-api/operator-lifecycle";
import enMessages from "../../../../../messages/en.json";
import { scopedClientMessages } from "@/i18n/messages";

/**
 * D04 lifecycle UI against the PROPOSED v1 identity contracts. The real
 * directory fetcher, parsers, bffMutate transport and pending-operation
 * journal run; only the network (`fetch`), the grid shell and the step-up
 * factor ceremony are replaced. This is contract-conformance evidence for
 * the frontend, not evidence that the backend exists.
 */

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;
const net = vi.hoisted(() => ({ handlers: [] as Array<{ match: (url: string, init?: RequestInit) => boolean; respond: Handler }>, calls: [] as Array<{ url: string; init?: RequestInit }> }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({
    fetcher,
    columns,
    rowActions,
    reloadKey,
  }: {
    fetcher: GridFetcher<AccessRow>;
    columns: GridColumn<AccessRow>[];
    rowActions: (row: AccessRow) => GridRowAction<AccessRow>[];
    reloadKey: number;
  }) => {
    const [rows, setRows] = useState<AccessRow[]>([]);
    useEffect(() => {
      let mounted = true;
      void fetcher(EMPTY_QUERY).then((page) => {
        if (mounted) setRows([...page.rows]);
      }).catch(() => {
        if (mounted) setRows([]);
      });
      return () => { mounted = false; };
    }, [fetcher, reloadKey]);
    return createElement(
      "div",
      { "data-testid": "grid" },
      ...rows.map((row) => createElement(
        "section",
        { key: row.id, "data-row": row.id },
        ...columns.map((column) => createElement("div", { key: column.key }, column.cell(row))),
        ...rowActions(row).map((action) => createElement(
          "button",
          { key: action.label, onClick: () => action.onSelect(row) },
          action.label,
        )),
      )),
    );
  },
}));

vi.mock("@/components/auth/StepUpDialog", () => ({
  StepUpDialog: ({ onElevated, onClose }: { onElevated: (token: string) => Promise<void>; onClose?: () => void }) =>
    createElement("div", null,
      createElement("button", { onClick: () => void onElevated("step-up-grant") }, "Elevate"),
      createElement("button", { onClick: () => onClose?.() }, "Cancel verification")),
}));

import { AccessClient } from "../AccessClient";

const SELF = "operator-self";
const SCOPE = `${SELF}:PLATFORM_ADMIN:*`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const future = () => new Date(Date.now() + 10 * 60_000).toISOString();

function grant(action: string, targetId: string | null, version: string | null = "v7", extra: Record<string, unknown> = {}) {
  return {
    action,
    allowed: true,
    actorId: SELF,
    targetId,
    targetVersion: targetId ? version : null,
    expiresAt: future(),
    stepUp: "role.change",
    ...(action === "role_change" || action === "invite_create" ? { roles: ["SUPPORT", "FINANCE", "PLATFORM_ADMIN"] } : {}),
    ...extra,
  };
}

function v1Row(id: string, role: string, actions: unknown[], extra: Record<string, unknown> = {}) {
  return {
    id,
    email: `${id}@example.test`,
    name: `Operator ${id}`,
    role,
    version: "v7",
    accountState: "active",
    privilegedSeat: role === "PLATFORM_ADMIN",
    invitation: null,
    lastLoginAt: null,
    actions,
    ...extra,
  };
}

function directory(rows: unknown[], extra: Record<string, unknown> = {}) {
  return {
    contractVersion: DIRECTORY_CONTRACT,
    actorId: SELF,
    asOf: new Date().toISOString(),
    rows,
    nextCursor: null,
    prevCursor: null,
    total: rows.length,
    filters: { roles: [...PLATFORM_ADMIN_ROLES] },
    create: null,
    ...extra,
  };
}

function receipt(key: string, action: string, targetId: string, extra: Record<string, unknown> = {}) {
  return {
    contractVersion: OPERATION_CONTRACT,
    operation: {
      operationId: `op-${key}`,
      idempotencyKey: key,
      action,
      actorId: SELF,
      targetId,
      persistence: "committed",
      replayed: false,
      targetVersion: "v8",
      accountState: "active",
      role: "SUPPORT",
      invitation: null,
      delivery: { state: "none", reason: null, retryable: false },
      sessions: { state: "none", count: null },
      receiptPath: `/receipts/op-${key}`,
      ...extra,
    },
  };
}

function on(match: (url: string, init?: RequestInit) => boolean, respond: Handler) {
  net.handlers.push({ match, respond });
}
const isDirectory = (url: string) => url.startsWith("/api/bff/identity/api/admin/staff?");
const isLifecycle = (id: string) => (url: string, init?: RequestInit) => url === `/api/bff/identity/api/admin/staff/${id}/lifecycle` && init?.method === "POST";
const isInvite = (url: string, init?: RequestInit) => url === "/api/bff/identity/api/admin/staff/invitations" && init?.method === "POST";
const isReceipt = (url: string) => url.startsWith("/api/bff/identity/api/admin/staff/operations/");
const posts = () => net.calls.filter((call) => call.init?.method === "POST");
const header = (call: { init?: RequestInit }, name: string) => (call.init?.headers as Record<string, string> | undefined)?.[name];

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  net.handlers = [];
  net.calls = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    net.calls.push({ url, init });
    // Last registered handler wins so a test can change the server's answer.
    for (let i = net.handlers.length - 1; i >= 0; i -= 1) {
      if (net.handlers[i].match(url, init)) return net.handlers[i].respond(url, init);
    }
    throw new Error(`unexpected fetch ${init?.method ?? "GET"} ${url}`);
  }));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function contractRoles(): AssignableRoles {
  return parseAssignableRolesResponse({ roles: assignableOperatorRoles() });
}

function tree(selfId = SELF, scope = SCOPE, canProvision = true) {
  return (
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={scopedClientMessages(enMessages, ["operationReceipt"]) as AbstractIntlMessages}>
      <AccessClient
        canManage
        canProvision={canProvision}
        selfId={selfId}
        actorScope={scope}
        assignableRoles={contractRoles()}
        operator={{ name: "Admin User", email: "admin@example.test", initials: "AU" }}
        matrix={[]}
        roleCols={[]}
      />
    </NextIntlClientProvider>
  );
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount(rows: unknown[], extra: Record<string, unknown> = {}, opts: { canProvision?: boolean } = {}) {
  on(isDirectory, () => json(directory(rows, extra)));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(tree(SELF, SCOPE, opts.canProvision ?? true));
  });
  await flush();
}

function buttons(scope: ParentNode = document) {
  return Array.from(scope.querySelectorAll("button"));
}
function button(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = buttons(scope).find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Button not found: ${label} in ${scope === document ? "document" : "scope"}`);
  return found;
}
function rowEl(id: string) {
  const el = document.querySelector(`[data-row="${id}"]`);
  if (!el) throw new Error(`row ${id} missing`);
  return el;
}
async function click(label: string, scope?: ParentNode) {
  await act(async () => button(label, scope).click());
  await flush();
}
async function changeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function giveReason(reason = "Access review") {
  await changeValue(document.querySelector('[role="dialog"] textarea')!, reason);
}

describe("operator lifecycle v1 — server-granted actions", () => {
  it("offers actions for each of the nine roles only where the server granted them", async () => {
    const rows = PLATFORM_ADMIN_ROLES.flatMap((role) => [
      v1Row(`yes-${role}`, role, [grant("suspend", `yes-${role}`), grant("revoke_sessions", `yes-${role}`)]),
      v1Row(`no-${role}`, role, [grant("suspend", `no-${role}`, "v7", { allowed: false, denial: "insufficient_permission" })], { manageable: true }),
    ]);
    await mount(rows);
    for (const role of PLATFORM_ADMIN_ROLES) {
      expect(buttons(rowEl(`yes-${role}`)).map((b) => b.textContent)).toEqual(["Suspend", "Sign out everywhere"]);
      expect(buttons(rowEl(`no-${role}`))).toHaveLength(0);
      expect(rowEl(`no-${role}`).textContent).toContain("The identity service doesn’t allow this change for your account.");
    }
    expect(document.body.textContent).not.toContain("Not available yet");
  });

  it("never honours grants bound to another actor, a stale version or an expired window", async () => {
    await mount([
      v1Row("other-actor", "SUPPORT", [grant("suspend", "other-actor", "v7", { actorId: "someone-else" })]),
      v1Row("stale", "SUPPORT", [grant("suspend", "stale", "v6")]),
      v1Row("expired", "SUPPORT", [grant("suspend", "expired", "v7", { expiresAt: new Date(Date.now() - 1000).toISOString() })]),
    ]);
    for (const id of ["other-actor", "stale", "expired"]) expect(buttons(rowEl(id))).toHaveLength(0);
  });

  it("keeps the self guard and the client permission gate even when the server grants", async () => {
    await mount([v1Row(SELF, "PLATFORM_ADMIN", [grant("suspend", SELF)])]);
    expect(buttons(rowEl(SELF))).toHaveLength(0);
    expect(rowEl(SELF).textContent).toContain("You can't change your own access here.");
    act(() => root?.unmount());
    container?.remove();
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])], {}, { canProvision: false });
    expect(buttons(rowEl("op-2"))).toHaveLength(0);
  });

  it("shows last-admin and privileged-seat restrictions and never offers PLATFORM_ADMIN as a role", async () => {
    await mount([
      v1Row("last", "PLATFORM_ADMIN", [grant("suspend", "last", "v7", { allowed: false, denial: "last_admin" })]),
      v1Row("seat", "PLATFORM_ADMIN", [grant("role_change", "seat")]),
      v1Row("op-2", "SUPPORT", [grant("role_change", "op-2")]),
    ]);
    expect(rowEl("last").textContent).toContain("This is the last active administrator seat");
    expect(buttons(rowEl("last"))).toHaveLength(0);
    expect(buttons(rowEl("seat"))).toHaveLength(0);
    await click("Change role", rowEl("op-2"));
    const options = Array.from(document.querySelectorAll('[role="dialog"] option')).map((o) => o.getAttribute("value"));
    expect(options).toEqual(["FINANCE"]);
  });
});

describe("operator lifecycle v1 — mutations", () => {
  it("changes a role with expected version, idempotency key and step-up passthrough, confirmed only by the receipt", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("role_change", "op-2")])]);
    let attempt = 0;
    on(isLifecycle("op-2"), (_url, init) => {
      attempt += 1;
      if (attempt === 1) return json({ error: "step_up_required" }, 401);
      const key = (init!.headers as Record<string, string>)["idempotency-key"];
      return json(receipt(key, "role_change", "op-2", { role: "FINANCE" }));
    });
    await click("Change role", rowEl("op-2"));
    await giveReason("Moved to billing");
    await click("Confirm");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toContain("Moved to billing");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).not.toContain("step-up-grant");
    await click("Elevate");
    const [first, second] = posts();
    expect(JSON.parse(String(first.init!.body))).toEqual({
      contractVersion: "platform-staff-lifecycle.v1",
      action: "role_change",
      expectedVersion: "v7",
      reason: "Moved to billing",
      role: "FINANCE",
    });
    expect(second.init!.body).toBe(first.init!.body);
    expect(header(first, "idempotency-key")).toBeTruthy();
    expect(header(second, "idempotency-key")).toBe(header(first, "idempotency-key"));
    expect(header(first, "x-step-up-token")).toBeUndefined();
    expect(header(second, "x-step-up-token")).toBe("step-up-grant");
    expect(document.body.textContent).toContain("Saved by the identity service.");
    expect(document.body.textContent).toContain(`Reference op-${header(first, "idempotency-key")}`);
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBeNull();
  });

  it("refuses a stale version without applying and refreshes the directory", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "version conflict", code: "VERSION_CONFLICT", currentVersion: "v8" }, 409));
    const directoryCalls = () => net.calls.filter((c) => isDirectory(c.url)).length;
    const before = directoryCalls();
    await click("Suspend", rowEl("op-2"));
    await giveReason();
    await click("Confirm");
    expect(document.body.textContent).toContain("This operator changed after the list loaded, so nothing was changed.");
    expect(document.body.textContent).not.toContain("Saved by the identity service.");
    expect(directoryCalls()).toBeGreaterThan(before);
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBeNull();
  });

  it("surfaces self and last-admin refusals from the server inside the dialog", async () => {
    await mount([v1Row("op-2", "PLATFORM_ADMIN", [grant("suspend", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "last admin", code: "LAST_ADMIN" }, 409));
    await click("Suspend", rowEl("op-2"));
    await giveReason();
    await click("Confirm");
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent)
      .toBe("This is the last active administrator seat, so it can’t be changed.");
    on(isLifecycle("op-2"), () => json({ error: "self", code: "SELF_ACTION" }, 403));
    await click("Confirm");
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe("You can’t change your own access.");
  });

  it("after a step-up expiry, 'Verify again' re-sends the same request under the same key", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("revoke_sessions", "op-2")])]);
    let attempt = 0;
    on(isLifecycle("op-2"), (_url, init) => {
      attempt += 1;
      if (attempt === 1 || attempt === 3) return json({ error: "step_up_required" }, 401);
      if (attempt === 2) return json({ error: "expired", code: "STEP_UP_EXPIRED" }, 403);
      const key = (init!.headers as Record<string, string>)["idempotency-key"];
      return json(receipt(key, "revoke_sessions", "op-2", { sessions: { state: "revoked", count: 3 } }));
    });
    await click("Sign out everywhere", rowEl("op-2"));
    await giveReason("Lost laptop");
    await click("Confirm");
    await click("Elevate");
    expect(document.body.textContent).toContain("Your verification expired or was refused before the change was applied.");
    await click("Verify again");
    await click("Elevate");
    const keys = posts().map((call) => header(call, "idempotency-key"));
    expect(keys).toHaveLength(4);
    expect(new Set(keys).size).toBe(1);
    expect(new Set(posts().map((call) => call.init!.body)).size).toBe(1);
    expect(document.body.textContent).toContain("Active sessions ended: 3.");
  });

  it("an unknown outcome is journaled and recovered by receipt lookup, then resent with the same key", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "upstream" }, 502));
    await click("Suspend", rowEl("op-2"));
    await giveReason("Contract ended");
    await click("Confirm");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain("We couldn’t confirm whether this change was applied");
    expect(buttons(rowEl("op-2"))).toHaveLength(0);
    const journal = JSON.parse(sessionStorage.getItem(PENDING_OPERATION_KEY)!);
    const key = journal.idempotencyKey as string;
    expect(journal.actorScope).toBe(SCOPE);

    on(isReceipt, () => json({ error: "no record", code: "OPERATION_NOT_FOUND" }, 404));
    await click("Check status");
    expect(net.calls.at(-1)!.url).toBe(`/api/bff/identity/api/admin/staff/operations/${key}`);
    expect(document.body.textContent).toContain("The identity service has no record of this request.");
    on(isLifecycle("op-2"), () => json(receipt(key, "suspend", "op-2", { accountState: "suspended", replayed: false })));
    await click("Send the same request again");
    expect(posts()).toHaveLength(2);
    expect(header(posts()[1], "idempotency-key")).toBe(key);
    expect(posts()[1].init!.body).toBe(posts()[0].init!.body);
    expect(document.body.textContent).toContain("Saved by the identity service.");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBeNull();
  });

  it("cancelling step-up on a same-key resend keeps the uncertain journal; only a receipt may clear it", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "upstream" }, 502));
    await click("Suspend", rowEl("op-2"));
    await giveReason("Contract ended");
    await click("Confirm");
    const key = JSON.parse(sessionStorage.getItem(PENDING_OPERATION_KEY)!).idempotencyKey as string;
    on(isReceipt, () => json({ error: "no record", code: "OPERATION_NOT_FOUND" }, 404));
    await click("Check status");
    on(isLifecycle("op-2"), () => json({ error: "step_up_required" }, 401));
    await click("Send the same request again");
    await click("Cancel verification");
    expect(JSON.parse(sessionStorage.getItem(PENDING_OPERATION_KEY)!).idempotencyKey).toBe(key);
    expect(document.body.textContent).toContain("The earlier request is still unconfirmed");
    expect(document.body.textContent).not.toContain("nothing was changed");
    expect(buttons(rowEl("op-2"))).toHaveLength(0);
  });

  it.each([
    [401, "SESSION_EXPIRED"],
    [403, "Forbidden"],
    [409, "VERSION_CONFLICT"],
    [409, "IDEMPOTENCY_KEY_REUSED"],
    [404, "NOT_FOUND"],
    [422, "VALIDATION"],
  ])("a %s %s on a resend cannot resolve an earlier uncertain write", async (status, code) => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "upstream" }, 502));
    await click("Suspend", rowEl("op-2"));
    await giveReason("Contract ended");
    await click("Confirm");
    const journal = sessionStorage.getItem(PENDING_OPERATION_KEY);
    on(isReceipt, () => json({ error: "no record", code: "OPERATION_NOT_FOUND" }, 404));
    await click("Check status");
    on(isLifecycle("op-2"), () => json({ error: code, code }, status));
    await click("Send the same request again");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBe(journal);
    expect(posts()[1].init!.body).toBe(posts()[0].init!.body);
    expect(header(posts()[1], "idempotency-key")).toBe(header(posts()[0], "idempotency-key"));
    expect(document.body.textContent).not.toContain("Saved by the identity service.");
  });

  it("a found receipt resolves the unknown operation without any second write and shows delivery failure", async () => {
    await mount([v1Row("inv-1", "SUPPORT", [grant("invite_resend", "inv-1")], {
      accountState: "invited",
      invitation: { invitationId: "i-1", state: "email_failed", expiresAt: future() },
    })]);
    expect(rowEl("inv-1").textContent).toContain("Invitation email failed");
    on(isLifecycle("inv-1"), () => {
      throw new TypeError("network down");
    });
    await click("Resend invitation", rowEl("inv-1"));
    await giveReason("Mailbox fixed");
    await click("Confirm");
    const key = JSON.parse(sessionStorage.getItem(PENDING_OPERATION_KEY)!).idempotencyKey as string;
    on(isReceipt, () => json(receipt(key, "invite_resend", "inv-1", {
      accountState: "invited",
      invitation: { invitationId: "i-1", state: "email_failed", expiresAt: future() },
      delivery: { state: "failed", reason: "comms_http_502", retryable: true },
    })));
    await click("Check status");
    expect(posts()).toHaveLength(1);
    const alert = Array.from(document.querySelectorAll('[role="alert"]')).find((el) => el.textContent?.includes("The email failed"));
    expect(alert?.textContent).toContain("The email failed (the email service reported an error). The account change itself was saved.");
    expect(alert?.textContent).not.toContain("comms_http_502");
    expect(alert?.textContent).toContain("You can resend the invitation from the operator’s row.");
  });

  it("restores a pending operation only for the same actor scope", async () => {
    sessionStorage.setItem(PENDING_OPERATION_KEY, JSON.stringify({
      v: 1,
      actorScope: SCOPE,
      actorId: SELF,
      idempotencyKey: "kept-key",
      createdAt: new Date().toISOString(),
      label: "Suspend for op-2@example.test",
      request: { kind: "lifecycle", targetId: "op-2", body: { contractVersion: "platform-staff-lifecycle.v1", action: "suspend", expectedVersion: "v7", reason: "r" } },
    }));
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    expect(document.body.textContent).toContain("Suspend for op-2@example.test");
    expect(document.body.textContent).toContain("Resolve the unconfirmed change above before starting another.");
    expect(buttons(rowEl("op-2"))).toHaveLength(0);

    await act(async () => root!.render(tree("operator-b", "operator-b:SUPPORT:support.read")));
    await flush();
    expect(document.body.textContent).not.toContain("Suspend for op-2@example.test");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBeNull();
  });

  it("drops a late response after the actor changes", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])]);
    let release: (value: Response) => void = () => undefined;
    on(isLifecycle("op-2"), () => new Promise<Response>((resolve) => { release = resolve; }));
    await click("Suspend", rowEl("op-2"));
    await giveReason();
    await act(async () => { button("Confirm").click(); });
    await act(async () => root!.render(tree("operator-b", "operator-b:SUPPORT:support.read")));
    await flush();
    const key = header(posts()[0], "idempotency-key")!;
    await act(async () => release(json(receipt(key, "suspend", "op-2"))));
    await flush();
    expect(document.body.textContent).not.toContain("Saved by the identity service.");
  });

  it("refuses an action whose grant expired after the list loaded", async () => {
    // Expire the grant by moving the clock, not by racing a real timer against
    // how long a slow runner takes to render the row.
    const expiresAt = Date.now() + 60_000;
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2", "v7", { expiresAt: new Date(expiresAt).toISOString() })])]);
    await click("Suspend", rowEl("op-2"));
    await giveReason();
    const clock = vi.spyOn(Date, "now").mockReturnValue(expiresAt + 1);
    try {
      await click("Confirm");
      expect(posts()).toHaveLength(0);
      expect(document.body.textContent).toContain("Permission for this action expired.");
    } finally {
      clock.mockRestore();
    }
  });

  it("treats an undeployed lifecycle route as unavailable, never success", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("reset_credential", "op-2")])]);
    on(isLifecycle("op-2"), () => json({ error: "NOT_FOUND", code: "NOT_FOUND" }, 404));
    await click("Reset credential", rowEl("op-2"));
    await giveReason();
    await click("Confirm");
    expect(document.body.textContent).toContain("The identity service doesn’t offer this action yet. Nothing was changed.");
    expect(sessionStorage.getItem(PENDING_OPERATION_KEY)).toBeNull();
  });
});

describe("operator lifecycle v1 — invitations", () => {
  it("creates an invitation with an idempotency key and keeps provider acceptance distinct from delivery", async () => {
    await mount([], { create: grant("invite_create", null) });
    on(isInvite, (_url, init) => {
      const key = (init!.headers as Record<string, string>)["idempotency-key"];
      return json(receipt(key, "invite_create", "new-op", {
        accountState: "invited",
        invitation: { invitationId: "i-9", state: "email_queued", expiresAt: future() },
        delivery: { state: "provider_accepted", reason: null, retryable: false },
      }), 201);
    });
    expect(document.body.textContent).not.toContain("Create operator account");
    await click("Invite operator");
    const roles = Array.from(document.querySelectorAll('[role="dialog"] option')).map((o) => o.getAttribute("value"));
    expect(roles).toEqual(["SUPPORT", "FINANCE"]);
    const inputs = document.querySelectorAll('[role="dialog"] input');
    await changeValue(inputs[0] as HTMLInputElement, "New Operator");
    await changeValue(inputs[1] as HTMLInputElement, "New@Example.test");
    await click("Send invitation");
    expect(JSON.parse(String(posts()[0].init!.body))).toEqual({
      contractVersion: "platform-staff-invitation.v1",
      email: "new@example.test",
      name: "New Operator",
      role: "SUPPORT",
    });
    expect(header(posts()[0], "idempotency-key")).toBeTruthy();
    expect(document.body.textContent).toContain("Invitation email queued — not delivered yet");
    expect(document.body.textContent).toContain("The mail provider accepted the email; inbox delivery isn’t confirmed.");
    expect(document.body.textContent).not.toMatch(/password/i);
  });

  it("shows the server's create denial and no create control", async () => {
    await mount([], { create: { ...grant("invite_create", null), allowed: false, denial: "seat_limit" } });
    expect(document.body.textContent).toContain("Operator creation unavailable");
    expect(document.body.textContent).toContain("No seat is available for this role.");
    expect(buttons().some((b) => b.textContent === "Invite operator")).toBe(false);
  });
});

describe("operator directory contract states", () => {
  it("refuses a directory prepared for another actor", async () => {
    await mount([v1Row("op-2", "SUPPORT", [grant("suspend", "op-2")])], { actorId: "someone-else" });
    expect(document.body.textContent).toContain("The directory was prepared for a different account");
    expect(document.querySelector('[data-row="op-2"]')).toBeNull();
    expect(document.body.textContent).not.toContain("Invite operator");
  });
});
