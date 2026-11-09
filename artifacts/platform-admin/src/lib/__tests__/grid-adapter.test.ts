import { describe, expect, it } from "vitest";
import { adaptPage } from "@/lib/platform-api/grid";

const row = (wire: unknown) => wire as { id: string };

describe("cursor page adapter (packet A3)", () => {
  it("passes a real cursor envelope through untouched", () => {
    const page = adaptPage(
      {
        rows: [{ id: "a" }, { id: "b" }],
        nextCursor: "n1",
        prevCursor: "p1",
        total: 48213,
        offset: 51,
        hiddenColumns: [{ key: "contact", label: "Contact", reason: "removed by your access level" }],
        missingSources: ["reports-svc"],
        asOf: "2026-07-25T00:00:00Z",
      },
      row,
    );
    expect(page.rows).toHaveLength(2);
    expect(page.nextCursor).toBe("n1");
    expect(page.prevCursor).toBe("p1");
    expect(page.total).toBe(48213);
    expect(page.offset).toBe(51);
    expect(page.hiddenColumns[0]?.label).toBe("Contact");
    expect(page.missingSources).toEqual(["reports-svc"]);
    expect(page.asOf).toBe("2026-07-25T00:00:00Z");
  });

  it("treats a bare-array response as one honest page — never fakes cursors", () => {
    // The backend requirement is flagged, not worked around: until a list
    // endpoint speaks the cursor envelope, its full response IS the page, the
    // total is the page length, and there is no next cursor to invent.
    const page = adaptPage([{ id: "a" }, { id: "b" }, { id: "c" }], row);
    expect(page.rows).toHaveLength(3);
    expect(page.nextCursor).toBeNull();
    expect(page.prevCursor).toBeNull();
    expect(page.total).toBe(3);
    expect(page.offset).toBe(1);
  });

  it("unwraps the fleet's object-wrapped arrays", () => {
    expect(adaptPage({ learners: [{ id: "x" }] }, row).rows).toHaveLength(1);
    expect(adaptPage({ items: [{ id: "x" }] }, row).rows).toHaveLength(1);
    expect(adaptPage({ data: [] }, row).rows).toHaveLength(0);
  });

  it("keeps an envelope's null total as null — 'of many', not 'of page-size'", () => {
    const page = adaptPage({ rows: [{ id: "a" }], nextCursor: "n", offset: 1, total: null }, row);
    expect(page.total).toBeNull();
    expect(page.nextCursor).toBe("n");
  });
});
