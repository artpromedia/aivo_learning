"use client";

/**
 * Source fidelity pieces of the curriculum workspace (CONTRACT.md §2, §3):
 * what was read from the teacher's file, where each goal came from, and the
 * statuses the server reports for a goal. Everything here is capability-gated
 * by the caller: a field the server did not send renders nothing.
 *
 * Source text is untrusted DATA. It is only ever rendered as a React text
 * node — never as markup, a link, or anything that is acted on.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import {
  getObjectiveSource,
  type ExtractionInfo,
  type ObjectiveSourceRead,
  type SourceAnchor,
  type SourceInfo,
} from "@/lib/api/teacher-curriculum";
import { cn } from "@/lib/cn";
import { Badge, Button, Card } from "@/components/primitives";
import { Spinner } from "@/components/states";
import {
  catalogueStatusChip,
  extractionOriginLabel,
  extractionStatusChip,
  omittedReasonLabel,
  skillMatchStatusChip,
} from "./shared";

type T = ReturnType<typeof useTranslations>;

/** "3 of 5 pages read", or null when the server reported no usable counts. */
function coverageLine(extraction: ExtractionInfo, t: T): string | null {
  const coverage = extraction.coverage;
  if (!coverage || coverage.unitsRead === null || coverage.unitsTotal === null) return null;
  return t("source.coverage", { read: coverage.unitsRead, total: coverage.unitsTotal, unit: coverage.unit || "other" });
}

