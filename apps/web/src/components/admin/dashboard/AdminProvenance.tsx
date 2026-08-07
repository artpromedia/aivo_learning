/**
 * Source + freshness footer (SPEC §3): every rendered figure names its
 * source, its read time, and — when the backend reported one — the data's
 * own timestamp. Request time is never passed off as data time.
 */
import { getTranslations, getFormatter } from "next-intl/server";
import { isReadable, relativeAgeParts, type AdminReadState } from "@aivo/admin-contracts";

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
  not_configured: "bg-slate-50 text-slate-600 border-slate-200",
  permission_limited: "bg-slate-50 text-slate-600 border-slate-200",
  unavailable: "bg-red-50 text-red-700 border-red-200",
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

export async function AdminProvenance({
  state,
  source,
  readAt,
  sourceAsOf,
  missingSources,
  className,
}: {
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  missingSources?: string[];
  className?: string;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  const age = relativeAgeParts(sourceAsOf, readAt);
  return (
    <div
      data-provenance
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted ${className ?? ""}`}
    >
      <AdminFreshnessBadge state={state} />
      <span className="truncate" title={source}>
        {source}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {t("admin.dashboard.freshness.readAt", {
          time: format.dateTime(new Date(readAt), { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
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
        <span className="text-amber-700">
          {t("admin.dashboard.freshness.missingSources", { sources: missingSources.join(", ") })}
        </span>
      ) : null}
    </div>
  );
}
