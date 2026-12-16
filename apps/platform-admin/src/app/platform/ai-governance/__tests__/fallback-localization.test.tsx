import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { EMPTY_QUERY, type GridFetcher } from "@aivo/admin-contracts/grid";
import { scopedClientMessages } from "@/i18n/messages";
import type { GridColumn } from "@/components/ui/AdminDataGrid";
import de from "../../../../../messages/de.json";
type Row = Record<string, unknown>;
const mock = vi.hoisted(() => ({
  rows: [] as unknown[], adapt: null as null | ((wire: unknown) => Row),
  fetcher: null as null | GridFetcher<Row>, rowName: null as null | ((row: Row) => string),
}));
vi.mock("@/lib/platform-api/grid", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform-api/grid")>();
  return { ...actual, cursorFetcher: (path: string, adapt: (wire: unknown) => Row) => {
    if (path.endsWith("moderation")) mock.adapt = adapt;
    return actual.cursorFetcher(path, adapt);
  } };
});
vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: (props: {
    sourceId: string; heading: string; emptyTitle: string; emptyBody: string;
    columns: GridColumn<Row>[]; fetcher: GridFetcher<Row>; rowName: (row: Row) => string;
  }) => {
    if (!props.sourceId.includes("moderation")) return null;
    mock.fetcher = props.fetcher; mock.rowName = props.rowName;
    return createElement("section", null, props.heading,
      ...(mock.rows.length
        ? mock.rows.flatMap((wire) => props.columns.map((column) => column.cell(mock.adapt!(wire))))
        : [props.emptyTitle, props.emptyBody]),
    );
  },
}));
import { AiGovernanceClient } from "../AiGovernanceClient";
afterEach(() => { mock.rows = []; vi.unstubAllGlobals(); });
function render(rows: unknown[] = []) {
  mock.rows = rows;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(de, ["aiGovernance"]) as AbstractIntlMessages}>
      <AiGovernanceClient canReadIncidents />
    </NextIntlClientProvider>,
  );
}
describe("moderation category fallback", () => {
  it("translates the missing category in cells and row names, preserving supplied categories", () => {
    const raw = { id: "1", flagConfidence: 0.8 };
    const html = render([raw, { ...raw, id: "2", flagReason: "raw/category" }]);
    expect(html).toContain(de.platformB.aiGovernance.flagFallback);
    expect(html).toContain("raw/category");
    expect(mock.rowName!(mock.adapt!(raw))).toBe(de.platformB.aiGovernance.flagFallback);
    expect(html).not.toContain(">flag<");
  });
  it("keeps the translated empty state", () => {
    expect(render()).toContain(de.platformB.aiGovernance.incidentsEmptyTitle);
  });
  it("retains transport failures rather than inventing moderation rows", async () => {
    render();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(mock.fetcher!(EMPTY_QUERY)).rejects.toThrow("HTTP_503");
  });
});
