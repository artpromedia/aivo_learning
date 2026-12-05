"use client";

/**
 * Published tab (teacher.curriculum.versions.*): live PUBLISHED versions with
 * their supersedes chain (resolved against the full version list), the
 * versions.historicalNote guarantee, an Archive action behind ConfirmDialog,
 * and the source-documents side panel.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { BookOpen } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumVersionSummary } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Badge, Button, Card, useToast } from "@/components/primitives";
import { ConfirmDialog, EmptyState, ErrorState, Loading } from "@/components/states";
import { formatDate } from "@/lib/time";
import { subjectLabel, versionStatusChip } from "./shared";
import { DocumentsPanel } from "./DocumentsPanel";

/** Walk the supersedesVersionId chain (bounded — defensive against cycles). */
function historyChain(
  version: CurriculumVersionSummary,
  byId: Map<string, CurriculumVersionSummary>,
): CurriculumVersionSummary[] {
  const chain: CurriculumVersionSummary[] = [];
  let cursor = version.supersedesVersionId;
  const seen = new Set<string>([version.id]);
  while (cursor && !seen.has(cursor) && chain.length < 20) {
    seen.add(cursor);
    const prev = byId.get(cursor);
    if (!prev) break;
    chain.push(prev);
    cursor = prev.supersedesVersionId;
  }
  return chain;
}

export function PublishedTab({
  onOpen,
  onReupload,
}: {
  onOpen?: (versionId: string) => void;
  onReupload?: () => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const published = useResult(() => api.listCurriculumVersions("PUBLISHED"), []);
  // Full list (all statuses) resolves the supersedes chain for history context.
  const all = useResult(() => api.listCurriculumVersions(), []);

  const [archiving, setArchiving] = React.useState<CurriculumVersionSummary | null>(null);
  const [archiveBusy, setArchiveBusy] = React.useState(false);

  const confirmArchive = async () => {
    if (!archiving) return;
    setArchiveBusy(true);
    const r = await api.archiveCurriculumVersion(archiving.id);
    setArchiveBusy(false);
    setArchiving(null);
    if (r.status === "success" && r.data) {
      toast(t("versions.archivedToast"), { tone: "success" });
      published.reload();
      all.reload();
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  const allById = React.useMemo(
    () => new Map((all.data ?? []).map((x) => [x.id, x])),
    [all.data],
  );

  const list = (
    <>
      {published.status === "loading" && <Loading label={tc("states.loading")} />}
      {published.status === "error" && (
        <ErrorState onRetry={published.reload} />
      )}
      {published.status === "success" && (published.data ?? []).length === 0 && (
        <EmptyState
          variant="compact"
          icon={<BookOpen className="size-7" aria-hidden />}
          title={t("tabs.published")}
          body={t("versions.emptyBody")}
        />
      )}
      {published.status === "success" && (published.data ?? []).length > 0 && (
        <div className="flex flex-col gap-3">
          {(published.data ?? []).map((v) => {
            const chip = versionStatusChip(v.status, t);
            const chain = all.status === "success" ? historyChain(v, allById) : [];
            return (
              <Card key={v.id} padding="sm" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-heading text-base font-bold text-ink">
                      {v.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone="teal" dot>{subjectLabel(v.subject, t, tsn)}</Badge>
                      {v.gradeLevel && <Badge tone="neutral">{v.gradeLevel}</Badge>}
                      {v.academicYear && <Badge tone="neutral">{v.academicYear}</Badge>}
                      <Badge tone="neutral">v{v.versionNumber}</Badge>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={chip.tone} dot>{chip.label}</Badge>
                    {onOpen && (
                      <Button variant="secondary" size="sm" shape="rounded" onClick={() => onOpen(v.id)}>
                        {t("published.view")}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      shape="rounded"
                      onClick={() => setArchiving(v)}
                    >
                      {t("versions.archive")}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-muted">
                  {v.publishedAt && (
                    <span>
                      {/* label reuse: publish.effectiveFrom covers the start date */}
                      {t("publish.effectiveFrom")}: {formatDate(v.effectiveFrom ?? v.publishedAt)}
                    </span>
                  )}
                  {v.effectiveTo && (
                    <span>
                      {t("publish.effectiveTo")}: {formatDate(v.effectiveTo)}
                    </span>
                  )}
                </div>

                {v.changeSummary && (
                  <p className="text-sm leading-relaxed text-muted-strong">
                    {t("publish.changeSummary")}: {v.changeSummary}
                  </p>
                )}

                {(chain.length > 0 || v.supersedesVersionId) && (
                  <div className="rounded-input border border-default bg-surface/50 px-3.5 py-3">
                    <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                      {t("versions.title")}
                    </div>
                    <ul className="flex flex-col gap-1">
                      {chain.map((prev) => {
                        const prevChip = versionStatusChip(prev.status, t);
                        return (
                          <li
                            key={prev.id}
                            className="flex flex-wrap items-center gap-2 text-xs text-muted-strong"
                          >
                            <Badge tone={prevChip.tone} dot>{prevChip.label}</Badge>
                            <span className="font-extrabold">v{prev.versionNumber}</span>
                            <span className="min-w-0 truncate">{prev.title}</span>
                            {prev.changeSummary && (
                              <span className="text-muted">— {prev.changeSummary}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-2 text-xs italic text-muted">
                      {t("versions.historicalNote")}
                    </p>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>{list}</div>
      <DocumentsPanel onReupload={onReupload} />

      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        onConfirm={confirmArchive}
        title={t("versions.archive")}
        body={t("versions.archiveConfirm")}
        confirmLabel={t("versions.archive")}
        cancelLabel={tc("actions.cancel")}
        loading={archiveBusy}
      />
    </div>
  );
}
