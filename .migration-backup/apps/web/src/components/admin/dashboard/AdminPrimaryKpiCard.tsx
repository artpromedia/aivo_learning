/**
 * Primary KPI card (SPEC §11 + failure-model redesign WS-D). Honesty rules:
 *   - value null → NO number, never 0 — the state renders exactly ONCE
 *     (never the same "Unavailable" repeated across value, badge and
 *     footer — WS-D rule 8);
 *   - stale → the last verified value WITH a visible "Data from {time}"
 *     stamp and a Delayed chip — never dressed live;
 *   - empty → a truthful zero plus positive, forward-looking copy;
 *   - not_configured → a setup treatment (violet, CTA), not an outage;
 *   - permission_limited → access copy, no counts, no source internals;
 *   - neutral by default; amber/red ring only on a documented threshold.
 */
import { ArrowRight, Info } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { KpiView } from "@/lib/admin-dashboard/types";
import { AdminInteractiveCard, AdminStaticCard } from "@/components/admin/ui/AdminInteractiveCard";
import { AdminProvenance, AdminStaleStamp, stateKeyOf } from "./AdminProvenance";
import { ft } from "./intl";

const STATUS_RING: Record<NonNullable<KpiView["status"]>, string> = {
  warn: "ring-2 ring-amber-300",
  danger: "ring-2 ring-red-300",
};

export async function AdminPrimaryKpiCard({ kpi }: { kpi: KpiView }) {
  const t = await getTranslations();
  const ring = kpi.status ? STATUS_RING[kpi.status] : "";
  const stale = kpi.state === "stale";
  const staleAt = stale ? (kpi.snapshotAt ?? kpi.sourceAsOf) : undefined;
  // The body already tells the whole story for these states — the footer
  // badge would only repeat the same word inside the same card.
  const bodyOwnsState =
    kpi.value === null
    && (kpi.state === "unavailable"
      || kpi.state === "permission_limited"
      || kpi.state === "not_configured");

  const body = (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-muted">{ft(t, kpi.label)}</span>
        {kpi.href ? (
          <ArrowRight aria-hidden="true" className="size-4 text-muted" />
        ) : null}
      </div>
      {kpi.value !== null ? (
        <div>
          <div className="font-heading text-3xl font-bold leading-tight tracking-[-0.02em] tabular-nums text-ink">
            {kpi.value}
            {/* Deltas only against LIVE data — a stale value has no honest delta. */}
            {kpi.deltaPct !== undefined && !stale ? (
              <span
                className={`ms-2 align-middle text-sm font-semibold ${kpi.deltaPct >= 0 ? "text-emerald-600" : "text-red-600"}`}
              >
                {kpi.deltaPct >= 0 ? "+" : ""}
                {kpi.deltaPct}%
              </span>
            ) : null}
          </div>
          {staleAt ? (
            <div className="mt-1">
              <AdminStaleStamp verifiedAt={staleAt} />
            </div>
          ) : null}
        </div>
      ) : kpi.state === "not_configured" && kpi.setup ? (
        <div className="space-y-1">
          <div className="text-lg font-semibold text-violet-700">{ft(t, kpi.setup.word)}</div>
        </div>
      ) : kpi.state === "permission_limited" ? (
        <div className="space-y-1">
          <div className="text-lg font-semibold text-muted">
            {t("admin.dashboard.state.permissionLimited")}
          </div>
          {kpi.accessCaption ? (
            <div className="text-xs text-muted">{ft(t, kpi.accessCaption)}</div>
          ) : null}
        </div>
      ) : (
        // Compact unavailable/failed state: ONE state word, no number.
        <div className="text-lg font-semibold text-muted">{t(stateKeyOf(kpi.state))}</div>
      )}
      {kpi.caption && kpi.state !== "permission_limited" ? (
        <div className="text-xs text-muted">{ft(t, kpi.caption)}</div>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted">
        <span className="rounded-full border border-ws-border bg-card px-2 py-0.5">{ft(t, kpi.scope)}</span>
        <span className="rounded-full border border-ws-border bg-card px-2 py-0.5">{ft(t, kpi.period)}</span>
        {kpi.methodology ? (
          <details className="relative">
            <summary
              className="inline-flex min-h-6 cursor-pointer list-none items-center rounded-full border border-ws-border bg-card px-2 py-0.5 hover:text-ink"
              aria-label={t("admin.dashboard.methodology.disclosureLabel")}
            >
              <Info className="size-4" aria-hidden="true" />
            </summary>
            <p className="absolute start-0 top-full z-10 mt-1 w-64 rounded-card border border-default bg-card p-3 text-xs text-ink shadow-card">
              {ft(t, kpi.methodology)}
            </p>
          </details>
        ) : null}
      </div>
      <AdminProvenance
        state={kpi.state}
        sourceCategory={kpi.sourceCategory}
        readAt={kpi.readAt}
        sourceAsOf={kpi.sourceAsOf}
        snapshotAt={kpi.snapshotAt}
        suppressStateBadge={bodyOwnsState}
      />
    </div>
  );

  const stateWord =
    kpi.state === "not_configured" && kpi.setup ? ft(t, kpi.setup.word) : t(stateKeyOf(kpi.state));
  const label = `${ft(t, kpi.label)}: ${kpi.value ?? stateWord}`;
  const href = kpi.state === "not_configured" && kpi.setup ? kpi.setup.href : kpi.href;
  const ariaLabel =
    kpi.state === "not_configured" && kpi.setup ? `${label} — ${ft(t, kpi.setup.cta)}` : label;
  return href ? (
    <AdminInteractiveCard href={href} ariaLabel={ariaLabel} className={ring} surface="panel">
      {body}
      {kpi.state === "not_configured" && kpi.setup ? (
        <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-ink">
          {ft(t, kpi.setup.cta)} <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      ) : null}
    </AdminInteractiveCard>
  ) : (
    <AdminStaticCard ariaLabel={label} className={ring} surface="panel">
      {body}
    </AdminStaticCard>
  );
}
