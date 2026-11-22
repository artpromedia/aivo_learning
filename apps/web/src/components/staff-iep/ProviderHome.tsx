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
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffChip,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import {
  getProviderServices,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type ServiceDeliveryWire,
  type ServicePrescriptionWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import { Pill } from "@/components/iep-canonical/Pill";
import { SERVICE_SESSION_OUTCOME_META } from "@/components/iep-canonical/tokens";
import { Freshness } from "@/components/iep-canonical/Freshness";
import { StaffKpiGrid } from "./StaffHomeChrome";

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

export function ProviderHome() {
  const t = useTranslations("staffIep.homes.provider");
  const tCommon = useTranslations("common");
  const tName = useTranslations("iep.canonical");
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
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock kind="loading" title={t("title")} body={t("queueSubtitle")} />
      </StaffPage>
    );
  }
  if (r.status === "error") {
    // The honest states keep the page's identity visible.
    if (isCanonicalNotEnabled(r.error)) {
      return (
        <StaffPage>
          <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
          <NotEnabledState />
        </StaffPage>
      );
    }
    if (isCanonicalRetired(r.error)) {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
          <StaffNotice role="alert" tone="warning">
            {r.error?.message || "This canonical provider route has been retired."}
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isUnauthorizedError(r.error)) {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
          <StaffNotice
            role="alert"
            tone="warning"
            action={
              <Link href="/signin" className={STAFF_PRIMARY_BUTTON}>
                Log in again
              </Link>
            }
          >
            Your session has expired. Please log in again to load your provider services.
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isForbiddenError(r.error)) {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
          <PermissionDenied
            title="You don't have access to provider services"
            body="Your account does not currently hold service provider access. Contact your school administrator if you believe this is an error."
          />
        </StaffPage>
      );
    }
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock kind="unavailable" title={t("loadErrorTitle")} body={tCommon("states.errorBody")} retryLabel={tCommon("actions.tryAgain")} onRetry={r.reload} />
      </StaffPage>
    );
  }

  const data = r.data;
  if (!data) return null;

  const minutesLogged = data.sessions.reduce((sum, s) => sum + s.deliveredMinutes, 0);
  const prescriptionsById = new Map(data.prescriptions.map((p) => [p.id, p]));
  const scheduledPrescriptions = data.prescriptions.filter((p) => p.appliesFromScheduledVersion === true);

  return (
    <StaffPage>
      <StaffPageHeader
        title={t("title")}
        purpose={t("subtitle", { sessions: data.sessions.length, learners: learnerIds.length })}
        meta={<Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />}
        actions={
          <Link href="/providers/me/services" className={STAFF_PRIMARY_BUTTON}>
            {t("logSession")}
          </Link>
        }
      />

      <StaffSection bodyClassName="min-w-0">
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
      </StaffSection>

      {scheduledPrescriptions.length > 0 && (
        <StaffSection
          id="staff-provider-upcoming"
          headingId="staff-provider-upcoming-heading"
          title="Upcoming scheduled prescriptions"
          description="Prescriptions from scheduled IEP versions not yet in effect. Do not log current sessions against these future lines."
          bodyClassName="min-w-0"
        >
          <ul className="flex min-w-0 flex-col gap-1.5">
            {scheduledPrescriptions.map((p) => (
              <li
                key={p.id}
                className="flex min-w-0 flex-wrap items-center gap-2 rounded-card border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs"
              >
                <StaffChip tone="info">Upcoming (scheduled)</StaffChip>
                <span className="font-bold text-ink">{nameFor(p.learnerId) ?? tName("nameUnavailable")}</span>
                <span className="font-bold text-ink-2">{p.serviceType}</span>
                <span className="text-muted-strong">
                  ({p.startDate} – {p.endDate})
                </span>
                <Link href={`/learners/${encodeURIComponent(p.learnerId)}/iep`} className={STAFF_LINK}>
                  {t("openLearnerIep")}
                </Link>
              </li>
            ))}
          </ul>
        </StaffSection>
      )}

      <StaffSection id="staff-provider-sessions" headingId="staff-provider-sessions-heading" title={t("queueTitle")} description={t("queueSubtitle")} bodyClassName="min-w-0">
        {data.sessions.length === 0 ? (
          <StaffStateBlock kind="empty" compact title={t("sessionsEmptyTitle")} body={t("sessionsEmptyBody")} />
        ) : (
          <ul className="flex min-w-0 flex-col gap-2">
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
      </StaffSection>

      <StaffSection id="staff-provider-makeup" headingId="staff-provider-makeup-heading" title={t("makeupTitle")} description={t("makeupSubtitle")} bodyClassName="min-w-0">
        {data.makeupLedger.length === 0 ? (
          <StaffNotice tone="success">{t("makeupEmpty")}</StaffNotice>
        ) : (
          <ul className="flex min-w-0 flex-col gap-1.5">
            {data.makeupLedger.map((d) => (
              <li
                key={d.id}
                className="flex min-w-0 flex-wrap items-center gap-2 rounded-card border border-default bg-card px-3.5 py-2.5 text-xs"
              >
                <StaffChip tone="warning">{t("makeupOwedLabel")}</StaffChip>
                <span className="font-bold text-ink-2">
                  {prescriptionsById.get(d.servicePrescriptionId)?.serviceType ?? t("unknownService")}
                </span>
                <span className="text-muted-strong">
                  {t("makeupOriginally", { date: new Date(d.scheduledFor).toLocaleDateString() })}
                </span>
                <Link
                  href={`/learners/${encodeURIComponent(d.learnerId)}/iep`}
                  className={STAFF_LINK}
                >
                  {t("openLearnerIep")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </StaffSection>

      <p className="text-xs text-muted-strong">
        <Link
          href="/providers/me/services"
          className={STAFF_LINK}
        >
          {t("fullWorkspaceLink")}
        </Link>{" "}
        {t("fullWorkspaceNote")}
      </p>
    </StaffPage>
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
    <li className="flex min-w-0 flex-wrap items-center gap-3 rounded-card border border-default bg-card p-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Pill visual={meta} />
          <span className="text-sm font-bold text-ink">{learnerName ?? tName("nameUnavailable")}</span>
          <span className="text-xs font-bold text-ink-2">{prescription?.serviceType ?? t("unknownService")}</span>
        </div>
        <div className="mt-1 text-xs text-muted-strong">
          {new Date(delivery.scheduledFor).toLocaleString()} ·{" "}
          {prescription
            ? t("minutesOfPrescribed", { delivered: delivery.deliveredMinutes, prescribed: prescription.sessionMinutes })
            : t("minutesDelivered", { delivered: delivery.deliveredMinutes })}
          {delivery.makeupRequired && (
            <StaffChip tone="warning">{t("makeupOwedBadge")}</StaffChip>
          )}
        </div>
      </div>
      <Link
        href={`/learners/${encodeURIComponent(delivery.learnerId)}/iep`}
        className={STAFF_SECONDARY_BUTTON}
      >
        {t("openLearnerIep")}
      </Link>
    </li>
  );
}
