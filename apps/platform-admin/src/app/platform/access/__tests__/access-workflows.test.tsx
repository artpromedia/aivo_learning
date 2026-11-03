// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import { assignableOperatorRoles } from "@aivo/security";
import { EMPTY_QUERY, type GridFetcher } from "@aivo/admin-contracts/grid";
import type { GridColumn, GridRowAction } from "@/components/ui/AdminDataGrid";
import type { OperatorRow } from "@/lib/platform-api/types";
import { parseAssignableRolesResponse, type AssignableRoles } from "@/lib/platform-api/operator-access";
import { roleLabel as localizedRoleLabel } from "@/lib/rbac/role-labels";
import { scopedClientMessages } from "@/i18n/messages";
import enMessages from "../../../../../messages/en.json";
import deMessages from "../../../../../messages/de.json";

const mocks = vi.hoisted(() => ({
  gridRows: [] as unknown[],
  gridError: null as string | null,
  deactivateOperator: vi.fn(),
  inviteOperator: vi.fn(),
  reactivateOperator: vi.fn(),
  resetOperatorPassword: vi.fn(),
  lookupOperatorByEmail: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/platform-api", () => ({
  deactivateOperator: mocks.deactivateOperator,
  inviteOperator: mocks.inviteOperator,
  reactivateOperator: mocks.reactivateOperator,
  resetOperatorPassword: mocks.resetOperatorPassword,
}));

vi.mock("@/lib/platform-api/operator-access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform-api/operator-access")>();
  return { ...actual, lookupOperatorByEmail: mocks.lookupOperatorByEmail };
});

vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({
    fetcher,
    columns,
    rowActions,
    reloadKey,
    heading,
    emptyTitle,
    emptyBody,
  }: {
    fetcher: GridFetcher<OperatorRow>;
    columns: GridColumn<OperatorRow>[];
    rowActions: (row: OperatorRow) => GridRowAction<OperatorRow>[];
    reloadKey: number;
    heading: string;
    emptyTitle: string;
    emptyBody: string;
  }) => {
    const [rows, setRows] = useState<OperatorRow[]>([]);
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
      null,
      createElement("h2", null, heading),
      ...(rows.length ? [] : [createElement("p", { key: "empty" }, emptyTitle, " ", emptyBody)]),
      ...rows.map((row) => createElement(
        "section",
        { key: row.id },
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
  StepUpDialog: ({ onElevated }: { onElevated: (token: string) => Promise<void> }) =>
    createElement("button", { onClick: () => void onElevated("step-up-grant") }, "Elevate"),
}));

import { AccessClient } from "../AccessClient";

const activeRow = {
  id: "operator-2",
  name: "Other Operator",
  email: "other@example.test",
  role: "SUPPORT",
  status: "active",
  credentialPending: false,
  manageable: true,
  lastActive: "—",
} satisfies OperatorRow;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  mocks.gridRows = [];
  mocks.gridError = null;
  mocks.deactivateOperator.mockReset();
  mocks.inviteOperator.mockReset();
  mocks.reactivateOperator.mockReset();
  mocks.resetOperatorPassword.mockReset();
  mocks.lookupOperatorByEmail.mockReset();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

async function mount({
  roles = { state: "unavailable", reason: "unavailable" } as const,
  rows = [activeRow],
  gridError = null,
  selfId = "operator-self",
  locale = "en",
}: {
  roles?: AssignableRoles;
  rows?: unknown[];
  gridError?: string | null;
  selfId?: string;
  locale?: "en" | "de";
} = {}) {
  mocks.gridRows = rows;
  mocks.gridError = gridError;
  // The real directory fetcher runs against the current (legacy) B07 wire shape.
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (!String(url).startsWith("/api/bff/identity/api/admin/staff?")) throw new Error(`unexpected fetch ${url}`);
    if (mocks.gridError) {
      return new Response(JSON.stringify({ error: "refused" }), { status: Number(mocks.gridError.replace("HTTP_", "")) });
    }
    return new Response(JSON.stringify({ staff: mocks.gridRows }), { status: 200, headers: { "content-type": "application/json" } });
  }));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(accessTree(selfId, roles, locale));
  });
}

