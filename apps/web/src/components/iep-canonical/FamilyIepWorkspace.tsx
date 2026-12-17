"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { listFamilyDrafts } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { PrivateFamilyDraftSection } from "@/components/iep/parent/ParentIepReview";
import styles from "@/components/family-iep/home/PlanReading.module.css";
import { FamilyIepCanonical } from "./FamilyIepCanonical";

export function FamilyIepWorkspace({ learnerId, rebuilt }: { learnerId: string; rebuilt?: boolean }) {
  const locale = useLocale();
  const record = (
    <FamilyIepCanonical
      learnerId={learnerId}
      readingLocale={rebuilt ? locale : undefined}
      familyTools={(hasSchoolPlan, versionId) => (
        <FamilyTools key={learnerId} learnerId={learnerId} hasSchoolPlan={hasSchoolPlan} versionId={versionId} />
      )}
    />
  );
  return rebuilt ? <main className={styles.reader}>{record}</main> : record;
}

function FamilyTools({ learnerId, hasSchoolPlan, versionId }: {
  learnerId: string; hasSchoolPlan: boolean; versionId?: string;
}) {
  const t = useTranslations("iep.familyTools");
  const drafts = useResult(() => listFamilyDrafts(learnerId), [learnerId], { identity: learnerId });
  const [announcement, setAnnouncement] = React.useState("");
  const id = encodeURIComponent(learnerId);
  return <section className="space-y-3">
    <nav aria-label={t("label")} className="flex flex-wrap gap-4 text-sm font-bold text-action underline">
      <Link href={`/learners/${id}/iep/ingestion`}>{t("upload")}</Link>
      {hasSchoolPlan && <Link href={`/family/${id}/request`}>{t("request")}</Link>}
    </nav>
    <p aria-live="polite" className="sr-only">{announcement}</p>
    <PrivateFamilyDraftSection learnerId={learnerId} canonicalEnabled hasSchoolPlan={hasSchoolPlan}
      currentVersionId={versionId} draftsResult={drafts} onAnnounce={setAnnouncement} onShared={drafts.reload} />
  </section>;
}
