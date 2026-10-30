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
      <div className="p-7">
        <Loading label={tc("loading")} />
      </div>
    );
  }
  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
        <ErrorState title={tc("errorTitle")} body={tc("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }
  const overview = overviewResult.data;
  if (!overview) return null;

  const pendingCount = overview.consentsPending.length;

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-4 p-5">
      <Link href={`/family/${learnerId}/iep`} className="self-start text-[12.5px] font-extrabold text-primary underline">
        ← {tc("backToPlan")}
      </Link>
      <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>

      <div role="status" className="flex flex-col gap-2 rounded-card border border-default bg-card p-5">
        <h2 className="text-[15px] font-extrabold text-ink">{t("absentTitle")}</h2>
        <p className="text-[13px] font-semibold leading-relaxed text-ink-2">{t("absentBody")}</p>
      </div>

      {/* REAL fact from the guardian-authorized overview read: pending consent requests. */}
      <div className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-4">
        <p className="text-[13px] font-bold text-ink">
          {pendingCount > 0 ? t("consentsWaiting", { count: pendingCount }) : t("consentsNone")}
        </p>
        {pendingCount > 0 && (
          <Link
            href={`/family/${learnerId}/iep`}
            className="inline-flex min-h-[48px] items-center self-start rounded-pill px-4 text-[13px] font-extrabold text-white"
            style={{ backgroundColor: "var(--brand-600)" }}
          >
            {t("consentCta")}
          </Link>
        )}
        <p className="text-[12.5px] font-semibold leading-relaxed text-ink-2">{t("declineNote")}</p>
      </div>

      <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
        <h2 className="text-[13.5px] font-extrabold text-ink">{tc("askTitle")}</h2>
        <p className="text-[12.5px] font-semibold leading-relaxed text-ink-2">{tc("askBody")}</p>
        <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </section>
    </div>
  );
}
