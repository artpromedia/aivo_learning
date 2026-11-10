"use client";

/**
 * Opens exactly one curriculum version (CONTRACT.md §3): a draft in the
 * review editor, a published or archived version as read-only detail. A
 * version that cannot be read says so and offers the way back — it never
 * falls through to another version or to a list that looks like success.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getTeacherCurriculumDetail } from "@/lib/api/teacher-curriculum";
import { useResult } from "@/lib/api/useResult";
import { Button, Card } from "@/components/primitives";
import { ErrorState, Loading } from "@/components/states";
import { PublishedDetail } from "./PublishedDetail";
import { ReviewEditor, type LeaveRequest } from "./ReviewEditor";
import { isEditableVersionStatus } from "./shared";

export interface VersionViewProps {
  versionId: string;
  onBack: () => void;
  onPublished: (versionId: string) => void;
  onOpenVersion: (versionId: string) => void;
  leaveRequestRef?: React.MutableRefObject<LeaveRequest | null>;
}

export function VersionView({ versionId, onBack, onPublished, onOpenVersion, leaveRequestRef }: VersionViewProps) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const detail = useResult(() => getTeacherCurriculumDetail(versionId), [versionId]);

  if (detail.status === "loading") return <Loading label={tc("states.loading")} />;

  const ref = detail.error?.ref ?? null;
  const refused = ref === "AIVO-SVC-403" || ref === "AIVO-SVC-404";
  if (refused || (detail.status === "success" && !detail.data)) {
    return (
      <Card padding="sm" role="alert" data-version-view="unavailable" className="flex flex-col items-start gap-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("published.unavailableTitle")}</h2>
        <p className="text-sm leading-relaxed text-muted-strong">{t("published.unavailableBody")}</p>
        {ref && <p className="text-xs text-muted">{tc("states.errorRef", { ref })}</p>}
        <Button size="sm" shape="rounded" onClick={onBack}>
          {t("published.backToList")}
        </Button>
      </Card>
    );
  }
  if (detail.status === "error" || !detail.data) {
    return (
      <ErrorState
        onRetry={detail.reload}
        code={detail.error?.code}
        refText={ref ? tc("states.errorRef", { ref }) : undefined}
      />
    );
  }

  const data = detail.data;
  if (!data.readOnly && isEditableVersionStatus(data.version.status)) {
    return (
      <ReviewEditor
        key={data.version.id}
        detail={data}
        onBack={onBack}
        onPublished={onPublished}
        leaveRequestRef={leaveRequestRef}
      />
    );
  }
  return <PublishedDetail detail={data} onBack={onBack} onOpenVersion={onOpenVersion} />;
}
