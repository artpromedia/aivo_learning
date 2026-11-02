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
import { FeatureFlagsClient } from "../FeatureFlagsClient";
afterEach(() => { mock.rows = []; mock.props = null; vi.unstubAllGlobals(); });

function render(rows: unknown[] = []) {
  mock.rows = rows;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(deMessages, []) as AbstractIntlMessages}>
      <FeatureFlagsClient canManage operator={{ name: "Ops", email: "ops@example.test", initials: "OP" }} />
    </NextIntlClientProvider>,
  );
}

describe("FeatureFlagsClient with globally scoped German messages", () => {
  it("translates labels and both flag actions while preserving tab and operation keys", () => {
    const html = render([{ key: "raw.flag", active: true }]);
    expect(html).toContain(deMessages.platformB.common.featureFlags.heading);
    expect(html).toContain(deMessages.platformB.common.featureFlags.global);
    expect(html).toContain(deMessages.platformB.common.featureFlags.on);
    expect(html).toContain("raw.flag");
    expect(mock.props!.tabs.map((tab) => tab.key)).toEqual(["On", "Off"]);
    expect(mock.props!.rowActions!(mock.adapt!({ key: "raw.flag", active: true }))[0].label).toBe(deMessages.platformB.common.featureFlags.disableFlag);
    expect(mock.props!.rowActions!(mock.adapt!({ key: "raw.flag", active: false }))[0].label).toBe(deMessages.platformB.common.featureFlags.enableFlag);
  });
  it("translates the empty grid", () => {
    expect(render()).toContain(deMessages.platformB.common.featureFlags.emptyTitle);
    expect(render()).toContain(deMessages.platformB.common.featureFlags.emptyBody);
  });
  it("retains transport failures instead of inventing data", async () => {
    render();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(mock.props!.fetcher(EMPTY_QUERY)).rejects.toThrow("HTTP_503");
  });
});
