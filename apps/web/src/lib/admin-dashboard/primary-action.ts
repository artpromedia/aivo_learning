import type { AttentionItemView, CustomerAdminDashboardViewModel, IntlText } from "./types";

/**
 * The command center's ONE primary action (RoleHomeShell contract, R4).
 *
 *  1. The first item of the role's attention list (already ordered by the
 *     builders: overdue obligations before setup tasks) — the first
 *     unresolved district/school obligation, read from real data.
 *  2. With no attention item, the role's first quick action — a real console
 *     destination, never a claim that there is nothing to do (the attention
 *     section states all-clear / checks-paused truthfully on its own).
 *  3. Nothing when the role has neither.
 *
 * No count is invented here: the label is the attention item's own title,
 * whose count param came from the source read.
 */
export type AdminPrimaryAction =
  | { kind: "attention"; id: string; title: IntlText; impact: IntlText; consoleLabel: IntlText; href: string; item: AttentionItemView }
  | { kind: "quickAction"; id: string; label: IntlText; href: string };

export function selectAdminPrimaryAction(
  vm: Pick<CustomerAdminDashboardViewModel, "attention" | "quickActions">,
): AdminPrimaryAction | null {
  const first = vm.attention[0];
  if (first) {
    return {
      kind: "attention",
      id: first.id,
      title: first.title,
      impact: first.impact,
      consoleLabel: first.consoleLabel,
      href: first.href,
      item: first,
    };
  }
  const quick = vm.quickActions[0];
  if (quick) return { kind: "quickAction", id: quick.id, label: quick.label, href: quick.href };
  return null;
}
