"use client";

/**
 * W5 §6.12 — documents & history at `/family/:learnerId/documents`, over the
 * reads the family scope really has:
 *
 *   SHIPPED
 *   - The active plan version (overview.version) with the ONE real family
 *     download: the guardian-gated parent-package export (JSON records).
 *   - Notices sent to the family (overview.notices — last 10: type,
 *     delivery state, issued date). No "Read" action: there is no
 *     family-readable notice-content route (notice reads are staff-gated).
 *   - Meeting history (overview.meetings — last 10).
 *   - The full consent record (listConsents — guardian-readable, every
 *     state with its dates). Pending rows link into the consent center.
 *
 *   ABSENT (no family wire source; said honestly on-screen, never faked)
 *   - Older plan versions (version list is staff-gated).
 *   - The signature record (signature list/status routes are staff-gated).
 */
import * as React from "react";
import Link from "next/link";
import { CalendarDays, Check, CheckCheck, Circle, CircleAlert, ClipboardList, Eye, FileText, BookOpen, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  listConsents,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { DELIVERY_STATE_META } from "@/components/iep-canonical/tokens";
import {
  DELIVERY_FAILED_EXPLANATION,
  consentKindLabel,
  consentStateLabel,
  derivePlanStatus,
  familyNoticeStatusLabel,
  filterReleasedFamilyNotices,
  formatFamilyDate,
  formatFamilyDateTime,
  isAccessRevokedError,
  isNoPlanError,
  isSessionExpiredError,
  meetingStatusLabel,
  meetingTypeLabel,
  noticeTypeLabel,
} from "./familyHomeState";
import {
  BackPill,
  DownloadVerificationBadge,
  FamilyCanonicalErrorState,
  FamilyLoadingSkeleton,
  FamilyPageHeader,
  OfflineBanner,
  WarmCard,
} from "./FamilyChrome";
import { downloadParentPackage, type ParentPackageDownloadResult } from "./parentPackageDownload";

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
      {children}
    </h2>
  );
}

function noticeDeliveryIcon(state: string) {
  if (state === "delivered") return Check;
  if (state === "viewed") return Eye;
  if (state === "acknowledged") return CheckCheck;
  if (state === "delivery_failed") return CircleAlert;
  if (state === "issued") return Send;
  return Circle;
}

