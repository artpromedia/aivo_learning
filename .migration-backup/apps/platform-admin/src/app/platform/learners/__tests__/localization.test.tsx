import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { EMPTY_QUERY, type GridFetcher } from "@aivo/admin-contracts/grid";
import { scopedClientMessages } from "@/i18n/messages";
import type { GridColumn, GridRowAction } from "@/components/ui/AdminDataGrid";
import deMessages from "../../../../../messages/de.json";

type Row = Record<string, unknown>;
const mock = vi.hoisted(() => ({
  rows: [] as unknown[],
  adapt: null as null | ((wire: unknown) => Row),
  props: null as null | {
    fetcher: GridFetcher<Row>;
    tabs: { key: string; label: string }[];
    rowActions?: (row: Row) => GridRowAction<Row>[];
  },
}));

vi.mock("@/lib/platform-api/grid", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform-api/grid")>();
  return { ...actual, cursorFetcher: (path: string, adapt: (wire: unknown) => Row) => {
    mock.adapt = adapt;
    return actual.cursorFetcher(path, adapt);
  } };
});
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: vi.fn(), node: null }) }));
vi.mock("@/components/ui/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: (props: {
    heading: string; emptyTitle: string; emptyBody: string;
    columns: GridColumn<Row>[]; fetcher: GridFetcher<Row>;
    tabs: { key: string; label: string }[]; rowActions?: (row: Row) => GridRowAction<Row>[];
  }) => {
    mock.props = props;
    return createElement("section", null,
      props.heading, ...props.columns.map((column) => column.label),
      ...props.tabs.map((tab) => tab.label),
      ...(mock.rows.length
        ? mock.rows.flatMap((wire) => props.columns.map((column) => column.cell(mock.adapt!(wire))))
        : [props.emptyTitle, props.emptyBody]),
    );
  },
}));
import { LearnersClient } from "../LearnersClient";
afterEach(() => { mock.rows = []; mock.props = null; vi.unstubAllGlobals(); });

function render(rows: unknown[] = []) {
  mock.rows = rows;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(deMessages, []) as AbstractIntlMessages}>
      <LearnersClient canImpersonate={false} operator={{ name: "Ops", email: "ops@example.test", initials: "OP" }} />
    </NextIntlClientProvider>,
  );
}

describe("LearnersClient with globally scoped German messages", () => {
  it("translates all five levels and adapter fallbacks, preserving Nova and raw data", () => {
    const html = render([1, 2, 3, 4, 5].map((level) => ({ id: String(level), level })));
    const copy = deMessages.platformB.common.learners;
    for (const label of Object.values(copy.levels)) expect(html).toContain(label);
    expect(html).toContain(copy.learner);
    expect(html).toContain(copy.ungraded);
    expect(html).toContain("Nova");
    expect(mock.props!.tabs.map((tab) => tab.key)).toEqual(["Active", "Needs review"]);
    const row = mock.adapt!({ id: "raw-id", displayName: "Sample Name", grade: "RAW_GRADE", level: 7 });
    expect(row).toMatchObject({ id: "raw-id", name: "Sample Name", grade: "RAW_GRADE", level: 1, status: "active" });
  });
  it("translates the empty grid", () => {
    expect(render()).toContain(deMessages.platformB.common.learners.emptyTitle);
    expect(render()).toContain(deMessages.platformB.common.learners.emptyBody);
  });
  it("retains transport failures instead of inventing data", async () => {
    render();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(mock.props!.fetcher(EMPTY_QUERY)).rejects.toThrow("HTTP_503");
  });
});
