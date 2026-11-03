/**
 * Audited recent activity. Action titles localize from the raw action CODE
 * (`admin.activity.<code>`), falling back to the server's compat title for
 * codes without a catalog entry yet. Unreadable ≠ empty.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations, getFormatter } from "next-intl/server";
import { isReadable } from "@aivo/admin-contracts";
import type { ActivityView } from "@/lib/admin-dashboard/types";
import { AdminStaticCard } from "@/components/admin/ui/AdminInteractiveCard";
import { AdminProvenance, AdminStaleStamp } from "./AdminProvenance";

/** Actions with localized titles; everything else falls back to the server title. */
const KNOWN_ACTIONS = new Set([
  "sis.sync.completed",
  "admin.invited",
  "report.generated",
  "compliance.check.passed",
  "school.created",
  "branding.updated",
  "school_sped_overview_view",
  "school_caseload_drilldown_view",
  "district_overview_view",
]);

export async function AdminRecentActivity({ activity }: { activity: ActivityView }) {
  const t = await getTranslations();
  const format = await getFormatter();
  return (
    <AdminStaticCard className="flex h-full flex-col gap-3" surface="panel">
      <div className="flex items-center gap-2">
        <h3 className="font-heading text-lg font-bold text-ink">
          {t("admin.dashboard.activity.heading")}
        </h3>
        {activity.state === "stale" && (activity.snapshotAt ?? activity.sourceAsOf) ? (
          <AdminStaleStamp verifiedAt={(activity.snapshotAt ?? activity.sourceAsOf)!} />
        ) : null}
        {activity.href ? (
          <Link href={activity.href} className="ms-auto inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline">
            {t("admin.dashboard.activity.openLog")} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {!isReadable(activity.state) ? (
        <div className="rounded-input border border-dashed border-default bg-card px-4 py-6 text-center text-sm text-muted">
          {activity.state === "permission_limited"
            ? t("admin.dashboard.panelState.permissionLimited")
            : t("admin.dashboard.activity.unavailable")}
        </div>
      ) : activity.rows.length === 0 ? (
        <div className="rounded-input border border-dashed border-default bg-card px-4 py-6 text-center text-sm text-muted">
          {t("admin.dashboard.activity.empty")}
        </div>
      ) : (
        <ul className="divide-y divide-default">
          {activity.rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-baseline gap-x-2 py-2 text-sm">
              <span className="font-semibold text-ink">
                {KNOWN_ACTIONS.has(row.action)
                  ? t(`admin.dashboard.activity.action.${row.action.replace(/\./g, "_")}`)
                  : row.fallbackTitle}
              </span>
              {row.subtitle ? <span className="text-muted">{row.subtitle}</span> : null}
              <span className="ms-auto text-xs tabular-nums text-muted">
                {format.relativeTime(new Date(row.at))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <AdminProvenance
        state={activity.state}
        sourceCategory={activity.sourceCategory}
        readAt={activity.readAt}
        sourceAsOf={activity.sourceAsOf}
        snapshotAt={activity.snapshotAt}
        suppressStateBadge={!isReadable(activity.state)}
        className="mt-auto"
      />
    </AdminStaticCard>
  );
}