/** Status chip, how it was read, coverage and the left-out sections of one extraction. */
export function ExtractionFacts({ extraction, compact = false }: { extraction: ExtractionInfo; compact?: boolean }) {
  const t = useTranslations("teacher.curriculum");
  const chip = extractionStatusChip(extraction.status, t);
  const origin = extractionOriginLabel(extraction.origin, t);
  const coverage = coverageLine(extraction, t);
  const unreadable = extraction.status === "unreadable" || extraction.origin === "none";
  return (
    <div className="flex flex-col gap-2" data-extraction-status={extraction.status}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-bold text-muted-strong">
        <Badge tone={chip.tone} dot>{chip.label}</Badge>
        {origin && <span>{origin}</span>}
        <span>{coverage ?? t("source.coverageUnknown")}</span>
      </div>
      {unreadable && (
        <p className="rounded-input border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
          {t("source.unreadableBody")}
        </p>
      )}
      {extraction.omitted.length > 0 && (
        <div className="rounded-input border border-amber-200 bg-amber-50 px-3 py-2">
          <div className="text-sm font-extrabold text-amber-800">
            {t("source.omittedTitle", { count: extraction.omitted.length })}
          </div>
          {!compact && (
            <ul className="mt-1 flex flex-col gap-0.5 text-sm text-amber-900">
              {extraction.omitted.map((section, i) => (
                <li key={`${section.label}-${i}`}>
                  <span className="font-bold">{section.label}</span>
                  <span> — {omittedReasonLabel(section.reason, t)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Version-level card: which file this draft came from and how much of it was read. */
export function SourceSummary({ source }: { source: SourceInfo }) {
  const t = useTranslations("teacher.curriculum");
  return (
    <Card padding="sm" as="section" aria-label={t("source.title")} className="flex flex-col gap-2.5">
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10">
          <FileText className="size-4 text-primary" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="font-heading text-base font-bold text-ink">{t("source.title")}</h3>
          <div className="truncate text-sm font-bold text-muted-strong" title={source.fileName ?? undefined}>
            {source.fileName ?? t("source.noFile")}
          </div>
          {source.documentId && (
            <div className="truncate font-mono text-xs text-muted">{t("source.documentId", { id: source.documentId })}</div>
          )}
        </div>
      </div>
      <ExtractionFacts extraction={source.extraction} />
    </Card>
  );
}

/**
 * Catalogue status and skill-match status of one goal, as two separate
 * dot+text statuses. `stale` = the goal on screen was edited since the save
 * these statuses describe, so neither is shown as a verdict on it.
 */
export function ObjectiveStatuses({
  catalogueStatus,
  skillMatchStatus,
  stale = false,
}: {
  catalogueStatus: string | undefined;
  skillMatchStatus: string | undefined;
  stale?: boolean;
}) {
  const t = useTranslations("teacher.curriculum");
  if (catalogueStatus === undefined && skillMatchStatus === undefined) return null;
  if (stale) {
    return (
      <div className="mt-2">
        <Badge tone="neutral" dot>{t("status.edited")}</Badge>
      </div>
    );
  }
  const catalogue = catalogueStatus === undefined ? null : catalogueStatusChip(catalogueStatus, t);
  const skill = skillMatchStatus === undefined ? null : skillMatchStatusChip(skillMatchStatus, t);
  return (
    <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
      {catalogue && (
        <div className="flex items-center gap-1.5" data-catalogue-status={catalogueStatus}>
          <dt className="text-xs font-bold text-muted">{t("status.catalogueLabel")}</dt>
          <dd><Badge tone={catalogue.tone} dot>{catalogue.label}</Badge></dd>
        </div>
      )}
      {skill && (
        <div className="flex items-center gap-1.5" data-skill-match-status={skillMatchStatus}>
          <dt className="text-xs font-bold text-muted">{t("status.skillLabel")}</dt>
          <dd><Badge tone={skill.tone} dot>{skill.label}</Badge></dd>
        </div>
      )}
    </dl>
  );
}

/** Method/material lines the teacher's file requires for this goal. */
export function TeacherConstraints({ lines }: { lines: string[] | undefined }) {
  const t = useTranslations("teacher.curriculum");
  if (!lines || lines.length === 0) return null;
  return (
    <div className="mt-2 rounded-input border border-default bg-card px-3 py-2">
      <div className="text-xs font-extrabold text-muted-strong">{t("source.constraints")}</div>
      <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5 text-sm text-ink">
        {lines.map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Where one goal came from. `anchor === undefined` (the server does not
 * report anchors) renders nothing; `null` says so in words. With an anchor,
 * "See where this came from" loads the excerpt on demand.
 */
export function ObjectiveSource({
  versionId,
  objectiveId,
  anchor,
}: {
  versionId: string;
  /** null for a goal that is not stored yet — it has no source. */
  objectiveId: string | null;
  anchor: SourceAnchor | null | undefined;
}) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const [open, setOpen] = React.useState(false);
  const [read, setRead] = React.useState<ObjectiveSourceRead | "loading" | null>(null);
  const requestRef = React.useRef(0);
  const panelId = React.useId();

  const load = React.useCallback(async () => {
    if (!objectiveId) return;
    const request = ++requestRef.current;
    setRead("loading");
    const result = await getObjectiveSource(versionId, objectiveId);
    if (request === requestRef.current) setRead(result);
  }, [versionId, objectiveId]);

  // A different goal (or version) is a different source: drop what was loaded.
  React.useEffect(() => {
    requestRef.current++;
    setOpen(false);
    setRead(null);
  }, [versionId, objectiveId]);

  if (anchor === undefined || !objectiveId) return null;
  if (anchor === null) {
    return <p className="mt-2 text-xs font-bold text-muted">{t("source.noAnchor")}</p>;
  }

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (read === null || (read !== "loading" && read.kind === "error"))) void load();
  };

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-bold text-muted-strong">
          {t.rich("source.anchor", {
            anchor: anchor.label,
            mono: (chunks) => <span className="font-mono">{chunks}</span>,
          })}
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
          className="rounded-md text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {open ? t("source.hide") : t("source.see")}
        </button>
      </div>
      {open && (
        <div id={panelId} className="mt-2 rounded-input border border-default bg-card px-3 py-2.5">
          {read === "loading" && (
            <div role="status" className="flex items-center gap-2 text-sm text-muted">
              <Spinner className="size-4 border-2" />
              {tc("states.loading")}
            </div>
          )}
          {read !== null && read !== "loading" && read.kind === "no_anchor" && (
            <p className="text-sm font-bold text-muted-strong">{t("source.noAnchor")}</p>
          )}
          {read !== null && read !== "loading" && read.kind === "text_unavailable" && (
            <p className="text-sm font-bold text-muted-strong">{t("source.textUnavailable")}</p>
          )}
          {read !== null && read !== "loading" && read.kind === "error" && (
            <div role="alert" className="flex flex-wrap items-center gap-2.5 text-sm text-muted-strong">
              <span>
                {t("source.unavailable")}
                {read.ref ? ` ${tc("states.errorRef", { ref: read.ref })}` : ""}
              </span>
              <Button variant="secondary" size="sm" shape="rounded" className="h-8 px-3 text-xs" onClick={() => void load()}>
                {tc("actions.tryAgain")}
              </Button>
            </div>
          )}
          {read !== null && read !== "loading" && read.kind === "found" && (
            <figure className="m-0">
              <figcaption className="text-xs font-extrabold text-muted-strong">
                {t.rich("source.anchor", {
                  anchor: read.value.anchor.label,
                  mono: (chunks) => <span className="font-mono">{chunks}</span>,
                })}
              </figcaption>
              {/* Inert: a plain text node. Never parsed, linked or executed. */}
              <blockquote
                data-source-excerpt
                className={cn(
                  "mt-1.5 whitespace-pre-wrap break-words border-l-[3px] border-primary/30 bg-surface px-3 py-2",
                  "rounded-md text-sm leading-relaxed text-ink",
                )}
              >
                {read.value.excerpt}
              </blockquote>
              <p className="mt-1.5 text-xs text-muted">{t("source.excerptNote")}</p>
              {read.value.source && (
                <div className="mt-2">
                  <ExtractionFacts extraction={read.value.source.extraction} compact />
                </div>
              )}
            </figure>
          )}
        </div>
      )}
    </div>
  );
}
