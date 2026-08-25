"use client";

/**
 * `/staff/provider` — W4 §4.3 provider role home.
 *
 * COMPOSED OVER the same canonical read as `ProviderWorkspace`
 * (`/providers/me/services`): `getProviderServices` — the signed-in
 * provider's own prescriptions, this week's logged sessions, and the
 * make-up ledger, all scoped server-side to `providerId = claims.sub`.
 * The existing workspace route is untouched; the session-logging FORM
 * stays there (one write surface), and this home's "log a session" CTA is
 * a real link to it — never a duplicated form, never a dead control.
 *
 * §4.3 elements that DO NOT ship (no real endpoint — recorded in the
 * implementation report): "Today's schedule" of FUTURE sessions (the wire
 * carries logged deliveries, not appointments), "Notes not yet written"
 * (no note-status read), and the "38/40 minutes vs prescribed" weekly
 * aggregate (would require this client to interpret `frequencyPeriod`
 * into a per-week entitlement the API does not compute — a claim the
 * server never made). Minutes delivered are shown as the real per-session
 * ledger sums only.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  getProviderServices,
  isCanonicalNotEnabled,
  type ServiceDeliveryWire,
  type ServicePrescriptionWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import { Pill } from "@/components/iep-canonical/Pill";
import { SERVICE_SESSION_OUTCOME_META } from "@/components/iep-canonical/tokens";
import { HomeSkeleton, StaffHomeHeader, StaffKpiGrid, StaffQueueHeader } from "./StaffHomeChrome";

export function ProviderHome() {
  const t = useTranslations("staffIep.homes.provider");
  const r = useResult(() => getProviderServices(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  const learnerIds = React.useMemo(
    () => [...new Set((r.data?.prescriptions ?? []).map((p) => p.learnerId))],
    [r.data],
  );
  const nameFor = useLearnerNames(learnerIds);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  if (r.status === "error") {
    // The honest states keep the page's identity visible.
    if (isCanonicalNotEnabled(r.error)) {
      return (
        <div className="mx-auto max-w-[1040px] p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <NotEnabledState />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
        <div className="mt-4">
          <ErrorState title={t("loadErrorTitle")} body={r.error?.message} onRetry={r.reload} />
        </div>
      </div>
    );
  }

  const data = r.data;
  if (!data) return null;

  const minutesLogged = data.sessions.reduce((sum, s) => sum + s.deliveredMinutes, 0);
  const prescriptionsById = new Map(data.prescriptions.map((p) => [p.id, p]));

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5 p-5">
      <StaffHomeHeader
        title={t("title")}
        subtitle={t("subtitle", { sessions: data.sessions.length, learners: learnerIds.length })}
        fetchedAt={fetchedAt}
        onRefresh={r.reload}
      />

      <StaffKpiGrid>
        <WorkQueueTile label={t("kpi.sessions")} count={data.sessions.length} deepLink="#staff-provider-sessions" />
        <WorkQueueTile
          label={t("kpi.minutesLogged")}
          count={minutesLogged}
          deepLink="#staff-provider-sessions"
          tone="green"
        />
        <WorkQueueTile
          label={t("kpi.makeupOwed")}
          count={data.makeupLedger.length}
          deepLink="#staff-provider-makeup"
          tone={data.makeupLedger.length > 0 ? "amber" : "neutral"}
        />
        <WorkQueueTile label={t("kpi.learners")} count={learnerIds.length} deepLink="#staff-provider-sessions" />
      </StaffKpiGrid>

      <section aria-labelledby="staff-provider-sessions" className="flex flex-col gap-2.5">
        <StaffQueueHeader
          id="staff-provider-sessions"
          title={t("queueTitle")}
          subtitle={t("queueSubtitle")}
          action={
            <Link
              href="/providers/me/services"
              className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("logSession")}
            </Link>
          }
        />
        {data.sessions.length === 0 ? (
          <EmptyState variant="compact" title={t("sessionsEmptyTitle")} body={t("sessionsEmptyBody")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {data.sessions.map((s) => (
              <SessionRow
                key={s.id}
                delivery={s}
                prescription={prescriptionsById.get(s.servicePrescriptionId)}
                learnerName={nameFor(s.learnerId)}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="staff-provider-makeup" className="flex flex-col gap-2.5">
        <StaffQueueHeader id="staff-provider-makeup" title={t("makeupTitle")} subtitle={t("makeupSubtitle")} />
        {data.makeupLedger.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-emerald-700">{t("makeupEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {data.makeupLedger.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-2 rounded-input border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px]"
              >
                <span className="font-extrabold text-amber-800">{t("makeupOwedLabel")}</span>
                <span className="font-bold text-ink-2">
                  {prescriptionsById.get(d.servicePrescriptionId)?.serviceType ?? t("unknownService")}
                </span>
                <span className="text-muted-faint">
                  {t("makeupOriginally", { date: new Date(d.scheduledFor).toLocaleDateString() })}
                </span>
                <Link
                  href={`/learners/${encodeURIComponent(d.learnerId)}/iep`}
                  className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("openLearnerIep")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-[12.5px] text-muted-strong">
        <Link
          href="/providers/me/services"
          className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("fullWorkspaceLink")}
        </Link>{" "}
        {t("fullWorkspaceNote")}
      </p>
    </div>
  );
}

function SessionRow({
  delivery,
  prescription,
  learnerName,
}: {
  delivery: ServiceDeliveryWire;
  prescription: ServicePrescriptionWire | undefined;
  learnerName: string | null;
}) {
  const t = useTranslations("staffIep.homes.provider");
  const tName = useTranslations("iep.canonical");
  const meta = SERVICE_SESSION_OUTCOME_META[delivery.outcome] ?? SERVICE_SESSION_OUTCOME_META.missed_other;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[16px] border border-default bg-card p-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Pill visual={meta} />
          <span className="text-[13px] font-extrabold text-ink">{learnerName ?? tName("nameUnavailable")}</span>
          <span className="text-[12.5px] font-bold text-ink-2">{prescription?.serviceType ?? t("unknownService")}</span>
        </div>
        <div className="mt-1 text-[12px] text-muted-strong">
          {new Date(delivery.scheduledFor).toLocaleString()} ·{" "}
          {prescription
            ? t("minutesOfPrescribed", { delivered: delivery.deliveredMinutes, prescribed: prescription.sessionMinutes })
            : t("minutesDelivered", { delivered: delivery.deliveredMinutes })}
          {delivery.makeupRequired && (
            <span className="ml-2 font-extrabold text-amber-800">{t("makeupOwedBadge")}</span>
          )}
        </div>
      </div>
      <Link
        href={`/learners/${encodeURIComponent(delivery.learnerId)}/iep`}
        className="inline-flex min-h-[40px] items-center rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-ink-2 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("openLearnerIep")}
      </Link>
    </li>
  );
}
