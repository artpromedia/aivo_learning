"use client";

/**
 * Read-only detail of a published or archived version (CONTRACT.md §3, §6):
 * the stored units and goals with their source anchors, where the version
 * stands (lineage, who it applies to) and what was actually applied to
 * pacing. Nothing here can change the version — corrections are a new one.
 *
 * A publish acknowledgement is not proof that pacing was updated, so pacing
 * comes only from the application-status read, and an unknown or unreadable
 * status stays neutral.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, Lock } from "lucide-react";
import {
  getCurriculumApplicationStatus,
  type TeacherCurriculumDetail,
  type VersionLineage,
} from "@/lib/api/teacher-curriculum";
import { useResult } from "@/lib/api/useResult";
import { formatDate, formatDateTime } from "@/lib/time";
import { Badge, Button, Card } from "@/components/primitives";
import { toEditable } from "./draft-model";
import { ObjectiveMappingsPanel } from "./ObjectiveMappingsPanel";
import { ObjectiveSource, ObjectiveStatuses, SourceSummary, TeacherConstraints } from "./SourceReview";
import {
  assignmentScopeLabel,
  assignmentStatusChip,
  pacingStatusChip,
  subjectLabel,
  versionStatusChip,
} from "./shared";

function PacingStatus({ versionId }: { versionId: string }) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const applied = useResult(() => getCurriculumApplicationStatus(versionId), [versionId]);
  const loading = applied.status === "loading";
  const data = applied.status === "success" ? applied.data : null;
  const chip = data ? pacingStatusChip(data.pacing.status, t) : null;
  return (
    <Card padding="sm" as="section" aria-label={t("published.pacingTitle")} className="flex flex-col gap-2">
      <h3 className="font-heading text-base font-bold text-ink">{t("published.pacingTitle")}</h3>
      {loading && <p role="status" className="text-sm text-muted">{tc("states.loading")}</p>}
      {!loading && !data && (
        <div className="flex flex-wrap items-center gap-2.5" data-pacing-status="unavailable">
          <Badge tone="neutral" dot>{t("published.pacing.unavailable")}</Badge>
          <Button variant="secondary" size="sm" shape="rounded" className="h-8 px-3 text-xs" onClick={applied.reload}>
            {tc("actions.tryAgain")}
          </Button>
        </div>
      )}
      {data && chip && (
        <div className="flex flex-col gap-2" data-pacing-status={data.pacing.status}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-muted-strong">
            <Badge tone={chip.tone} dot>{chip.label}</Badge>
            {data.pacing.appliedAt && <span>{t("published.pacingAppliedAt", { date: formatDateTime(data.pacing.appliedAt) })}</span>}
            {data.pacing.receiptId && <span className="font-mono">{t("published.receipt", { id: data.pacing.receiptId })}</span>}
          </div>
          {data.scopes.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {data.scopes.map((scope) => {
                const scopeChip = pacingStatusChip(scope.status, t);
                return (
                  <li key={`${scope.scopeType}:${scope.scopeId}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-muted-strong">
                    <span>{assignmentScopeLabel(scope.scopeType, t)}</span>
                    <span className="font-mono">{scope.scopeId}</span>
                    <Badge tone={scopeChip.tone} dot>{scopeChip.label}</Badge>
                    {scope.receiptId && <span className="font-mono">{t("published.receipt", { id: scope.receiptId })}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <p className="text-xs text-muted">{t("published.pacingNote")}</p>
    </Card>
  );
}

function Lineage({ lineage, onOpenVersion }: { lineage: VersionLineage; onOpenVersion: (versionId: string) => void }) {
  const t = useTranslations("teacher.curriculum");
  const linkClass =
    "rounded-md text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  return (
    <Card padding="sm" as="section" aria-label={t("published.lineageTitle")} className="flex flex-col gap-2.5">
      <h3 className="font-heading text-base font-bold text-ink">{t("published.lineageTitle")}</h3>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-muted-strong">
        {lineage.publishedAt && <span>{t("published.publishedAt", { date: formatDateTime(lineage.publishedAt) })}</span>}
        {lineage.effectiveFrom && <span>{t("publish.effectiveFrom")}: {formatDate(lineage.effectiveFrom)}</span>}
        {lineage.effectiveTo && <span>{t("publish.effectiveTo")}: {formatDate(lineage.effectiveTo)}</span>}
      </div>
      {(lineage.supersedesVersionId || lineage.supersededByVersionId) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {lineage.supersedesVersionId && (
            <button type="button" className={linkClass} onClick={() => onOpenVersion(lineage.supersedesVersionId as string)}>
              {t("published.openSuperseded")}
            </button>
          )}
          {lineage.supersededByVersionId && (
            <button type="button" className={linkClass} onClick={() => onOpenVersion(lineage.supersededByVersionId as string)}>
              {t("published.openSuperseding")}
            </button>
          )}
        </div>
      )}
      <div>
        <div className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("published.assignmentsTitle")}</div>
        {lineage.assignments.length === 0 ? (
          <p className="mt-1 text-sm text-muted-strong">{t("published.noAssignments")}</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {lineage.assignments.map((a) => {
              const chip = assignmentStatusChip(a.status, t);
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink" data-assignment-status={a.status}>
                  <span className="font-bold">{a.scopeName ?? assignmentScopeLabel(a.scopeType, t)}</span>
                  {a.scopeName && <span className="text-xs font-bold text-muted">{assignmentScopeLabel(a.scopeType, t)}</span>}
                  <Badge tone={chip.tone} dot>{chip.label}</Badge>
                  <span className="text-xs font-bold text-muted-strong">
                    {a.effectiveFrom ? `${t("publish.effectiveFrom")}: ${formatDate(a.effectiveFrom)}` : ""}
                    {a.effectiveTo ? ` · ${t("publish.effectiveTo")}: ${formatDate(a.effectiveTo)}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted">{t("versions.historicalNote")}</p>
    </Card>
  );
}

export interface PublishedDetailProps {
  detail: TeacherCurriculumDetail;
  onBack: () => void;
  /** Open another version of the lineage (replaced / replacing). */
  onOpenVersion: (versionId: string) => void;
}

