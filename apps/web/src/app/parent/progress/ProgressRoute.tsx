"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FamilyProgress } from "@/components/parent/views/FamilyProgress";
import { ParentProgressPanel } from "@/components/parent/views/ProgressView";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * Top-level parent Progress, scoped to the active learner.
 *
 * Mobile has always had Progress as a first-class destination while the web
 * reached it only from inside a learner's profile. Same job, same data, now on
 * both platforms. The heading names the learner, so a parent with more than one
 * child is never in doubt about whose progress they are reading.
 */
export function ProgressRoute({ rebuilt }: { rebuilt: boolean }) {
  const t = useTranslations("parent.progress");
  const roster = useTranslations("parent.learners");
  const tc = useTranslations("common");
  const { status, errorCode, learners, activeLearner, reload } = useParentLearners();

  if (status === "loading") return <ParentPageSurface><Loading label={tc("states.loading")} card /></ParentPageSurface>;

  if (status === "error" || (learners.length > 0 && !activeLearner)) {
    return <ParentPageSurface><ErrorState code={errorCode} title={roster("errorTitle")} onRetry={reload} /></ParentPageSurface>;
  }
  if (!activeLearner) {
    return (
      <ParentPageSurface><EmptyState
        illustration={rebuilt ? null : "coach"}
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={<Link href="/onboarding/learner/new" className="font-extrabold text-action">{t("addLearner")}</Link>}
      /></ParentPageSurface>
    );
  }

  if (rebuilt) {
    return <FamilyProgress key={activeLearner.id} learnerId={activeLearner.id} name={activeLearner.firstName} />;
  }

  return (
    <ParentPageSurface><div>
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted">
        {t("scopedTo", { learner: activeLearner.firstName })}{" "}
        <Link
          href={`/parent/learners/${activeLearner.id}`}
          className="font-extrabold text-action underline-offset-2 hover:underline"
        >
          {t("openProfile")}
        </Link>
      </p>
      <div className="mt-5">
        <ParentProgressPanel learnerId={activeLearner.id} />
      </div>
    </div></ParentPageSurface>
  );
}