export function FamilyDocumentsHistory({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId], {
    identity: learnerId,
  });
  const [downloadBusy, setDownloadBusy] = React.useState(false);
  const [downloadResult, setDownloadResult] = React.useState<ParentPackageDownloadResult | null>(null);

  React.useEffect(() => {
    setDownloadResult(null);
    setDownloadBusy(false);
  }, [learnerId]);

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) {
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("docsTitle")} backHref={`/family/${learnerId}`} backLabel={t("backToPlanNoName")} />
          <section className="rounded-md border border-subtle bg-card p-5 sm:p-6"><NotEnabledState /></section>
        </div>
      );
    }
    if (isNoPlanError(overviewResult.error)) {
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
          <EmptyState variant="compact" title={t("noPlanTitle")} body={t("noPlanBody")} />
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <FamilyCanonicalErrorState
            error={overviewResult.error}
            fallbackTitle={t("errorTitle")}
            fallbackBody={t("errorBody")}
            onRetry={overviewResult.reload}
          />
        </section>
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const planStatus = derivePlanStatus(overview);
  if (planStatus === "no_plan") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
        <EmptyState variant="compact" title={t("noPlanTitle")} body={t("noPlanBody")} />
      </div>
    );
  }

  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");
  const effectiveSince = formatFamilyDate(overview.version?.effectiveStart ?? null, locale);
  const effectiveUntil = formatFamilyDate(overview.version?.effectiveEnd ?? null, locale);
  const scheduled = overview.scheduledVersion ?? null;
  const scheduledStart = formatFamilyDate(scheduled?.effectiveStart ?? null, locale);
  const releasedNotices = filterReleasedFamilyNotices(overview.notices);
  const downloadFailedError =
    downloadResult && !downloadResult.ok ? { code: downloadResult.errorCode ?? undefined } : undefined;

  const triggerDownload = async () => {
    setDownloadBusy(true);
    setDownloadResult(null);
    const res = await downloadParentPackage(learnerId);
    setDownloadBusy(false);
    setDownloadResult(res);
  };

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <OfflineBanner />
      <FamilyPageHeader title={t("docsTitle")} backHref={`/family/${learnerId}`} backLabel={backLabel} />

      {/* ------------------------------ the plan --------------------------- */}
      <section aria-labelledby="family-docs-plan" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-plan">{t("docsPlanSection")}</SectionHeading>
        {overview.version ? (
          <WarmCard className="flex flex-wrap items-center gap-3 !p-4" data-plan-status={planStatus}>
            <BookOpen className="size-5 shrink-0 text-action" aria-hidden />
            <div className="min-w-[180px] flex-1">
              <div className="text-sm font-semibold text-ink">
                {t("docsPlanRowTitle", { number: overview.version.versionNumber })}
              </div>
              {planStatus === "lapsed" ? (
                <div className="text-xs font-semibold text-amber-900">
                  {effectiveUntil
                    ? `Effective period ended ${effectiveUntil} — review needed`
                    : "Effective period ended — review needed"}
                </div>
              ) : (
                effectiveSince && (
                  <div className="text-xs font-semibold text-muted">
                    {t("docsInEffectSince", { date: effectiveSince })}
                  </div>
                )
              )}
            </div>
            {planStatus === "lapsed" ? (
              <span className="whitespace-nowrap rounded-sm border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                Lapsed / Expired
              </span>
            ) : (
              <span className="whitespace-nowrap rounded-sm border border-success/30 bg-success/10 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                {t("docsActiveTag")}
              </span>
            )}
            <button
              type="button"
              disabled={downloadBusy}
              onClick={() => void triggerDownload()}
              className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-3.5 text-sm font-semibold text-ink hover:bg-canvas-cool disabled:opacity-60"
            >
              {t("docsDownload")}
            </button>
          </WarmCard>
        ) : !scheduled ? (
          <EmptyState variant="compact" title={t("docsNoVersionTitle")} body={t("docsNoVersionBody")} />
        ) : null}

        {scheduled && (
          <WarmCard
            className="flex flex-wrap items-center gap-3 !p-4 border-sky-200 bg-sky-50/40"
            data-scheduled-version={scheduled.id}
          >
            <BookOpen className="size-5 shrink-0 text-sky-700" aria-hidden />
            <div className="min-w-[180px] flex-1">
              <div className="text-sm font-semibold text-ink">
                {t("docsPlanRowTitle", { number: scheduled.versionNumber })}
              </div>
              <div className="text-xs font-semibold text-sky-900">
                {scheduledStart
                  ? `Scheduled to begin ${scheduledStart} — upcoming, not yet in force`
                  : "Scheduled upcoming version — not yet in force"}
              </div>
            </div>
            <span className="whitespace-nowrap rounded-sm border border-sky-300 bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-900">
              Upcoming scheduled
            </span>
            {!overview.version && (
              <button
                type="button"
                disabled={downloadBusy}
                onClick={() => void triggerDownload()}
                className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-3.5 text-sm font-semibold text-ink hover:bg-canvas-cool disabled:opacity-60"
              >
                {t("docsDownload")}
              </button>
            )}
          </WarmCard>
        )}

        {overview.consentsPending.length > 0 && (
          <div
            role="status"
            data-replacement-under-review="true"
            className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950"
          >
            Action needed — a proposed plan update or replacement is under review in your consent center.
          </div>
        )}

        <DownloadVerificationBadge result={downloadResult} />
        {downloadFailedError && (
          <p role="alert" className="text-xs font-bold text-error">
            {isSessionExpiredError(downloadFailedError)
              ? "Your session has expired. Please sign in again to download records."
              : isAccessRevokedError(downloadFailedError)
                ? "You do not have permission to download records for this learner."
                : t("downloadFailed")}
          </p>
        )}
        <p className="text-xs font-semibold text-muted">
          {t("docsUnavailableNote")}
        </p>
      </section>

      {/* ------------------------------ notices ---------------------------- */}
      <section aria-labelledby="family-docs-notices" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-notices">{t("docsNoticesSection")}</SectionHeading>
        {releasedNotices.length === 0 ? (
          <EmptyState variant="compact" title={t("docsNoticesEmptyTitle")} body={t("docsNoticesEmptyBody")} />
        ) : (
          releasedNotices.map((n) => {
            const issued = formatFamilyDate(n.issuedAt, locale);
            const meta = DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.issued;
            const DeliveryIcon = noticeDeliveryIcon(n.deliveryState);
            return (
              <WarmCard key={n.id} className="flex flex-col gap-2 !p-3.5" data-notice-id={n.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <FileText className="size-5 shrink-0 text-action" aria-hidden />
                  <div className="min-w-[180px] flex-1">
                    <div className="text-sm font-semibold text-ink">
                      {noticeTypeLabel(t, n.noticeType)}
                    </div>
                    <div className="text-xs font-semibold text-muted">
                      {issued ? t("docsNoticeSent", { date: issued }) : t("docsNoticeNotIssued")}
                    </div>
                  </div>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-semibold leading-none"
                    style={{ color: meta.text, backgroundColor: meta.bg, borderColor: `${meta.text}40` }}
                  >
                    <DeliveryIcon className="size-3" aria-hidden />
                    {familyNoticeStatusLabel(n.deliveryState)}
                  </span>
                </div>
                {n.deliveryState === "delivery_failed" && (
                  <p
                    role="note"
                    data-delivery-failed-note={n.id}
                    className="rounded-sm border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950"
                  >
                    {DELIVERY_FAILED_EXPLANATION}
                  </p>
                )}
              </WarmCard>
            );
          })
        )}
      </section>

      {/* ------------------------------ meetings --------------------------- */}
      <section aria-labelledby="family-docs-meetings" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-meetings">{t("docsMeetingsSection")}</SectionHeading>
        {overview.meetings.length === 0 ? (
          <EmptyState variant="compact" title={t("docsMeetingsEmptyTitle")} body={t("docsMeetingsEmptyBody")} />
        ) : (
          overview.meetings.map((m) => {
            const when = formatFamilyDateTime(m.agreedTime, locale);
            return (
              <WarmCard key={m.id} className="flex flex-wrap items-center gap-3 !p-3.5">
                <CalendarDays className="size-5 shrink-0 text-action" aria-hidden />
                <div className="min-w-[180px] flex-1">
                  <div className="text-sm font-semibold text-ink">
                    {meetingTypeLabel(t, m.meetingType)}
                  </div>
                  <div className="text-xs font-semibold text-muted">
                    {meetingStatusLabel(t, m.status)}
                    {when ? ` · ${when}` : ""}
                    {m.purpose ? ` · ${m.purpose}` : ""}
                  </div>
                </div>
              </WarmCard>
            );
          })
        )}
      </section>

      {/* --------------------------- consent record ------------------------ */}
      <section aria-labelledby="family-docs-consents" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-consents">{t("docsConsentSection")}</SectionHeading>
        {consentsResult.status === "loading" && (
          <p role="status" className="text-xs font-semibold text-muted">
            {t("loading")}
          </p>
        )}
        {consentsResult.status === "error" && !isCanonicalNotEnabled(consentsResult.error) && (
          <FamilyCanonicalErrorState
            error={consentsResult.error}
            fallbackTitle={t("docsConsentErrorTitle")}
            onRetry={consentsResult.reload}
          />
        )}
        {consentsResult.status === "success" &&
          ((consentsResult.data ?? []).length === 0 ? (
            <EmptyState variant="compact" title={t("docsConsentEmptyTitle")} body={t("docsConsentEmptyBody")} />
          ) : (
            (consentsResult.data ?? []).map((c) => {
              const requested = formatFamilyDate(c.requestedAt, locale);
              const decided = formatFamilyDate(c.decidedAt, locale);
              const revoked = formatFamilyDate(c.revokedAt, locale);
              return (
                <WarmCard key={c.id} className="flex flex-wrap items-center gap-3 !p-3.5">
                  <ClipboardList className="size-5 shrink-0 text-action" aria-hidden />
                  <div className="min-w-[180px] flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                      <span>{consentKindLabel(t, c.kind)}</span>
                      {c.state === "pending" && (
                        <span className="rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900">
                          Action needed
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-muted">
                      {consentStateLabel(t, c.state)}
                      {requested ? ` · ${t("docsConsentRequested", { date: requested })}` : ""}
                      {revoked
                        ? ` · ${t("docsConsentRevoked", { date: revoked })}`
                        : decided
                          ? ` · ${t("docsConsentDecided", { date: decided })}`
                          : ""}
                    </div>
                  </div>
                  {c.state === "pending" && (
                    <Link
                      href={`/family/${learnerId}/iep`}
                      className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-3.5 text-sm font-semibold text-ink hover:bg-canvas-cool"
                    >
                      {t("docsConsentPendingCta")}
                    </Link>
                  )}
                </WarmCard>
              );
            })
          ))}
      </section>
    </div>
  );
}
