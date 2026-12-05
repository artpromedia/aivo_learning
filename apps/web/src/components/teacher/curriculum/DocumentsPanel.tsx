"use client";

/**
 * Source documents side panel (teacher.curriculum.documents.*). Real rows
 * from api.listCurriculumDocuments with dot+text parse-status chips, a real
 * retry for failed parses, and an authenticated download through the BFF
 * (plain <a> — the BFF forwards the session, no public URLs).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Download, FileText, RotateCcw, Upload } from "lucide-react";
import * as api from "@/lib/api";
import { parseExtraction } from "@/lib/api/teacher-curriculum";
import { useResult } from "@/lib/api/useResult";
import { Badge, Button, Card, useToast } from "@/components/primitives";
import { ErrorState, Loading } from "@/components/states";
import { formatDate } from "@/lib/time";
import { ExtractionFacts } from "./SourceReview";
import { documentStatusChip, extractionStatusChip, humanSize } from "./shared";

export function DocumentsPanel({ onReupload }: { onReupload?: () => void } = {}) {
  const t = useTranslations("teacher.curriculum");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const docs = useResult(() => api.listCurriculumDocuments(), []);
  const [retryingId, setRetryingId] = React.useState<string | null>(null);

  const retry = async (documentId: string) => {
    setRetryingId(documentId);
    const r = await api.retryCurriculumParse(documentId);
    setRetryingId(null);
    if (r.status === "success" && r.data?.queued) {
      // Persisted fact: the parse job is queued again.
      toast(t("documents.queued"));
      docs.reload();
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  return (
    <Card padding="sm" as="aside" aria-label={t("documents.title")}>
      <h3 className="mb-3 font-heading text-base font-bold text-ink">{t("documents.title")}</h3>

      {docs.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
      {docs.status === "error" && (
        <ErrorState onRetry={docs.reload} className="px-4 py-6" />
      )}
      {docs.status === "success" && (docs.data ?? []).length === 0 && (
        <p className="rounded-input border border-dashed border-default bg-surface/40 px-3 py-5 text-center text-sm text-muted">
          {t("documents.empty")}
        </p>
      )}
      {docs.status === "success" && (docs.data ?? []).length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {(docs.data ?? []).map((doc) => {
            const infected = doc.malwareScanStatus === "infected";
            // CONTRACT.md §2: null when this backend does not report extraction.
            const extraction = parseExtraction((doc as { extraction?: unknown }).extraction);
            // A file nothing could be read from is never shown as "Parsed".
            const chip =
              !infected && extraction?.status === "unreadable"
                ? extractionStatusChip("unreadable", t)
                : documentStatusChip(doc, t);
            const failed = !infected && doc.parseStatus === "failed";
            const unreadable = !infected && extraction?.status === "unreadable";
            return (
              <li
                key={doc.id}
                className="rounded-input border border-default bg-surface/40 px-3 py-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10">
                    <FileText className="size-4 text-primary" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-ink" title={doc.fileName}>
                      {doc.fileName}
                    </div>
                    <div className="text-xs text-muted">
                      {humanSize(doc.byteSize)}
                      {doc.uploadedAt ? ` · ${formatDate(doc.uploadedAt)}` : ""}
                    </div>
                  </div>
                  <Badge tone={chip.tone} dot className="shrink-0">
                    {chip.label}
                  </Badge>
                </div>
                {!infected && extraction && (
                  <div className="mt-2">
                    <ExtractionFacts extraction={extraction} compact />
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {failed && (
                    <Button
                      variant="secondary"
                      size="sm"
                      shape="rounded"
                      className="h-8 px-3 text-xs"
                      loading={retryingId === doc.id}
                      onClick={() => retry(doc.id)}
                      leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
                    >
                      {t("documents.retryParse")}
                    </Button>
                  )}
                  {(failed || unreadable) && onReupload && (
                    <Button
                      variant="secondary"
                      size="sm"
                      shape="rounded"
                      className="h-8 px-3 text-xs"
                      onClick={onReupload}
                      leftIcon={<Upload className="size-3.5" aria-hidden />}
                    >
                      {t("documents.reupload")}
                    </Button>
                  )}
                  {!infected && (
                    // Authenticated download via the BFF (session cookie travels
                    // with the same-origin request).
                    <a
                      href={`/api/bff/family/api/teacher/curriculum/documents/${encodeURIComponent(doc.id)}/download`}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Download className="size-3.5" aria-hidden />
                      {t("documents.download")}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
