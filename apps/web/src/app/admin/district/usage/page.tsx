"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictUsage, SeatRequest } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";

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
  const res = useResult(() => api.getDistrictUsage(), []);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {t("usageTitle")}
      </h1>
      {res.status === "success" && res.data && (
        <p className="mb-5 text-sm text-muted-faint">
          {t("usageSub", { plan: res.data.plan })}
        </p>
      )}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {res.status === "success" && res.data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <UsageTile
              label={t("usageUsers")}
              used={res.data.users.used}
              limit={res.data.users.limit}
              limitTemplate={t("usageOf", { limit: res.data.users.limit })}
            />
            <UsageTile
              label={t("usageLearners")}
              used={res.data.learners.used}
              limit={res.data.learners.limit}
              limitTemplate={t("usageOf", { limit: res.data.learners.limit })}
            />
            <UsageTile
              label={t("usageTeachers")}
              used={res.data.teachers.used}
              limit={res.data.teachers.limit}
              limitTemplate={t("usageOf", { limit: res.data.teachers.limit })}
            />
            <UsageTile
              label={t("usageSchools")}
              used={res.data.schools.used}
              limit={res.data.schools.limit}
              limitTemplate={t("usageOf", { limit: res.data.schools.limit })}
            />
            <UsageTile
              label={t("usageAiCalls")}
              used={res.data.aiCalls.used}
              limit={res.data.aiCalls.limit}
              limitTemplate={t("usageOf", { limit: res.data.aiCalls.limit })}
              periodLabel={t("usagePeriodMonthly")}
            />
            <UsageTile
              label={t("usageTutorSessions")}
              used={res.data.tutorSessions.used}
              limit={res.data.tutorSessions.limit}
              limitTemplate={t("usageOf", { limit: res.data.tutorSessions.limit })}
              periodLabel={t("usagePeriodMonthly")}
            />
            <UsageTile
              label={t("usageStorage")}
              used={res.data.storage.usedMb}
              limit={res.data.storage.limitMb}
              limitTemplate={t("usageOfMb", { limitMb: res.data.storage.limitMb })}
              isStorage
            />
          </div>
        )}
      </div>

      {res.status === "success" && res.data && (
        <SeatRequestPanel currentSeats={res.data.users.limit} t={t} />
      )}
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
}: {
  currentSeats: number;
  t: ReturnType<typeof useTranslations>;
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

  const rows: SeatRequest[] = reqs.status === "success" && reqs.data ? reqs.data : [];

  return (
    <div className="mt-4 rounded-[18px] border border-default bg-card p-5 shadow-card">
      <h2 className="font-heading text-[16px] font-bold text-ink">{t("usageRequestSeats")}</h2>
      <p className="mb-4 mt-1 max-w-2xl text-[13px] text-muted-faint">{t("usageRequestSeatsSub")}</p>

      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-muted-strong">
            {t("usageRequestedSeatsLabel")}
          </span>
          <input
            type="number"
            min={currentSeats + 1}
            step={1}
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            aria-label={t("usageRequestedSeatsLabel")}
            className="w-full rounded-[11px] border border-default bg-surface px-3.5 py-2.5 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-muted-strong">
            {t("usageRequestJustificationLabel")}
          </span>
          <input
            type="text"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder={t("usageRequestJustificationPlaceholder")}
            aria-label={t("usageRequestJustificationLabel")}
            maxLength={2000}
            className="w-full rounded-[11px] border border-default bg-surface px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <Button type="submit" size="sm" loading={submitting} disabled={submitting || invalid}>
          {submitting ? t("usageRequestSubmitting") : t("usageRequestSubmit")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-600">
          {error}
        </p>
      )}

      <div className="mt-5">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">
          {t("usageRequestsHeading")}
        </h3>
        {reqs.status === "loading" && (
          <div className="mt-2">
            <Loading label="" card={false} />
          </div>
        )}
        {reqs.status === "error" && (
          <div className="mt-2">
            <ErrorState onRetry={reqs.reload} retryLabel={t("usageRequestError")} />
          </div>
        )}
        {reqs.status === "success" && rows.length === 0 && (
          <p className="mt-2 text-[13px] text-muted-faint">—</p>
        )}
        {reqs.status === "success" && rows.length > 0 && (
          <ul className="mt-2 flex flex-col divide-y divide-subtle">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-ink">
                    {t("usageRequestRow", { requested: r.requestedSeats, current: r.currentSeats })}
                  </div>
                  <div className="text-[11.5px] text-muted-faint">{fmtDateTime(r.createdAt)}</div>
                </div>
                <SeatStatusBadge status={r.status} t={t} />
              </li>
            ))}
          </ul>
        )}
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
        : t("usageRequestStatusPending");
  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${tone}`}>
      {label}
    </span>
  );
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function UsageTile({
  label,
  used,
  limit,
  limitTemplate,
  periodLabel,
  isStorage,
}: {
  label: string;
  used: number;
  limit: number;
  limitTemplate: string;
  periodLabel?: string;
  isStorage?: boolean;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    pct >= 90 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{label}</span>
        {periodLabel && (
          <span className="rounded-full bg-card px-2 py-0.5 text-[10px] normal-case tracking-normal text-muted-strong">
            {periodLabel}
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
        {used.toLocaleString()}
        {isStorage && "MB"}
      </div>
      <div className="mt-0.5 text-xs text-muted-faint">{limitTemplate}</div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-default/30">
        <div
          className={`h-full ${barColor}`}
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}

// Surface the imported type so a future contract change shows up at
// compile time.
export type _DistrictUsageContract = DistrictUsage;
