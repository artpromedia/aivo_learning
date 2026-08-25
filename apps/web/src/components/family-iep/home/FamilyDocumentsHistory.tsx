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
import { useLocale, useTranslations } from "next-intl";
import {
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  listConsents,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { Pill } from "@/components/iep-canonical/Pill";
import { DELIVERY_STATE_META } from "@/components/iep-canonical/tokens";
import {
  WARM,
  consentKindLabel,
  consentStateLabel,
  deliveryStateLabel,
  formatFamilyDate,
  formatFamilyDateTime,
  isNoPlanError,
  meetingStatusLabel,
  meetingTypeLabel,
  noticeTypeLabel,
} from "./familyHomeState";
import { BackPill, FamilyLoadingSkeleton, OfflineBanner, WarmCard } from "./FamilyChrome";
import { downloadParentPackage } from "./parentPackageDownload";

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-[12px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.05em" }}>
      {children}
    </h2>
  );
}

export function FamilyDocumentsHistory({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId]);
  const [downloadBusy, setDownloadBusy] = React.useState(false);
  const [downloadFailed, setDownloadFailed] = React.useState(false);

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState backHref={`/family/${learnerId}`} />;
    if (isNoPlanError(overviewResult.error)) {
      return (
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3.5 p-5 sm:p-6">
          <BackPill href={`/family/${learnerId}`} label={t("backToPlanNoName")} />
          <EmptyState variant="compact" title={t("noPlanTitle")} body={t("noPlanBody")} />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-[680px] p-5 sm:p-6">
        <ErrorState title={t("errorTitle")} body={t("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const backLabel = overview.learnerName
    ? t("backToPlan", { name: overview.learnerName })
    : t("backToPlanNoName");
  const effectiveSince = formatFamilyDate(overview.version?.effectiveStart ?? null, locale);

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3.5 p-5 sm:p-6">
      <OfflineBanner />
      <BackPill href={`/family/${learnerId}`} label={backLabel} />

      <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
        {t("docsTitle")}
      </h1>

      {/* ------------------------------ the plan --------------------------- */}
      <section aria-labelledby="family-docs-plan" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-plan">{t("docsPlanSection")}</SectionHeading>
        {overview.version ? (
          <WarmCard className="flex flex-wrap items-center gap-3 !p-4">
            <span aria-hidden className="text-[21px]">📗</span>
            <div className="min-w-[180px] flex-1">
              <div className="text-[13.5px] font-extrabold" style={{ color: WARM.ink }}>
                {t("docsPlanRowTitle", { number: overview.version.versionNumber })}
              </div>
              {effectiveSince && (
                <div className="text-[12px] font-semibold" style={{ color: WARM.tertiary }}>
                  {t("docsInEffectSince", { date: effectiveSince })}
                </div>
              )}
            </div>
            <span
              className="whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{ color: "#047857", background: WARM.greenBg, borderColor: WARM.greenBorder }}
            >
              {t("docsActiveTag")}
            </span>
            <button
              type="button"
              disabled={downloadBusy}
              onClick={async () => {
                setDownloadBusy(true);
                setDownloadFailed(false);
                const ok = await downloadParentPackage(learnerId);
                setDownloadBusy(false);
                if (!ok) setDownloadFailed(true);
              }}
              className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 text-[12.5px] font-extrabold disabled:opacity-60"
              style={{ border: `1.5px solid ${WARM.controlBorder}`, color: WARM.secondary }}
            >
              {t("docsDownload")}
            </button>
          </WarmCard>
        ) : (
          <EmptyState variant="compact" title={t("docsNoVersionTitle")} body={t("docsNoVersionBody")} />
        )}
        {downloadFailed && (
          <p role="alert" className="text-[12px] font-bold text-error">
            {t("downloadFailed")}
          </p>
        )}
        <p className="text-[12px] font-semibold" style={{ color: WARM.tertiary }}>
          {t("docsUnavailableNote")}
        </p>
      </section>

      {/* ------------------------------ notices ---------------------------- */}
      <section aria-labelledby="family-docs-notices" className="flex flex-col gap-2">
        <SectionHeading id="family-docs-notices">{t("docsNoticesSection")}</SectionHeading>
        {overview.notices.length === 0 ? (
          <EmptyState variant="compact" title={t("docsNoticesEmptyTitle")} body={t("docsNoticesEmptyBody")} />
        ) : (
          overview.notices.map((n) => {
            const issued = formatFamilyDate(n.issuedAt, locale);
            const meta = DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft;
            return (
              <WarmCard key={n.id} className="flex flex-wrap items-center gap-3 !p-3.5">
                <span aria-hidden className="text-[21px]">📄</span>
                <div className="min-w-[180px] flex-1">
                  <div className="text-[13.5px] font-extrabold" style={{ color: WARM.ink }}>
                    {noticeTypeLabel(t, n.noticeType)}
                  </div>
                  <div className="text-[12px] font-semibold" style={{ color: WARM.tertiary }}>
                    {issued ? t("docsNoticeSent", { date: issued }) : t("docsNoticeNotIssued")}
                  </div>
                </div>
                <Pill visual={{ ...meta, label: deliveryStateLabel(t, n.deliveryState) }} />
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
                <span aria-hidden className="text-[21px]">🗓️</span>
                <div className="min-w-[180px] flex-1">
                  <div className="text-[13.5px] font-extrabold" style={{ color: WARM.ink }}>
                    {meetingTypeLabel(t, m.meetingType)}
                  </div>
                  <div className="text-[12px] font-semibold" style={{ color: WARM.tertiary }}>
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
          <p role="status" className="text-[12.5px] font-semibold" style={{ color: WARM.tertiary }}>
            {t("loading")}
          </p>
        )}
        {consentsResult.status === "error" && !isCanonicalNotEnabled(consentsResult.error) && (
          <ErrorState title={t("docsConsentErrorTitle")} body={consentsResult.error?.message} onRetry={consentsResult.reload} />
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
                  <span aria-hidden className="text-[21px]">📋</span>
                  <div className="min-w-[180px] flex-1">
                    <div className="text-[13.5px] font-extrabold" style={{ color: WARM.ink }}>
                      {consentKindLabel(t, c.kind)}
                    </div>
                    <div className="text-[12px] font-semibold" style={{ color: WARM.tertiary }}>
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
                      className="inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[12.5px] font-extrabold"
                      style={{ border: `1.5px solid ${WARM.purpleBorder}`, background: WARM.purpleTint, color: WARM.purpleText }}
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
