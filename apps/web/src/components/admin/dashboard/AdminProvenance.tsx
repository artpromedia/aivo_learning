/**
 * Source + freshness footer (SPEC §3, WS-H). Every rendered figure names
 * its data CATEGORY (customer-safe), its read time, and — when the backend
 * reported one — the data's own timestamp. Internal source identifiers
 * (service names, table names) stay in the view model's `source` field for
 * telemetry and tests; they are never rendered.
 *
 * Stale results show their verified-at stamp ("Data from {time}") as the
 * honest age. When the card body already tells the whole failure story
 * (state word / setup card / access copy), callers pass
 * `suppressStateBadge` so "Unavailable" never repeats inside one card
 * (WS-D rule 8).
 */
import { getTranslations, getFormatter } from "next-intl/server";
import { Clock3 } from "lucide-react";
import { isReadable, relativeAgeParts, type AdminReadState } from "@aivo/admin-contracts";
import type { IntlText } from "@/lib/admin-dashboard/types";

const STATE_KEY: Record<AdminReadState, string> = {
  ok: "admin.dashboard.state.live",
  empty: "admin.dashboard.state.empty",
  stale: "admin.dashboard.state.stale",
  partial: "admin.dashboard.state.partial",
  estimated: "admin.dashboard.state.estimated",
  not_configured: "admin.dashboard.state.notConfigured",
  permission_limited: "admin.dashboard.state.permissionLimited",
  unavailable: "admin.dashboard.state.unavailable",
};

const STATE_CHROME: Record<AdminReadState, string> = {
  ok: "bg-emerald-50 text-emerald-700 border-emerald-200",
  empty: "bg-slate-50 text-slate-600 border-slate-200",
  stale: "bg-amber-50 text-amber-700 border-amber-200",
  partial: "bg-amber-50 text-amber-700 border-amber-200",
  estimated: "bg-sky-50 text-sky-700 border-sky-200",
  not_configured: "bg-violet-50 text-violet-700 border-violet-200",
  permission_limited: "bg-slate-50 text-slate-600 border-slate-200",
  unavailable: "bg-amber-50 text-amber-800 border-amber-200",
};

export function stateKeyOf(state: AdminReadState): string {
  return STATE_KEY[state];
}

export async function AdminFreshnessBadge({ state }: { state: AdminReadState }) {
  const t = await getTranslations();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${STATE_CHROME[state]}`}
    >
      {t(STATE_KEY[state])}
    </span>
  );
}

/** Amber "Data from {time}" stamp for stale values (WS-D rule 2). */
export async function AdminStaleStamp({ verifiedAt }: { verifiedAt: string }) {
  const t = await getTranslations();
  const format = await getFormatter();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
      <Clock3 className="size-3.5" aria-hidden="true" />
      {t("admin.dashboard.freshness.dataFrom", {
        time: format.dateTime(new Date(verifiedAt), {
          hour: "numeric",
          minute: "2-digit",
          month: "short",
          day: "numeric",
        }),
      })}
    </span>
  );
}

export async function AdminProvenance({
  state,
  sourceCategory,
  readAt,
  sourceAsOf,
  snapshotAt,
  missingSources,
  suppressStateBadge,
  className,
}: {
  state: AdminReadState;
  /** Customer-facing category label; the raw `source` string never renders. */
  sourceCategory?: IntlText;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  missingSources?: string[];
  /** True when the card body already renders the state — avoid repeating it. */
  suppressStateBadge?: boolean;
  className?: string;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  const dataAt = state === "stale" ? (snapshotAt ?? sourceAsOf) : sourceAsOf;
  const age = relativeAgeParts(dataAt, readAt);
  return (
    <div
      data-provenance
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted ${className ?? ""}`}
    >
      {!suppressStateBadge ? <AdminFreshnessBadge state={state} /> : null}
      <span>{t(sourceCategory?.key ?? "admin.dashboard.category.platform", sourceCategory?.params)}</span>
      <span aria-hidden="true">·</span>
      <span>
        {t("admin.dashboard.freshness.readAt", {
          time: format.dateTime(new Date(readAt), { hour: "numeric", minute: "2-digit" }),
        })}
      </span>
      {age ? (
        <span>
          {t("admin.dashboard.freshness.sourceAge", {
            age: t(`admin.dashboard.freshness.unit.${age.unit}`, { value: age.value }),
          })}
        </span>
      ) : null}
      {missingSources && missingSources.length > 0 && isReadable(state) ? (
        // Friendly, count-only disclosure — internal sub-source keys never
        // render (WS-D rule 6). Privacy suppression gets its own sentence.
        <span className="text-amber-700">
          {missingSources.every((m) => m.startsWith("suppressed_small_cohort"))
            ? t("admin.dashboard.freshness.suppressedGroups")
            : t("admin.dashboard.freshness.partialCategories", { count: missingSources.length })}
        </span>
      ) : null}
    </div>
  );
}
