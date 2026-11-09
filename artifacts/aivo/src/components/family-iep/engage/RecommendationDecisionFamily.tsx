"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";

/**
 * W5 §6.6 "Recommendation decision" — the HONEST no-family-endpoint state.
 *
 * Endpoint reality (recorded in backend-dependency-ledger.md): the family
 * overview read (`GET /api/iep/family/:learnerId/overview`) does NOT expose
 * recommendations; `GET /api/iep/recommendations/:id` is
 * `requireStaffOnLearner` (a guardian gets 403) and `POST
 * /recommendations/:id/decision` requires an ACTIVE team membership with
 * `canApprove` — staff relationships only. The legacy `proposal/:id/agree`
 * route is retired at cutover. So there is no real recommendation to render
 * and no family-authorized decide call to wire — and this screen says so
 * instead of inventing a record or a dead "Sounds good" button.
 *
 * What IS real and family-authorized: pending CONSENT requests on the same
 * overview read (the parent's actual decision point in the required chain —
 * decided on the plan page's consent center), and the governed agent entry.
 * Decline-weight equality is preserved in the copy: declining is presented
 * with exactly the same weight as agreeing.
 *
 * `recId` from the route is deliberately not rendered — naming an id would
 * imply a family-visible record that the wire does not carry.
 */
export function RecommendationDecisionFamily({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.recommendation");
  const tc = useTranslations("familyIep.engage.common");
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  if (overviewResult.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--action-bg)]">
        <Loading label={tc("loading")} />
      </div>
    );
  }
  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--action-bg)]"><NotEnabledState /></div>;
    return (
      <div className="mx-auto w-full max-w-[1080px] rounded-md border border-subtle bg-card p-5 [--focus-ring-color:var(--action-bg)]">
        <ErrorState title={tc("errorTitle")} body={tc("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }
  const overview = overviewResult.data;
  if (!overview) return null;

  const pendingCount = overview.consentsPending.length;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader title={t("title")} backHref={`/family/${learnerId}/iep`} backLabel={tc("backToPlan")} />

      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-4 lg:col-span-8">
      <div role="status" className="flex flex-col gap-2 rounded-card border border-default bg-card p-5">
        <h2 className="text-base font-extrabold text-ink">{t("absentTitle")}</h2>
        <p className="text-sm font-semibold leading-relaxed text-ink-2">{t("absentBody")}</p>
      </div>

      {/* REAL fact from the guardian-authorized overview read: pending consent requests. */}
      <div className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-4">
        <p className="text-sm font-bold text-ink">
          {pendingCount > 0 ? t("consentsWaiting", { count: pendingCount }) : t("consentsNone")}
        </p>
        {pendingCount > 0 && (
          <Link
            href={`/family/${learnerId}/iep`}
            className="inline-flex min-h-[44px] items-center self-start rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
          >
            {t("consentCta")}
          </Link>
        )}
        <p className="text-xs font-semibold leading-relaxed text-ink-2">{t("declineNote")}</p>
      </div>

      </main>
      <aside className="lg:col-span-4">
      <section className="flex flex-col gap-2 rounded-md border border-subtle bg-card p-5">
        <h2 className="text-sm font-extrabold text-ink">{tc("askTitle")}</h2>
        <p className="text-xs font-semibold leading-relaxed text-ink-2">{tc("askBody")}</p>
        <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </section>
      </aside>
      </div>
    </div>
  );
}
