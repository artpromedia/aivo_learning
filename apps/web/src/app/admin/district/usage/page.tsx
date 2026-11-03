"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictUsage, SeatRequest } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";

/**
 * District usage & limits — Phase 2 of the admin-review plan (Inc 37).
 *
 * Real GET /api/district/usage: counts come from live tables (users,
 * learners, schools), limits come from `tenants.settings.subscription
 * .limits`. AI calls + tutor sessions are REAL monthly counts (token_usage
 * rows + tutor_sessions started this calendar month), shown with a "this
 * month" badge. Storage (MB) is the real byte-size of the district's stored
 * content — curriculum uploads + IEP documents — computed from live rows.
 */
export default function DistrictUsagePage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const res = useResult(() => api.getDistrictUsage(), []);

  return (
    <div>
      <AdminPageHeader
        title={t("usageTitle")}
        description={res.status === "success" && res.data ? t("usageSub", { plan: res.data.plan }) : undefined}
      />
      {res.status === "loading" ? <Loading label={tc("states.loading")} /> : null}
      {res.status === "error" ? <AdminUnavailablePanel onRetry={res.reload} /> : null}
      {res.status === "success" && res.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <UsageTile
              label={t("usageUsers")}
              used={res.data.users.used}
              limit={res.data.users.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.users.limit) })}
              locale={locale}
            />
            <UsageTile
              label={t("usageLearners")}
              used={res.data.learners.used}
              limit={res.data.learners.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.learners.limit) })}
              locale={locale}
            />
            <UsageTile
              label={t("usageTeachers")}
              used={res.data.teachers.used}
              limit={res.data.teachers.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.teachers.limit) })}
              locale={locale}
            />
            <UsageTile
              label={t("usageSchools")}
              used={res.data.schools.used}
              limit={res.data.schools.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.schools.limit) })}
              locale={locale}
            />
            <UsageTile
              label={t("usageAiCalls")}
              used={res.data.aiCalls.used}
              limit={res.data.aiCalls.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.aiCalls.limit) })}
              periodLabel={t("usagePeriodMonthly")}
              locale={locale}
            />
            <UsageTile
              label={t("usageTutorSessions")}
              used={res.data.tutorSessions.used}
              limit={res.data.tutorSessions.limit}
              limitTemplate={t("usageOf", { limit: numberFormat.format(res.data.tutorSessions.limit) })}
              periodLabel={t("usagePeriodMonthly")}
              locale={locale}
            />
            <UsageTile
              label={t("usageStorage")}
              used={res.data.storage.usedMb}
              limit={res.data.storage.limitMb}
              limitTemplate={t("usageOfMb", { limitMb: numberFormat.format(res.data.storage.limitMb) })}
              isStorage
              locale={locale}
            />
          </div>
          <SeatRequestPanel currentSeats={res.data.users.limit} t={t} locale={locale} />
        </>
      ) : null}
    </div>
  );
}

/**
 * Seat self-service (F-35a). A REAL affordance: the form submits an awaited
 * `POST /api/district/seats/request` (identity-svc persists the row + notifies
 * billing), then reflects the persisted request in the "Recent seat requests"
 * list — which is loaded from `GET /api/district/seats/requests`, so pending /
 * approved / denied state survives a reload. `requestedSeats` must exceed the
 * current contracted allocation, mirrored client-side before the round-trip.
 */
