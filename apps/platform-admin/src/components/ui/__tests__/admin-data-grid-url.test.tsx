// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import enMessages from "../../../../messages/en.json";
import type { GridPage, GridQueryState } from "@aivo/admin-contracts/grid";
import { AdminDataGrid } from "../AdminDataGrid";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => "/platform/emails",
}));

type Row = { id: string };
const EMPTY_PAGE: GridPage<Row> = {
  rows: [], nextCursor: null, prevCursor: null, total: 0, offset: 1, hiddenColumns: [],
  missingSources: [], asOf: "2026-09-29T00:00:00.000Z",
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  search = "";
});

const TABS = [
  { key: "", label: "All" },
  { key: "Failed", label: "Failed" },
  { key: "Sent", label: "Sent" },
] as const;

async function render(fetcher: (q: GridQueryState) => Promise<GridPage<Row>>) {
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <AdminDataGrid<Row>
          heading="Emails"
          columns={[{ key: "id", label: "ID", cell: (r) => r.id }]}
          fetcher={fetcher}
          rowName={(r) => r.id}
          tabs={TABS}
        />
      </NextIntlClientProvider>,
    );
  });
}

describe("AdminDataGrid query ⇄ router search params", () => {
  it("hides unsupported query and pagination controls on full-list feeds", async () => {
    container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
    await act(async () => root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <AdminDataGrid<Row> heading="Deposits" columns={[{ key: "id", label: "ID", sortable: true, cell: (r) => r.id }]}
          fetcher={async () => ({ ...EMPTY_PAGE, rows: [{ id: "reservation" }], total: 1 })} rowName={(r) => r.id}
          queryControls={false} tabs={TABS} />
      </NextIntlClientProvider>,
    ));
    expect(container.textContent).toContain("reservation");
    expect(container.querySelector('input[type="search"]')).toBeNull();
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('th [type="button"]')).toBeNull();
    expect(container.querySelector("select")).toBeNull();
    expect(container.querySelector("[aria-sort]")).toBeNull();
  });

  it("portals row actions outside table overflow and supports keyboard dismissal", async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    const selected = vi.fn();
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
          <AdminDataGrid<Row>
            heading="Operators"
            columns={[{ key: "id", label: "ID", cell: (row) => row.id }]}
            rowName={(row) => row.id}
            fetcher={async () => ({ ...EMPTY_PAGE, rows: [{ id: "last" }], total: 1 })}
            rowActions={() => [{ label: "Reactivate", onSelect: selected }]}
          />
        </NextIntlClientProvider>,
      );
    });
    const trigger = container.querySelector<HTMLButtonElement>("[aria-haspopup=menu]")!;
    expect(container.querySelector(".overflow-x-auto")?.classList.contains("relative")).toBe(true);
    expect(container.querySelector("th .sr-only")?.textContent).toBe(enMessages.adminDataGrid.rowActionsHeading);
    await act(async () => trigger.click());
    const menu = document.querySelector<HTMLElement>("[role=menu]")!;
    expect(menu.parentElement).toBe(document.body);
    expect(menu.closest("table")).toBeNull();
    expect(menu.classList.contains("fixed")).toBe(true);
    expect(document.activeElement?.textContent).toBe("Reactivate");
    await act(async () => menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await act(async () => trigger.click());
    await act(async () => (document.querySelector("[role=menuitem]") as HTMLButtonElement).click());
    expect(selected).toHaveBeenCalledWith({ id: "last" });
  });

  it("opens on the deep-linked tab even when window.location is not yet updated", async () => {
    window.history.replaceState(null, "", "/platform");
    search = "tab=Failed";
    const fetcher = vi.fn(async (_q: GridQueryState) => EMPTY_PAGE);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await render(fetcher);

    expect(fetcher).toHaveBeenCalled();
    expect(fetcher.mock.calls.every(([q]) => q.tab === "Failed")).toBe(true);
    expect(container.textContent).toContain(enMessages.adminDataGrid.emptyFiltered);
    expect(container.querySelectorAll('[role="tab"][aria-selected="false"]')).toHaveLength(2);
  });

  it.each([
    ["HTTP_401", enMessages.platformB.common.readSessionExpired],
    ["HTTP_403", enMessages.errors.deniedTitle],
  ])("replaces previously visible records when the BFF returns %s", async (code, title) => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await render(async () => ({ ...EMPTY_PAGE, rows: [{ id: "old email row" }], total: 1 }));
    expect(container.textContent).toContain("old email row");

    search = "tab=Failed";
    await render(async () => { throw new Error(code); });
    expect(container.textContent).not.toContain("old email row");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(title);
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      code === "HTTP_401" ? "/login?next=%2Fplatform%2Femails%3Ftab%3DFailed" : undefined,
    );
  });

  it("follows a same-route navigation to a different tab", async () => {
    search = "tab=Failed";
    const fetcher = vi.fn(async (_q: GridQueryState) => EMPTY_PAGE);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await render(fetcher);

    search = "tab=Sent";
    await render(fetcher);

    expect(fetcher.mock.calls.at(-1)?.[0].tab).toBe("Sent");
  });

  it("keeps the dashboard return context (?from=) when the operator changes tabs", async () => {
    window.history.replaceState(null, "", "/platform/support?tab=Failed&from=%2Fplatform%3Fperiod%3D7d");
    search = "tab=Failed&from=%2Fplatform%3Fperiod%3D7d";
    const fetcher = vi.fn(async (_q: GridQueryState) => EMPTY_PAGE);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await render(fetcher);

    const sentTab = Array.from(container.querySelectorAll('[role="tab"]')).find((el) => el.textContent === "Sent") as HTMLElement;
    await act(async () => sentTab.click());

    const params = new URLSearchParams(window.location.search);
    expect(params.get("tab")).toBe("Sent");
    expect(params.get("from")).toBe("/platform?period=7d");
  });
});