function contractAssignableRoles(): Extract<AssignableRoles, { state: "available" }> {
  const parsed = parseAssignableRolesResponse({ roles: assignableOperatorRoles() });
  if (parsed.state !== "available") throw new Error("The shared operator provisioning payload was malformed");
  return parsed;
}

function roleLabel(role: string) {
  const settings = createTranslator({ locale: "en", messages: enMessages, namespace: "settings" });
  return localizedRoleLabel(settings, role);
}

function accessTree(selfId: string, roles: AssignableRoles, locale: "en" | "de" = "en") {
  return (
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={scopedClientMessages(locale === "de" ? deMessages : enMessages, ["operationReceipt"]) as AbstractIntlMessages}>
      <AccessClient
        canManage
        canProvision
        selfId={selfId}
        assignableRoles={roles}
        operator={{ name: "Admin User", email: "admin@example.test", initials: "AU" }}
        matrix={[{ label: "Governance", cells: ["read"] }]}
        roleCols={[{ key: "finance", label: "Finance", color: "#000000" }]}
      />
    </NextIntlClientProvider>
  );
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll("button")).find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Button not found: ${label}`);
  return found;
}

async function changeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function fillCreateForm(name: string, email: string, role = "SUPPORT") {
  await act(async () => button("Create operator account").click());
  await changeValue(document.querySelectorAll("input")[0] as HTMLInputElement, name);
  await changeValue(document.querySelector('input[type="email"]')!, email);
  await changeValue(document.querySelector("select")!, role);
}

describe("platform access operator workflows", () => {
  it("fails closed when assignable roles are unavailable or denied", async () => {
    await mount({ roles: { state: "unavailable", reason: "unavailable" } });
    expect([...document.querySelectorAll("button")].some((b) => b.textContent === "Create operator account")).toBe(false);
    expect(document.body.textContent).toContain("Operator creation unavailable");
    expect(document.body.textContent).toContain("Onboarding is paused: the identity service's assignable-role list could not be loaded.");
    expect(document.querySelectorAll("option")).toHaveLength(0);

    act(() => root?.unmount());
    root = null;
    container?.remove();
    container = null;
    await mount({ roles: { state: "unavailable", reason: "denied" } });
    expect(document.body.textContent).toContain("The identity service refused the assignable-role list for your account.");
    expect(document.body.textContent).not.toContain("Create operator account");
  });

  it("offers exactly the provisionable contract roles and explains privileged seats", async () => {
    const roles = contractAssignableRoles();
    await mount({ roles });
    await act(async () => button("Create operator account").click());
    const options = Array.from(document.querySelectorAll("select option"));
    expect(options.map((option) => option.getAttribute("value")))
      .toEqual(roles.provisionable.map((item) => item.role));
    expect(options.map((option) => option.textContent))
      .toEqual(roles.provisionable.map((item) => roleLabel(item.role)));
    expect(options.map((option) => option.getAttribute("value"))).toHaveLength(8);
    expect(options.map((option) => option.getAttribute("value"))).not.toContain("PLATFORM_ADMIN");
    expect(document.body.textContent).toContain(`${roleLabel("PLATFORM_ADMIN")} isn't offered here:`);
    expect(document.querySelector("select")?.getAttribute("aria-describedby")).toBe("operator-role-description");
    expect(document.body.textContent).toContain(roles.provisionable[0].description);
    expect(document.body.textContent).not.toMatch(/SSO invite|\bsent\b/i);
  });

  it("shows no creation control when the authoritative response has no provisionable roles", async () => {
    const roles = contractAssignableRoles();
    await mount({
      roles: {
        state: "available",
        provisionable: [],
        privileged: [...roles.provisionable, ...roles.privileged],
      },
    });
    expect(document.body.textContent).toContain("No roles are provisionable for your account.");
    expect(document.body.textContent).not.toContain("Create operator account");
  });

  it("shows queued create status without claiming delivery or exposing tempPassword", async () => {
    mocks.inviteOperator.mockResolvedValueOnce({
      status: "success",
      data: {
        user: { id: "operator-new", email: "new@example.test", name: "New Operator", role: "SUPPORT" },
        credentialDelivery: "email_queued",
        tempPassword: "never-render-this-password",
      },
    });
    await mount({ roles: contractAssignableRoles() });
    await fillCreateForm("New Operator", "new@example.test");
    await act(async () => button("Create account").click());
    expect(document.body.textContent).toContain(`Account saved for new@example.test as ${roleLabel("SUPPORT")}.`);
    expect(document.body.textContent).toContain("Credential email queued for delivery.");
    expect(document.body.textContent).toContain("Queued is not delivered");
    expect(document.body.textContent).not.toMatch(/\bsent\b/i);
    expect(document.body.textContent).not.toContain("never-render-this-password");
  });

  it("shows failed create delivery in an alert and offers the reset-password retry flow", async () => {
    mocks.inviteOperator.mockResolvedValueOnce({
      status: "success",
      data: {
        user: { id: "operator-new", email: "new@example.test", name: "New Operator", role: "SUPPORT" },
        credentialDelivery: "email_failed",
        credentialDeliveryReason: "mailbox rejected",
        credentialDeliveryRetryable: true,
        credentialDeliveryRetryAction: "reset-password",
        tempPassword: "never-render-this-password",
      },
    });
    await mount({ roles: contractAssignableRoles() });
    await fillCreateForm("New Operator", "new@example.test");
    await act(async () => button("Create account").click());
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Credential email failed (mailbox rejected). The account exists.");
    expect(alert?.textContent).toContain("Reset credential to resend");
    expect(alert?.className).toContain("bg-red-50");
    expect(document.body.textContent).not.toContain("never-render-this-password");
    await act(async () => button("Reset credential to resend").click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Reset credential");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("new@example.test");
  });

  it("renders failed reset delivery as a visible non-success alert", async () => {
    mocks.resetOperatorPassword.mockResolvedValueOnce({
      status: "success",
      data: {
        success: true,
        credentialDelivery: "email_failed",
        credentialDeliveryReason: "provider refused the message",
        credentialDeliveryRetryable: false,
        credentialDeliveryRetryAction: "reset-password",
        tempPassword: "never-render-this-password",
      },
    });
    await mount();
    await act(async () => button("Reset credential").click());
    await changeValue(document.querySelector("textarea[required]")!, "Operator requested a reset");
    await act(async () => button("Confirm").click());
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Temporary credential re-issued.");
    expect(alert?.textContent).toContain("Credential email failed (provider refused the message). The account exists.");
    expect(alert?.className).toContain("bg-red-50");
    expect(alert?.className).not.toContain("bg-emerald-50");
    expect(document.body.textContent).not.toContain("never-render-this-password");
  });

  it("shows uncertain account creation for a 500 and checks the directory after NETWORK", async () => {
    mocks.inviteOperator.mockResolvedValueOnce({ status: "error", error: "upstream failure", httpStatus: 500 });
    const roles = contractAssignableRoles();
    await mount({ roles });
    await fillCreateForm("New Operator", "new@example.test");
    await act(async () => button("Create account").click());
    expect(document.body.textContent).toContain("We couldn't confirm whether the account was created.");
    expect(document.body.textContent).not.toContain("Account saved");

    await act(async () => button("Cancel").click());
    await act(async () => button("Create operator account").click());
    expect(button("Check directory")).toBeTruthy();
    expect((document.querySelector('input[type="email"]') as HTMLInputElement).value).toBe("new@example.test");

    act(() => root?.unmount());
    root = null;
    container?.remove();
    container = null;
    sessionStorage.clear();
    mocks.inviteOperator.mockReset();
    mocks.inviteOperator.mockResolvedValueOnce({ status: "error", error: "NETWORK" });
    mocks.lookupOperatorByEmail.mockResolvedValueOnce({
      state: "found",
      row: { id: "operator-new", email: "new@example.test", role: "SUPPORT" },
    });
    await mount({ roles });
    await fillCreateForm("New Operator", "new@example.test");
    await act(async () => button("Create account").click());
    expect(document.body.textContent).toContain("We couldn't confirm whether the account was created.");
    await act(async () => button("Check directory").click());
    expect(document.body.textContent).toContain("Account found in directory; credential delivery is not confirmed.");
    expect(document.body.textContent).not.toContain("Account saved");
  });

  it("discards a persisted uncertain account record for a different actor", async () => {
    sessionStorage.setItem("aivo.access.uncertainInvite", JSON.stringify({
      email: "prior@example.test",
      name: "Prior Operator",
      role: "SUPPORT",
      at: "2026-01-01T00:00:00.000Z",
      actorId: "different-actor",
    }));
    await mount({ roles: contractAssignableRoles() });
    expect(sessionStorage.getItem("aivo.access.uncertainInvite")).toBeNull();
    await act(async () => button("Create operator account").click());
    expect(document.body.textContent).not.toContain("We couldn't confirm whether the account was created.");
    expect(Array.from(document.querySelectorAll("button")).some((item) => item.textContent === "Check directory")).toBe(false);
  });

  it("omits self-actions and hides all mutation controls after directory denial", async () => {
    await mount({ rows: [{ ...activeRow, id: "operator-self", name: "Admin User" }], selfId: "operator-self" });
    expect(document.body.textContent).toContain("You can't change your own access here.");
    expect(document.body.textContent).toContain("Operator creation unavailable");
    expect(Array.from(document.querySelectorAll("button")).some((item) => item.textContent === "Suspend")).toBe(false);

    act(() => root?.unmount());
    root = null;
    container?.remove();
    container = null;
    await mount({ gridError: "HTTP_403" });
    expect(document.body.textContent).toContain("The identity service refused directory access for your account.");
    expect(document.body.textContent).not.toContain("Create operator account");
    expect(document.body.textContent).not.toContain("Operator creation unavailable");
    expect(document.body.textContent).not.toContain("Suspend");
  });

  it("hides actions for non-manageable privileged rows", async () => {
    await mount({
      rows: [{
        ...activeRow,
        id: "platform-admin",
        role: "PLATFORM_ADMIN",
        manageable: false,
      }],
    });
    expect(document.body.textContent).toContain("Privileged seat — managed outside staff provisioning.");
    expect(document.body.textContent).not.toContain("Suspend");
    expect(document.body.textContent).not.toContain("Reset credential");
  });

  it("resets denial when the actor changes", async () => {
    const roles = contractAssignableRoles();
    await mount({ gridError: "HTTP_403", roles });
    expect(document.body.textContent).toContain("The identity service refused directory access for your account.");
    expect(document.body.textContent).not.toContain("Create operator account");

    mocks.gridError = null;
    await act(async () => root!.render(accessTree("another-operator", roles)));
    expect(document.body.textContent).not.toContain("The identity service refused directory access for your account.");
    expect(button("Create operator account")).toBeTruthy();
  });

  it("retries a step-up-protected suspension with the issued token", async () => {
    mocks.deactivateOperator
      .mockResolvedValueOnce({ status: "error", error: "step_up_required", httpStatus: 403 })
      .mockResolvedValueOnce({ status: "success", data: {} });
    await mount();
    await act(async () => button("Suspend").click());
    await changeValue(document.querySelector("textarea[required]")!, "Staff change request");
    await act(async () => button("Confirm").click());
    expect(mocks.deactivateOperator).toHaveBeenNthCalledWith(1, "operator-2", "Staff change request", undefined);
    await act(async () => button("Elevate").click());
    expect(mocks.deactivateOperator).toHaveBeenNthCalledWith(2, "operator-2", "Staff change request", "step-up-grant");
    expect(document.body.textContent).toContain("Operator suspended (confirmed by identity service).");
  });
});


describe("access localization with route-scoped messages", () => {
  it("translates role labels, matrix copy, and legacy controls in German", async () => {
    await mount({ locale: "de" });
    expect(document.body.textContent).toContain(deMessages.settings.profile.roles.support);
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.capabilities.governance);
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.teams.finance);
    expect(document.body.textContent).not.toContain("Roles × capabilities");
    expect(document.body.textContent).not.toContain("operatorLifecycle.access.");
    await act(async () => button(deMessages.operatorLifecycle.actions.suspend).click());
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.access.suspendOperator);
  });

  it("translates the empty-directory reference surface in German", async () => {
    await mount({ locale: "de", rows: [] });
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.access.legacyDirectoryNote);
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.access.emptyTitle);
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.access.emptyBody);
    expect(document.body.textContent).not.toContain("Customer Support");
  });

  it("translates directory denial without offering operator actions", async () => {
    await mount({ locale: "de", gridError: "HTTP_403" });
    expect(document.body.textContent).toContain(deMessages.operatorLifecycle.access.directoryDenied);
    expect(Array.from(document.querySelectorAll("button")).some((item) => item.textContent === deMessages.operatorLifecycle.actions.suspend)).toBe(false);
  });
});