function SeatRequestPanel({
  currentSeats,
  t,
  locale,
}: {
  currentSeats: number;
  t: ReturnType<typeof useTranslations>;
  locale: string;
}) {
  const { toast } = useToast();
  const reqs = useResult(() => api.listSeatRequests(), []);
  const [seats, setSeats] = React.useState<string>(String(currentSeats + 10));
  const [justification, setJustification] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const requested = Number(seats);
  const invalid = !Number.isInteger(requested) || requested <= currentSeats;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (invalid) {
      setError(t("usageRequestMustExceed", { current: currentSeats }));
      return;
    }
    setSubmitting(true);
    try {
      const r = await api.requestSeats({
        requestedSeats: requested,
        justification: justification.trim() || undefined,
      });
      if (r.status === "success") {
        toast(t("usageRequestSuccess"), { tone: "success" });
        setJustification("");
        reqs.reload();
      } else {
        const msg = r.error?.message ?? t("usageRequestError");
        setError(msg);
        toast(msg, { tone: "error" });
      }
    } catch {
      setError(t("usageRequestError"));
      toast(t("usageRequestError"), { tone: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  const requestState = gridStateFrom(reqs, (result) => ({ rows: result }));
  const requestColumns: AdminGridColumn<SeatRequest>[] = [
    {
      key: "requestedSeats",
      label: t("usageRequestedSeatsLabel"),
      cell: (request) => new Intl.NumberFormat(locale).format(request.requestedSeats),
      cardRole: "title",
    },
    {
      key: "currentSeats",
      label: t("usageCurrentSeats"),
      cell: (request) => new Intl.NumberFormat(locale).format(request.currentSeats),
    },
    {
      key: "status",
      label: t("usageRequestStatusLabel"),
      cell: (request) => <SeatStatusBadge status={request.status} t={t} />,
      cardRole: "badge",
    },
    {
      key: "createdAt",
      label: t("usageRequestedAt"),
      cell: (request) => fmtDateTime(request.createdAt, locale, t("notRecorded")),
    },
  ];

  return (
    <div className="mt-4 rounded-lg border border-default bg-card p-5 ">
      <h2 className="font-heading text-base font-bold text-ink">{t("usageRequestSeats")}</h2>
      <p className="mb-4 mt-1 max-w-2xl text-sm text-muted-faint">{t("usageRequestSeatsSub")}</p>

      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-strong">
            {t("usageRequestedSeatsLabel")}
          </span>
          <input
            type="number"
            min={currentSeats + 1}
            step={1}
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            aria-label={t("usageRequestedSeatsLabel")}
            className="w-full rounded-sm border border-default bg-surface px-3.5 py-2.5 text-sm tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-strong">
            {t("usageRequestJustificationLabel")}
          </span>
          <input
            type="text"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder={t("usageRequestJustificationPlaceholder")}
            aria-label={t("usageRequestJustificationLabel")}
            maxLength={2000}
            className="w-full rounded-sm border border-default bg-surface px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </label>
        <Button type="submit" size="sm" loading={submitting} disabled={submitting || invalid}>
          {submitting ? t("usageRequestSubmitting") : t("usageRequestSubmit")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
          {error}
        </p>
      )}

      <div className="mt-5">
        <AdminDataGrid
          heading={t("usageRequestsHeading")}
          columns={requestColumns}
          state={requestState}
          rowName={(request) => t("usageRequestRow", { requested: request.requestedSeats, current: request.currentSeats })}
          onRetry={reqs.reload}
          emptyTitle={t("usageRequestsEmpty")}
          sourceId="district-seat-requests"
        />
      </div>
    </div>
  );
}

function SeatStatusBadge({
  status,
  t,
}: {
  status: string;
  t: ReturnType<typeof useTranslations>;
}) {
  const s = status.toLowerCase();
  const tone =
    s === "approved"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "denied"
        ? "bg-red-50 text-red-700 border-red-200"
        : "bg-amber-50 text-amber-700 border-amber-200";
  const label =
    s === "approved"
      ? t("usageRequestStatusApproved")
      : s === "denied"
        ? t("usageRequestStatusDenied")
        : s === "pending"
          ? t("usageRequestStatusPending")
          : t("usageRequestStatusOther");
  return (
    <span className={`shrink-0 rounded-chip border px-2.5 py-0.5 text-xs font-extrabold ${tone}`}>
      {label}
    </span>
  );
}

function fmtDateTime(iso: string, locale: string, fallback: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function UsageTile({
  label,
  used,
  limit,
  limitTemplate,
  periodLabel,
  isStorage,
  locale,
}: {
  label: string;
  used: number;
  limit: number;
  limitTemplate: string;
  periodLabel?: string;
  isStorage?: boolean;
  locale: string;
}) {
  const t = useTranslations("admin.district.pages");
  const numberFormat = new Intl.NumberFormat(locale);
  const hasUsed = Number.isFinite(used);
  const hasLimit = Number.isFinite(limit);
  const pct = hasUsed && hasLimit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : null;
  const barColor =
    pct != null && pct >= 90 ? "bg-red-500" : pct != null && pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="rounded-lg border border-subtle bg-surface p-3.5">
      <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{label}</span>
        {periodLabel && (
          <span className="rounded-chip bg-card px-2 py-0.5 text-xs normal-case tracking-normal text-muted-strong">
            {periodLabel}
          </span>
        )}
      </div>
      <div className="mt-1 text-xl font-bold tabular-nums text-ink">
        {hasUsed ? numberFormat.format(used) : t("usageValueUnavailable")}
        {isStorage && hasUsed ? " MB" : ""}
      </div>
      {hasLimit ? <div className="mt-0.5 text-xs text-muted-faint">{limitTemplate}</div> : null}
      {pct != null ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-chip bg-default/30">
          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} aria-hidden />
        </div>
      ) : null}
      {pct != null && pct >= 90 ? (
        <p className="mt-2 text-xs font-semibold text-red-700">{t("usageNearLimit", { percent: pct })}</p>
      ) : null}
    </div>
  );
}

// Surface the imported type so a future contract change shows up at
// compile time.
export type _DistrictUsageContract = DistrictUsage;
