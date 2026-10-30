// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { GridFetcher } from "@aivo/admin-contracts/grid";
import type { GridColumn, GridRowAction } from "@/components/ui/AdminDataGrid";
import type { OperatorRow } from "@/lib/platform-api/types";
import enMessages from "../../../../../messages/en.json";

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

vi.mock("@/lib/platform-api/grid", () => ({
  cursorFetcher: (_path: string, adaptRow: (wire: unknown) => OperatorRow) => async () => {
    if (mocks.gridError) throw new Error(mocks.gridError);
    return {
      rows: mocks.gridRows.map(adaptRow),
      nextCursor: null,
      prevCursor: null,
      total: mocks.gridRows.length,
      offset: 1,
      hiddenColumns: [],
      missingSources: [],
      asOf: "2026-01-01T00:00:00.000Z",
    };
  },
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
  }: {
    fetcher: GridFetcher<OperatorRow>;
    columns: GridColumn<OperatorRow>[];
    rowActions: (row: OperatorRow) => GridRowAction<OperatorRow>[];
    reloadKey: number;
  }) => {
    const [rows, setRows] = useState<OperatorRow[]>([]);
    useEffect(() => {
      let mounted = true;
      void fetcher({} as Parameters<GridFetcher<OperatorRow>>[0]).then((page) => {
        if (mounted) setRows([...page.rows]);
      }).catch(() => {
        if (mounted) setRows([]);
      });
      return () => { mounted = false; };
    }, [fetcher, reloadKey]);
    return createElement(
      "div",
      null,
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
});

async function mount({
  roles = { state: "unavailable", reason: "contract_absent" } as const,
  rows = [activeRow],
  gridError = null,
  selfId = "operator-self",
}: {
  roles?: { state: "available"; roles: string[] } | { state: "unavailable"; reason: "contract_absent" };
  rows?: unknown[];
  gridError?: string | null;
  selfId?: string;
} = {}) {
  mocks.gridRows = rows;
  mocks.gridError = gridError;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <AccessClient
          canManage
          canProvision
          selfId={selfId}
          assignableRoles={roles}
          operator={{ name: "Admin User", email: "admin@example.test", initials: "AU" }}
          matrix={[]}
          roleCols={[]}
        />
      </NextIntlClientProvider>,
    );
  });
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

describe("platform access operator workflows", () => {
  it("fails closed when assignable roles are unavailable", async () => {
    await mount();
    expect([...document.querySelectorAll("button")].some((b) => b.textContent === "Create operator account")).toBe(false);
    expect(document.body.textContent).toContain("Operator creation unavailable");
    expect(document.body.textContent).toContain("the identity service does not yet publish which roles you can assign");
    expect(document.querySelectorAll("option")).toHaveLength(0);
  });

  it("offers only server-provided roles and avoids invitation or delivery claims", async () => {
    await mount({ roles: { state: "available", roles: ["SUPPORT", "SECURITY"] } });
    await act(async () => button("Create operator account").click());
    expect(Array.from(document.querySelectorAll("#create-operator-title ~ label select option")).map((option) => option.textContent))
      .toEqual(["SUPPORT", "SECURITY"]);
    expect(document.body.textContent).not.toMatch(/SSO invite|\bsent\b/i);
  });

  it("shows uncertain account creation for a 500 and checks the directory after NETWORK", async () => {
    mocks.inviteOperator.mockResolvedValueOnce({ status: "error", error: "upstream failure", httpStatus: 500 });
    await mount({ roles: { state: "available", roles: ["SUPPORT"] } });
    await act(async () => button("Create operator account").click());
    await changeValue(document.querySelector('input[autocomplete="off"]') ?? document.querySelector('input[type="text"]') ?? document.querySelectorAll("input")[0], "New Operator");
    await changeValue(document.querySelector('input[type="email"]')!, "new@example.test");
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
    await mount({ roles: { state: "available", roles: ["SUPPORT"] } });
    await act(async () => button("Create operator account").click());
    await changeValue(document.querySelectorAll("input")[0], "New Operator");
    await changeValue(document.querySelector('input[type="email"]')!, "new@example.test");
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
    await mount({ roles: { state: "available", roles: ["SUPPORT"] } });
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
