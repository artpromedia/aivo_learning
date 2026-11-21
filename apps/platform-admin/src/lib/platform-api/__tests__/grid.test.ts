import { describe, expect, it } from "vitest";
import { adaptPage } from "../grid";
import { adaptOperator } from "../operator-access";

describe("identity staff directory grid contract", () => {
  it("reads the same staff envelope as the server-side access totals", () => {
    const staff = [
      { id: "self", email: "admin@example.test", role: "PLATFORM_ADMIN", manageable: false },
      { id: "security", email: "security@example.test", role: "SECURITY", manageable: true, mustChangePassword: true },
      { id: "suspended", email: "support@example.test", role: "SUPPORT", manageable: true, deactivatedAt: "2026-10-30T00:00:00Z" },
    ];
    const page = adaptPage({ staff }, adaptOperator);

    expect(page.rows).toEqual(staff.map(adaptOperator));
    expect(page.total).toBe(3);
    expect(page.nextCursor).toBeNull();
    expect(page.prevCursor).toBeNull();
    expect(page.offset).toBe(1);
    expect(page.rows[0].manageable).toBe(false);
    expect(page.rows[1].credentialPending).toBe(true);
    expect(page.rows[2].status).toBe("suspended");
  });

  it("distinguishes a genuinely empty staff list without inventing pagination", () => {
    expect(adaptPage({ staff: [] }, adaptOperator)).toMatchObject({
      rows: [], total: 0, nextCursor: null, prevCursor: null, offset: 1,
    });
  });

  it("does not convert an unsupported response to an empty list", () => {
    expect(() => adaptPage({ status: "unavailable" }, adaptOperator)).toThrow("invalid_grid_response");
    expect(() => adaptPage(null, adaptOperator)).toThrow("invalid_grid_response");
  });

  it("leaves the source timestamp blank when the response does not provide one", () => {
    expect(adaptPage({ staff: [] }, adaptOperator).asOf).toBe("");
    expect(adaptPage({ staff: [], asOf: "2026-11-21T12:00:00Z" }, adaptOperator).asOf).toBe("2026-11-21T12:00:00Z");
  });

  it("preserves server pagination when the endpoint supplies it", () => {
    const page = adaptPage({
      rows: [{ id: "row" }], total: 12, nextCursor: "opaque-next", prevCursor: "opaque-prev", offset: 6,
    }, (row) => row);
    expect(page).toMatchObject({
      rows: [{ id: "row" }], total: 12, nextCursor: "opaque-next", prevCursor: "opaque-prev", offset: 6,
    });
  });
});

describe("service list envelopes reach the grid", () => {
  it.each(["seats", "accounts", "jobs"])("reads rows from `%s`", (key) => {
    const page = adaptPage({ [key]: [{ id: "a" }, { id: "b" }], nextCursor: "n2" }, (w) => w as { id: string });
    expect(page.rows.map((r) => r.id)).toEqual(["a", "b"]);
    expect(page.nextCursor).toBe("n2");
  });
});
