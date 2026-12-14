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
  it.each(["pilots", "seats", "accounts", "jobs"])("reads rows from `%s`", (key) => {
    const page = adaptPage({ [key]: [{ id: "a" }, { id: "b" }], nextCursor: "n2" }, (w) => w as { id: string });
    expect(page.rows.map((r) => r.id)).toEqual(["a", "b"]);
    expect(page.nextCursor).toBe("n2");
  });

  it("D18 T4 (SJ-5): adapts billing-svc { pilots } single-page envelope with honest total", () => {
    const page = adaptPage(
      {
        pilots: [
          { tenantId: "t1", districtName: "Oak USD", status: "active" },
          { tenantId: "t2", districtName: "Pine USD", status: "expired" },
        ],
      },
      (w) => w as { tenantId: string; districtName: string; status: string },
    );
    expect(page.rows).toHaveLength(2);
    expect(page.total).toBe(2);
    expect(page.rows[0].districtName).toBe("Oak USD");
    expect(page.rows[1].status).toBe("expired");
  });

  it("D18 T12 (CS-11): adapts admin-svc { tickets, total } and preserves the service total", () => {
    const page = adaptPage(
      {
        tickets: [
          { id: "SUP-1", subject: "Login issue", status: "open" },
          { id: "SUP-2", subject: "Billing question", status: "escalated" },
        ],
        total: 42,
      },
      (w) => w as { id: string; subject: string; status: string },
    );
    expect(page.rows).toHaveLength(2);
    expect(page.total).toBe(42);
  });
});
