"use client";

/**
 * Version list tabs: "My curricula" (all statuses) and "Needs review"
 * (status=NEEDS_REVIEW). Cards in an editable status open the review editor.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { BookOpen, ChevronRight } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumVersionSummary } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Badge, Button, Card } from "@/components/primitives";
import { EmptyState, ErrorState, Loading } from "@/components/states";
import { formatDate } from "@/lib/time";
import { isEditableVersionStatus, subjectLabel, versionStatusChip } from "./shared";

function VersionCard({
  version,
  onOpen,
}: {
  version: CurriculumVersionSummary;
  onOpen?: (id: string) => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const chip = versionStatusChip(version.status, t);
  const clickable = onOpen && isEditableVersionStatus(version.status);

  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate font-heading text-base font-bold text-ink">{version.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <Badge tone="teal" dot>{subjectLabel(version.subject, t)}</Badge>
          {version.gradeLevel && <Badge tone="neutral">{version.gradeLevel}</Badge>}
          {version.academicYear && <Badge tone="neutral">{version.academicYear}</Badge>}
          <Badge tone="neutral">v{version.versionNumber}</Badge>
        </div>
        <div className="mt-1.5 text-[12.5px] text-muted">{formatDate(version.createdAt)}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge tone={chip.tone} dot>{chip.label}</Badge>
        {clickable && <ChevronRight className="size-4 text-muted-faint" aria-hidden />}
      </div>
    </>
  );

  if (clickable) {
    return (
      <Card padding="none" className="transition-colors hover:border-primary/40">
        <button
          type="button"
          onClick={() => onOpen(version.id)}
          className="flex w-full items-center gap-3 rounded-card p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {body}
        </button>
      </Card>
    );
  }
  return <Card padding="sm" className="flex items-center gap-3">{body}</Card>;
}

export function MineTab({
  onOpen,
  onAdd,
}: {
  onOpen: (versionId: string) => void;
  onAdd: () => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const versions = useResult(() => api.listCurriculumVersions(), []);

  if (versions.status === "loading") return <Loading label={tc("states.loading")} />;
  if (versions.status === "error") {
    return <ErrorState body={versions.error?.message} onRetry={versions.reload} />;
  }
  const rows = versions.data ?? [];
  if (rows.length === 0) {
    return (
      <EmptyState
        variant="compact"
        icon={<BookOpen className="size-7" aria-hidden />}
        title={t("tabs.mine")}
        body={t("mine.empty")}
        action={
          <Button size="sm" shape="rounded" onClick={onAdd}>
            {t("intake.title")}
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {rows.map((v) => (
        <VersionCard key={v.id} version={v} onOpen={onOpen} />
      ))}
    </div>
  );
}

export function NeedsReviewTab({ onOpen }: { onOpen: (versionId: string) => void }) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const versions = useResult(() => api.listCurriculumVersions("NEEDS_REVIEW"), []);

  if (versions.status === "loading") return <Loading label={tc("states.loading")} />;
  if (versions.status === "error") {
    return <ErrorState body={versions.error?.message} onRetry={versions.reload} />;
  }
  const rows = versions.data ?? [];
  if (rows.length === 0) {
    return (
      <EmptyState
        variant="compact"
        icon={<BookOpen className="size-7" aria-hidden />}
        title={t("tabs.needsReview")}
        body={t("review.empty")}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {rows.map((v) => (
        <VersionCard key={v.id} version={v} onOpen={onOpen} />
      ))}
    </div>
  );
}
