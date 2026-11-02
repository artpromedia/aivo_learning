import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { selectAdminPrimaryAction } from "@/lib/admin-dashboard/primary-action";

export function quickActionsWithoutPrimary(
  vm: Pick<CustomerAdminDashboardViewModel, "attention" | "quickActions">,
) {
  const primary = selectAdminPrimaryAction(vm);
  return vm.quickActions.filter((action) => action.href !== primary?.href);
}

export async function AdminDashboardQuickActions({ vm }: { vm: CustomerAdminDashboardViewModel }) {
  const t = await getTranslations();
  return (
    <>
      {quickActionsWithoutPrimary(vm).map((action) => (
        <Link
          key={action.id}
          href={action.href}
          className="inline-flex min-h-[44px] items-center rounded-full border border-default bg-card px-4 text-sm font-bold text-ink transition hover:bg-ws-pill-hover"
        >
          {t(action.label.key, action.label.params)}
        </Link>
      ))}
    </>
  );
}
