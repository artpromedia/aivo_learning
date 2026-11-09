"use client";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/primitives";
import { SectionStateProvider, useSectionSource } from "@/components/ui/SectionState";
import { StatStrip } from "@/components/ui/StatStrip";
import { getLearningEvidence, type EvidenceRead } from "@/lib/platform-api/learning-evidence";
import { LEARNING_EVIDENCE_SOURCE_ID } from "@/lib/platform-api/source-ids";

export function EvidenceClient() {
  return <SectionStateProvider><EvidenceContent /></SectionStateProvider>;
}
function EvidenceContent() {
  const t = useTranslations("paA.evidence");
  const [read, setRead] = useState<EvidenceRead | null>(null);
  const load = useCallback(async () => {
    setRead(null);
    setRead(await getLearningEvidence());
  }, []);
  useEffect(() => { void load(); }, [load]);
  useSectionSource(LEARNING_EVIDENCE_SOURCE_ID, {
    kind: "summary", status: read === null ? "loading" : read.status === "error" ? "failed" : "ready",
    freshness: read?.status === "success" ? "live" : "unavailable",
  }, load);
  const data = read?.status === "success" ? read.data : null;
  return <>
    <PageHeader title={t("title")} subtitle={t("subtitle")} />
    {read === null ? <p role="status">{t("loading")}</p> : read.status === "error" ?
      <p role="alert" className="rounded-md border border-plane-200 bg-white p-4 text-sm">{t(read.reason)}</p> :
      <>
        <StatStrip sourceId={LEARNING_EVIDENCE_SOURCE_ID} items={[
          { label: t("events"), value: String(data!.dataQuality.totalEvents) },
          { label: t("excluded"), value: String(data!.dataQuality.excludedIncompleteCohort) },
          { label: t("weeks"), value: String(data!.dataQuality.weeksObserved) },
        ]} />
        <dl className="space-y-2 text-sm">
          <dt>{t("source")}</dt><dd>{data!.sourceAsOf ?? t("unknown")}</dd>
          <dt>{t("generated")}</dt><dd>{data!.generatedAt}</dd>
        </dl>
      </>}
  </>;
}
