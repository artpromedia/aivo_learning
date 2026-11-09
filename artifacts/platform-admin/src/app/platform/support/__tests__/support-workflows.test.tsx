// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { GridFetcher } from "@aivo/admin-contracts/grid";
import type { SupportTicketRow } from "@/lib/platform-api/types";
import enMessages from "../../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  gridRows: [] as unknown[],
  gridError: null as string | null,
  addSupportComment: vi.fn(),
  createSupportCase: vi.fn(),
  fetchSupportCase: vi.fn(),
  updateSupportCase: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/platform-api", () => ({
  addSupportComment: mocks.addSupportComment,
  createSupportCase: mocks.createSupportCase,
  fetchSupportCase: mocks.fetchSupportCase,
  updateSupportCase: mocks.updateSupportCase,
}));

vi.mock("@/lib/platform-api/grid", () => ({
  cursorFetcher: (_path: string, adaptRow: (wire: unknown) => SupportTicketRow) => async () => {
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

vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({
    fetcher,
    onRowClick,
    reloadKey,
  }: {
    fetcher: GridFetcher<SupportTicketRow>;
    onRowClick: (row: SupportTicketRow) => void;
    reloadKey: number;
  }) => {
    const [rows, setRows] = useState<SupportTicketRow[]>([]);
    useEffect(() => {
      let mounted = true;
      void fetcher({} as Parameters<GridFetcher<SupportTicketRow>>[0]).then((page) => {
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
        "button",
        { key: row.id, onClick: () => onRowClick(row) },
        row.subject,
      )),
    );
  },
}));

import { SupportClient } from "../SupportClient";

const ticket: SupportTicketRow = {
  id: "case-1",
  subject: "Roster import stuck",
  tenant: "Tenant One",
  tenantId: "tenant-1",
  priority: "normal",
  status: "open",
  assigneeId: null,
  updatedAt: "2026-01-01T00:00:00Z",
};

const detail = {
  ...ticket,
  body: "Import fails.",
  resolution: null,
  userId: "user-1",
  createdAt: "2026-01-01T00:00:00Z",
  comments: [],
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  mocks.gridRows = [];
  mocks.gridError = null;
  mocks.addSupportComment.mockReset();
  mocks.createSupportCase.mockReset();
  mocks.fetchSupportCase.mockReset();
  mocks.updateSupportCase.mockReset();
});

async function mount({
  canManage = true,
  initialCaseId = null,
  gridError = null,
}: {
  canManage?: boolean;
  initialCaseId?: string | null;
  gridError?: string | null;
} = {}) {
  mocks.gridRows = [ticket];
  mocks.gridError = gridError;
  mocks.fetchSupportCase.mockResolvedValue({ status: "success", data: detail });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <SupportClient canManage={canManage} selfId="operator-1" initialCaseId={initialCaseId} />
      </NextIntlClientProvider>,
    );
  });
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll("button")).find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Button not found: ${label}`);
  return found;
}

async function changeValue(element: HTMLTextAreaElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("support operator workflows", () => {
  it("shows a distinct denied state and withholds case creation after list 403", async () => {
    await mount({ gridError: "HTTP_403" });
    expect(document.body.textContent).toContain(enMessages.platformB.support.errors.denied);
    expect(document.body.textContent).not.toContain(enMessages.platformB.support.actions.newCase);
  });

  it("requires a resolution note and sends status and resolution in one PATCH", async () => {
    mocks.updateSupportCase.mockResolvedValue({ status: "success", data: detail });
    await mount({ initialCaseId: ticket.id });
    const resolveButton = button("Resolve case");
    expect(resolveButton.disabled).toBe(true);
    await changeValue(document.querySelector("#support-resolution")!, "Re-imported the source file.");
    expect(resolveButton.disabled).toBe(false);
    await act(async () => resolveButton.click());
    expect(mocks.updateSupportCase).toHaveBeenCalledWith("case-1", {
      status: "resolved",
      resolution: "Re-imported the source file.",
    });
  });

  it("preserves uncertain comments, blocks duplicate posting, and has no impersonation links", async () => {
    mocks.addSupportComment.mockResolvedValue({ status: "error", error: "NETWORK" });
    await mount({ initialCaseId: ticket.id });
    const commentBox = Array.from(document.querySelectorAll("textarea"))
      .find((item) => item.placeholder === enMessages.platformB.support.drawer.commentPlaceholder) as HTMLTextAreaElement;
    await changeValue(commentBox, "I am checking the source data.");
    await act(async () => button(enMessages.platformB.support.drawer.postComment).click());
    expect(document.body.textContent).toContain(enMessages.platformB.support.errors.commentUncertain);
    expect(commentBox.value).toBe("I am checking the source data.");
    expect(button(enMessages.platformB.support.drawer.postComment).disabled).toBe(true);
    expect(document.body.textContent?.toLowerCase()).not.toContain("impersonat");
  });
});
