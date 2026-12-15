// @vitest-environment jsdom
/**
 * D18 Phase B Step 1 — Proposal 2 (Support reply, internal notes & failed email).
 *
 * Pinned as expected-to-fail (`it.fails`, NEVER skipped) until Devin lands
 * Proposal 2 (`visibility: "internal" | "customer"` + `deliveryStatus`) and
 * Codex wires the Case Thread distinction into `SupportClient.tsx`.
 *
 * Invariants enforced:
 *   1. A customer-visible reply (`visibility: "customer"`) is rendered with an
 *      explicit customer-visible label and NEVER labelled as an internal note,
 *      and an internal note (`visibility: "internal"`) is labelled as internal
 *      and NEVER labelled as customer-visible / sent to customer.
 *   2. A customer reply whose outbound email failed (`deliveryStatus: "failed"`)
 *      renders explicitly as failed (never silently shown as sent/delivered).
 */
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
  cursorFetcher: (_path: string, adaptRow: (wire: unknown) => SupportTicketRow) => async () => ({
    rows: mocks.gridRows.map(adaptRow),
    nextCursor: null,
    prevCursor: null,
    total: mocks.gridRows.length,
    offset: 1,
    hiddenColumns: [],
    missingSources: [],
    asOf: "2026-12-14T20:00:00.000Z",
  }),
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
      });
      return () => {
        mounted = false;
      };
    }, [fetcher, reloadKey]);
    return createElement(
      "div",
      null,
      ...rows.map((row) =>
        createElement("button", { key: row.id, onClick: () => onRowClick(row) }, row.subject),
      ),
    );
  },
}));

import { SupportClient } from "../SupportClient";

const BASE_CASE: SupportTicketRow = {
  id: "case-prop2-1",
  subject: "Parent cannot reset password",
  tenant: "Oak Family",
  tenantId: "tenant-oak",
  priority: "high",
  status: "in_progress",
  assigneeId: "op-support-1",
  updatedAt: "2026-12-14T20:00:00Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container?.remove();
  container = null;
  vi.clearAllMocks();
});

async function openSupportDrawerWithComments(comments: unknown[]) {
  mocks.gridRows = [BASE_CASE];
  mocks.fetchSupportCase.mockResolvedValue({
    status: "success",
    data: {
      ...BASE_CASE,
      body: "Reset link expired.",
      resolution: null,
      userId: "parent-1",
      createdAt: "2026-12-14T19:00:00Z",
      comments,
    },
  });

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as unknown as AbstractIntlMessages}>
        <SupportClient canManage selfId="op-support-1" initialCaseId={BASE_CASE.id} />
      </NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
  return container;
}

function findTimelineEntryContaining(rootEl: HTMLElement, snippet: string): HTMLElement {
  const items = Array.from(rootEl.querySelectorAll("li"));
  const found = items.find((el) => el.textContent?.includes(snippet));
  expect(found, `expected timeline <li> containing "${snippet}"`).toBeTruthy();
  return found!;
}

describe("D18 Proposal 2 — customer reply vs internal note separation & failed email status", () => {
  it.fails(
    "never renders a customer reply as an internal note or an internal note as a customer reply",
    async () => {
      const el = await openSupportDrawerWithComments([
        {
          id: "c-customer-1",
          authorEmail: "agent@aivo.internal",
          authorRole: "SUPPORT",
          body: "We sent you a fresh reset link.",
          kind: "comment",
          visibility: "customer",
          deliveryStatus: "sent",
          createdAt: "2026-12-14T20:05:00Z",
        },
        {
          id: "c-internal-1",
          authorEmail: "agent@aivo.internal",
          authorRole: "SUPPORT",
          body: "Checked identity logs; token expired after 15m.",
          kind: "comment",
          visibility: "internal",
          createdAt: "2026-12-14T20:06:00Z",
        },
      ]);

      const customerItem = findTimelineEntryContaining(el, "We sent you a fresh reset link.");
      const internalItem = findTimelineEntryContaining(el, "Checked identity logs; token expired after 15m.");

      // Customer reply carries explicit customer-visible label and never internal-note label.
      expect(customerItem.textContent).toMatch(/visible to customer|customer reply|sent to customer/i);
      expect(customerItem.textContent).not.toMatch(/internal note|staff only/i);

      // Internal note carries explicit internal label and never customer-visible label.
      expect(internalItem.textContent).toMatch(/internal note|internal|staff only/i);
      expect(internalItem.textContent).not.toMatch(/visible to customer|customer reply|sent to customer/i);
    },
  );

  it.fails(
    "renders a customer reply with deliveryStatus=failed explicitly as failed, never as sent",
    async () => {
      const el = await openSupportDrawerWithComments([
        {
          id: "c-failed-1",
          authorEmail: "agent@aivo.internal",
          authorRole: "SUPPORT",
          body: "Here is your updated invoice summary.",
          kind: "comment",
          visibility: "customer",
          deliveryStatus: "failed",
          deliveryError: "mailbox_unavailable",
          createdAt: "2026-12-14T20:10:00Z",
        },
      ]);

      const failedItem = findTimelineEntryContaining(el, "Here is your updated invoice summary.");
      expect(failedItem.textContent).toMatch(/failed|not delivered|delivery failed/i);
      expect(failedItem.textContent).not.toMatch(/\bdelivered\b|\bsent\b/i);
    },
  );
});
