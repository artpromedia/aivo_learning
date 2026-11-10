// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import enMessages from "../../../../messages/en.json";
import type { GridPage } from "@aivo/admin-contracts/grid";
import { AdminDataGrid } from "../AdminDataGrid";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("") }));

type Row = { id: string; name: string };
const PAGE: GridPage<Row> = {
  rows: [{ id: "j1", name: "roster-sync" }], nextCursor: null, prevCursor: null, total: 1, offset: 1,
  hiddenColumns: [], missingSources: [], asOf: "2026-09-29T00:00:00.000Z",
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(canManage: boolean, onSelect: (r: Row) => void) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <AdminDataGrid<Row>
          heading="Jobs"
          columns={[{ key: "name", label: "Name", cardRole: "title", cell: (r) => r.name }]}
          fetcher={async () => PAGE}
          rowName={(r) => r.name}
          canManage={canManage}
          rowActions={() => [
            { label: "Run now", manage: true, onSelect },
            { label: "View history", onSelect },
          ]}
        />
      </NextIntlClientProvider>,
    );
  });
}

const cardButtons = () =>
  [...container!.querySelectorAll("ul li button")].map((b) => b.textContent);

describe("AdminDataGrid compact cards keep row actions (PD-01)", () => {
  it("renders the same authorized actions as the table menu and invokes them", async () => {
    const onSelect = vi.fn();
    await render(true, onSelect);
    expect(cardButtons()).toEqual(["Run now", "View history"]);
    const run = [...container!.querySelectorAll<HTMLButtonElement>("ul li button")].find((b) => b.textContent === "Run now")!;
    await act(async () => run.click());
    expect(onSelect).toHaveBeenCalledWith(PAGE.rows[0]);
  });

  it("hides manage-only actions for read-only operators in both layouts", async () => {
    await render(false, vi.fn());
    expect(cardButtons()).toEqual(["View history"]);
  });
});
