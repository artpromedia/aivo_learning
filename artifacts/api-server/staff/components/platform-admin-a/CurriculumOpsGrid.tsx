"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import type { CurriculumOpsJob } from "@/lib/platform-api/curriculum-ops";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { SnapshotGrid } from "./SnapshotGrid";

export function CurriculumOpsGrid({ jobs }: { jobs: CurriculumOpsJob[] }) {
  const t = useTranslations("paA.curriculumOps");
  return <SnapshotGrid sourceId={CONTENT_SOURCE_IDS.ops} asOf={null} heading={t("queue")} rows={jobs} emptyTitle={t("noProblems")} emptyBody={t("readOnlyQueue")} columns={[
    { key: "document", label: t("document"), cardRole: "title", cell: (job) => job.fileName ?? job.documentId },
    { key: "tenant", label: t("tenant"), cell: (job) => job.tenantId ?? t("unavailable") },
    { key: "status", label: t("status"), cardRole: "badge", cell: (job) => <Badge tone={job.status === "dead_letter" ? "danger" : "warn"}>{t.has(`statuses.${job.status}`) ? t(`statuses.${job.status}`) : t("unavailable")}</Badge> },
    { key: "attempts", label: t("attempts"), align: "right", cell: (job) => `${job.attempts}/${job.maxAttempts}` },
    { key: "error", label: t("lastError"), cell: (job) => job.lastError ?? t("notRecorded") },
  ]} />;
}
