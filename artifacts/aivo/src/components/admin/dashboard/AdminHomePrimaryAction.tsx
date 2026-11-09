import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import type { AdminPrimaryAction } from "@/lib/admin-dashboard/primary-action";
import { ft } from "./intl";

/**
 * L1 zone of the admin command center: exactly ONE primary button (forest
 * action colour), taken from `selectAdminPrimaryAction`. Renders nothing when
 * the role has no attention item and no quick action.
 */
export async function AdminHomePrimaryAction({ action }: { action: AdminPrimaryAction | null }) {
  if (!action) return null;
  const t = await getTranslations();
  const isAttention = action.kind === "attention";
  return (
    <section
      aria-labelledby="admin-home-primary"
      data-e2e="admin-home-primary"
      className="flex flex-col gap-3 rounded-lg border border-default bg-ws-panel p-4 min-[834px]:flex-row min-[834px]:items-center min-[834px]:p-5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-ink-2">
          {t(isAttention ? "admin.home.primaryEyebrow" : "admin.home.nextStepEyebrow")}
        </p>
        <h2 id="admin-home-primary" className="mt-1 font-heading text-lg font-bold text-ink">
          {isAttention ? ft(t, action.title) : ft(t, action.label)}
        </h2>
        {isAttention ? <p className="mt-0.5 text-sm text-ink-2">{ft(t, action.impact)}</p> : null}
      </div>
      <Link
        href={action.href}
        data-e2e="admin-home-primary-button"
        data-primary-action
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {isAttention
          ? t("admin.home.openConsole", { console: ft(t, action.consoleLabel) })
          : ft(t, action.label)}
        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
      </Link>
    </section>
  );
}
