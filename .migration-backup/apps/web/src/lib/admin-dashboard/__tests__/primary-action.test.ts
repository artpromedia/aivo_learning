import { describe, expect, it } from "vitest";
import { selectAdminPrimaryAction } from "../primary-action";
import type { AttentionItemView, QuickActionView } from "../types";

const item = (id: string, href: string): AttentionItemView => ({
  id,
  severity: "critical",
  title: { key: "admin.dashboard.attention.iepOverdue", params: { count: 3 } },
  impact: { key: "admin.dashboard.attention.iepOverdueImpact" },
  scope: { key: "admin.dashboard.scope.organization" },
  source: "district · iep",
  readAt: "2026-10-31T12:00:00.000Z",
  href,
  consoleLabel: { key: "admin.nav.compliance" },
});
const quick: QuickActionView[] = [
  { id: "invite-admin", label: { key: "admin.dashboard.action.inviteAdmin" }, href: "/admin/district/admins" },
];

describe("selectAdminPrimaryAction", () => {
  it("takes the FIRST attention item, keeping its source-read title (no invented count)", () => {
    const action = selectAdminPrimaryAction({
      attention: [item("iep-overdue", "/admin/district/iep"), item("schools-not-rostered", "/admin/district/integrations")],
      quickActions: quick,
    });
    expect(action).toMatchObject({ kind: "attention", id: "iep-overdue", href: "/admin/district/iep" });
    expect(action?.kind === "attention" && action.title.params).toEqual({ count: 3 });
  });

  it("falls back to the first quick action, never to a 'nothing to do' claim", () => {
    expect(selectAdminPrimaryAction({ attention: [], quickActions: quick })).toEqual({
      kind: "quickAction",
      id: "invite-admin",
      label: { key: "admin.dashboard.action.inviteAdmin" },
      href: "/admin/district/admins",
    });
  });

  it("returns null when the role has neither", () => {
    expect(selectAdminPrimaryAction({ attention: [], quickActions: [] })).toBeNull();
  });
});