export function PublishedDetail({ detail, onBack, onOpenVersion }: PublishedDetailProps) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const tc = useTranslations("common");
  const version = detail.version;
  const chip = versionStatusChip(version.status, t);
  const units = React.useMemo(() => toEditable(detail.units), [detail.units]);

  return (
    <div className="flex flex-col gap-4" data-version-view="read-only">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" shape="rounded" onClick={onBack} leftIcon={<ArrowLeft className="size-4" aria-hidden />}>
          {tc("actions.back")}
        </Button>
        <h2 className="min-w-0 truncate font-heading text-xl font-bold text-ink">{version.title}</h2>
        <Badge tone={chip.tone} dot>{chip.label}</Badge>
        <Badge tone="neutral" icon={<Lock className="size-3" aria-hidden />}>{t("published.readOnly")}</Badge>
      </div>

      <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted-strong">
        {t("publish.invariantImmutable")}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="teal" dot>{subjectLabel(version.subject, t, tsn)}</Badge>
        {version.gradeLevel != null && <Badge tone="neutral">{version.gradeLevel}</Badge>}
        {version.academicYear != null && <Badge tone="neutral">{version.academicYear}</Badge>}
        <Badge tone="neutral">v{version.versionNumber}</Badge>
        {detail.revision && <Badge tone="neutral">{t("published.revision", { revision: detail.revision.number })}</Badge>}
      </div>

      {detail.lineage ? (
        <Lineage lineage={detail.lineage} onOpenVersion={onOpenVersion} />
      ) : (
        <p className="rounded-input border border-default bg-surface px-4 py-3 text-sm text-muted-strong">
          {t("published.lineageUnavailable")}
        </p>
      )}

      <PacingStatus versionId={version.id} />

      {detail.source && <SourceSummary source={detail.source} />}

      <ObjectiveMappingsPanel
        versionId={version.id}
        mappingAttention={detail.mappingAttention}
        unverifiedStandards={detail.unverifiedStandards}
      />

      {units.map((unit) => {
        const statedDates = [unit.startDate, unit.endDate].filter((d): d is string => Boolean(d)).map((d) => formatDate(d));
        return (
          <Card key={unit.key} padding="sm" as="section" aria-label={unit.title}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-heading text-base font-bold text-ink">{unit.title}</h3>
              <span className="text-xs font-bold text-muted-strong">
                {t("review.term", { n: unit.termNumber })} · {t("review.duration")}: {unit.durationWeeks}
              </span>
            </div>
            {(unit.termLabel || statedDates.length > 0) && (
              <p className="mt-1 text-xs font-bold text-muted-strong">
                {t("source.statedInFile")}{" "}
                {[unit.termLabel, statedDates.join(" – ")].filter(Boolean).join(" · ")}
              </p>
            )}
            {unit.topics.length > 0 && (
              <p className="mt-2 text-sm text-muted-strong">
                <span className="font-bold">{t("review.topics")}:</span> {unit.topics.join(", ")}
              </p>
            )}
            {unit.vocabulary.length > 0 && (
              <p className="mt-1 text-sm text-muted-strong">
                <span className="font-bold">{t("review.vocabulary")}:</span> {unit.vocabulary.join(", ")}
              </p>
            )}
            <div className="mt-3 text-sm font-extrabold text-slate-700">{t("review.objectives")}</div>
            <ul className="mt-1.5 flex flex-col gap-2.5">
              {unit.objectives.map((obj) => (
                <li key={obj.key} className="rounded-input border border-default bg-surface/50 p-3" data-objective-id={obj.id ?? ""}>
                  <p className="whitespace-pre-wrap text-sm text-ink">{obj.text}</p>
                  {obj.standards.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {obj.standards.map((s) => (
                        <Badge
                          key={s.key}
                          dot
                          tone={s.validationStatus === "valid" ? "success" : s.validationStatus === "invalid" ? "error" : "neutral"}
                        >
                          <span className="font-mono">{s.code}</span>
                          <span aria-hidden>·</span>
                          {s.validationStatus === "valid"
                            ? t("review.validName")
                            : s.validationStatus === "invalid"
                              ? t("review.invalidName")
                              : t("review.pendingName")}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <ObjectiveStatuses catalogueStatus={obj.catalogueStatus} skillMatchStatus={obj.skillMatchStatus} />
                  <TeacherConstraints lines={obj.teacherConstraints} />
                  <ObjectiveSource versionId={version.id} objectiveId={obj.id} anchor={obj.sourceAnchor} />
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
