/**
 * BK-F4 — the platform-admin item-bank client over the paged API.
 *
 *   - `listDomainItems` keeps the console's behaviour: same signature, same
 *     `{ items }` result, the same filters sent, every row up to the 500 the
 *     flat list returned, in server order — now fetched page by page;
 *   - `domainItemsFetcher` is the AdminDataGrid fetcher FE-S6 uses: it sends
 *     the grid query (size, cursor, sort, q, f=) and adapts the envelope.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_QUERY } from "@aivo/admin-contracts/grid";
import {
  DOMAIN_ITEM_LEGACY_LIST_CAP,
  DOMAIN_ITEM_PAGE_SIZE_DEFAULT,
  DOMAIN_ITEM_PAGE_SIZE_MAX,
  adaptDomainItemRow,
  domainItemsFetcher,
  listDomainItems,
} from "@/lib/platform-api";

const row = (i: number) => ({
  itemId: `id-${i}`, itemKey: `k.${String(i).padStart(4, "0")}`, version: 1, schema: "CHR-SEQ@v1", construct: "c",
  scoringMode: "auto", status: "approved", authoredBy: "a", reviewedBy: "r", hasAnswerKey: true,
});

/** A fake learning-svc behind the BFF: `total` rows, paged by `size` / `cursor` (offset). */
function fakeBank(total: number) {
  const calls: URL[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://console.test");
    calls.push(url);
    const size = Number(url.searchParams.get("size") ?? DOMAIN_ITEM_PAGE_SIZE_DEFAULT);
    const offset = Number(url.searchParams.get("cursor") ?? 0);
    const rows = Array.from({ length: Math.max(0, Math.min(size, total - offset)) }, (_, i) => row(offset + i));
    const body = {
      rows, items: rows, total, offset: offset + 1, pageSize: size,
      nextCursor: offset + rows.length < total ? String(offset + rows.length) : null,
      prevCursor: offset > 0 ? String(Math.max(0, offset - size)) : null,
      hiddenColumns: [], missingSources: [], asOf: "2026-11-06T00:00:00.000Z",
    };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("listDomainItems (current console, UI unchanged)", () => {
  it("keeps the 500-row cap: pages of 200, 200, 100 in server order, filters on every page", async () => {
    expect([DOMAIN_ITEM_PAGE_SIZE_DEFAULT, DOMAIN_ITEM_PAGE_SIZE_MAX, DOMAIN_ITEM_LEGACY_LIST_CAP]).toEqual([50, 200, 500]);
    const calls = fakeBank(1234);
    const r = await listDomainItems({ schema: "CHR-SEQ@v1", status: "approved", flagged: true });
    expect(r.status).toBe("success");
    const items = r.status === "success" ? r.data.items : [];
    expect(items).toHaveLength(500);
    expect(items.map((i) => i.itemKey)).toEqual(Array.from({ length: 500 }, (_, i) => row(i).itemKey));
    expect(calls.map((u) => u.searchParams.get("size"))).toEqual(["200", "200", "100"]);
    expect(calls.map((u) => u.searchParams.get("cursor"))).toEqual([null, "200", "400"]);
    for (const u of calls) {
      expect(u.pathname).toBe("/api/bff/admin/api/admin-svc/domain-items");
      expect(u.searchParams.get("schema")).toBe("CHR-SEQ@v1");
      expect(u.searchParams.get("status")).toBe("approved");
      expect(u.searchParams.get("flagged")).toBe("true");
    }
  });

  it("stops at the last page, and an empty bank is still a success with no items", async () => {
    const calls = fakeBank(230);
    const r = await listDomainItems();
    expect(r.status === "success" && r.data.items.length).toBe(230);
    expect(calls).toHaveLength(2);
    expect(calls[0].searchParams.has("schema")).toBe(false);
    fakeBank(0);
    expect(await listDomainItems()).toEqual({ status: "success", data: { items: [] } });
  });

  it("an upstream failure is the same error result as before", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 502 })));
    expect(await listDomainItems()).toEqual({ status: "error", error: "HTTP_502" });
  });
});

describe("domainItemsFetcher (FE-S6 grid)", () => {
  it("sends the grid query and adapts one page", async () => {
    const calls = fakeBank(120);
    const page = await domainItemsFetcher({
      ...EMPTY_QUERY,
      pageSize: 25,
      search: "nova",
      sort: { columnKey: "createdAt", dir: "desc" },
      filters: [
        { field: "subject", op: "eq", value: "math" },
        { field: "grade", op: "eq", value: "4" },
      ],
    });
    const u = calls[0];
    expect(u.searchParams.get("size")).toBe("25");
    expect(u.searchParams.get("q")).toBe("nova");
    expect(u.searchParams.get("sort")).toBe("createdAt:desc");
    expect(u.searchParams.getAll("f")).toEqual(["subject:eq:math", "grade:eq:4"]);
    expect(page.rows).toHaveLength(25);
    expect(page.total).toBe(120);
    expect(page.offset).toBe(1);
    expect(page.nextCursor).toBe("25");
    expect(page.prevCursor).toBeNull();
    expect(page.rows[0]).toMatchObject({ itemKey: "k.0000", subject: null, grade: null, subDomain: null, surface: null });
  });

  it("the row adapter keeps catalogue metadata and refuses a row without an id", () => {
    expect(adaptDomainItemRow({ ...row(1), subject: "math", grade: "K", subDomain: "fractions", surface: "tap_image", answerKey: "x" })).toMatchObject({
      subject: "math", grade: "K", subDomain: "fractions", surface: "tap_image",
    });
    expect("answerKey" in adaptDomainItemRow({ ...row(1), answerKey: "x" })).toBe(false);
    expect(() => adaptDomainItemRow({ itemKey: "k" })).toThrow();
  });
});
