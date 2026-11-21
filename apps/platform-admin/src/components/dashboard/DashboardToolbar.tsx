import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { utcTime } from "@/lib/dashboard/provenance";
import { PERIODS, type Period } from "@/lib/dashboard/types";
import type { DashboardViewModel } from "@/lib/dashboard/types";
import { ButtonLink } from "@/components/primitives";
import { RefreshButton } from "./RefreshButton";
import { SnapshotStatus } from "./SnapshotStatus";

/**
 * Page context bar (command-center spec §7.1): workspace identity, period
 * control, timezone, manual refresh, read-at clock and overall snapshot chip.
 * The role's REAL quick actions render in the page header (`QuickActions`). The period control renders ONLY when at
 * least one widget on this role's dashboard actually reacts to it — a control
 * that changes nothing must not exist. Auto-refresh and saved workspaces have
 * no backing and are not rendered.
 *
 * Period selection is a set of links writing `?period=` (URL-shareable,
 * server-validated) — zero client state.
 */
export function DashboardToolbar({
  vm,
  team,
}: {
  vm: DashboardViewModel;
  team: string;
}) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  return (
    <div className="platform-overview-context flex flex-wrap items-center gap-x-3 gap-y-2.5">
      <span className="text-sm font-extrabold text-slate-700">{t("workspace", { team })}</span>

      {vm.periodAware ? (
        <nav aria-label={t("periodLabel")} className="inline-flex max-w-full flex-wrap rounded-full bg-ws-surface p-1">
          {PERIODS.map((p: Period) => {
            const active = p === vm.period;
            return (
              <Link
                key={p}
                href={`/platform?period=${p}`}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-extrabold transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aivo-primary",
                  active ? "bg-ws-pill text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-ink",
                )}
              >
                {t(`period.${p}`)}
              </Link>
            );
          })}
        </nav>
      ) : (
        <span className="rounded-full bg-ws-surface px-3 py-1.5 text-xs font-extrabold text-slate-600">
          {t("currentSnapshot")}
        </span>
      )}

      <span className="text-xs font-bold text-slate-500" title={t("timestampsUtc")}>
        {t("utc")}
      </span>

      <RefreshButton snapshotLabel={t("snapshotReporting", {
        reporting: new Intl.NumberFormat(locale).format(vm.snapshot.reporting),
        total: new Intl.NumberFormat(locale).format(vm.snapshot.total),
      })} />

      <span className="ms-auto inline-flex flex-wrap items-center gap-2.5">
        <span data-e2e="read-at" className="font-mono text-xs font-bold text-slate-600 tabular-nums">
          {t("readFromSource", { time: utcTime(vm.snapshot.readAt) })}
        </span>
        <SnapshotStatus snapshot={vm.snapshot} />
      </span>
    </div>
  );
}

/**
 * The role's real quick actions (every one a destination the role holds),
 * rendered as the page header's action group: the first is the primary
 * purple call to action, the rest are secondary.
 */
export function QuickActions({ vm }: { vm: DashboardViewModel }) {
  if (vm.quickActions.length === 0) return null;
  return (
    <>
      {vm.quickActions.map((qa, i) => (
        <ButtonLink key={qa.href} href={qa.href} variant={i === 0 ? "primary" : "secondary"}>
          {qa.label}
        </ButtonLink>
      ))}
    </>
  );
}
