"use client";

/**
 * Teacher workbench panels (WS13 Slice 2): source evidence + pacing
 * preview, rendered from SERVER receipts only.
 *
 * SourceEvidencePanel shows the sanitized delimited excerpt (the ONLY
 * form source text ever takes toward a model) with the pipeline state and
 * an explicit injection notice when signals were detected — the text
 * stays visible as data either way.
 *
 * PacingPreviewPanel renders the latest succeeded
 * `simulate_curriculum_pacing` tool receipt: per-unit simulated date
 * ranges (locked units marked) and the deterministic conflicts. The
 * client recomputes nothing.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  getTeacherAssistantSourceEvidence,
  type AssistantSourceEvidence,
} from "@/lib/api/planning-assistant";
import { AssistantSourceBadge } from "./authority";

const PIPELINE_STEPS = ["malwareScanStatus", "extractionStatus", "parseStatus"] as const;

export function SourceEvidencePanel({ sessionId }: { sessionId: string }) {
  const t = useTranslations("teacher.assistant.workbench.source");
  const [evidence, setEvidence] = React.useState<AssistantSourceEvidence | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    (async () => {
      const r = await getTeacherAssistantSourceEvidence(sessionId);
      if (!alive) return;
      if (r.status === "success" && r.data) setEvidence(r.data);
      else setFailed(true);
    })();
    return () => {
      alive = false;
    };
  }, [sessionId]);

  if (failed) {
    return (
      <p className="text-sm text-slate-500" role="status">
        {t("unavailable")}
      </p>
    );
  }
  if (!evidence) {
    return (
      <p className="text-sm text-slate-500" role="status">
        {t("loading")}
      </p>
    );
  }
  if (!evidence.document) {
    return <p className="text-sm text-slate-500">{t("noSource")}</p>;
  }
  return (
    <section data-testid="source-evidence-panel" className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-slate-800">
          {evidence.document.fileName}
        </span>
        <AssistantSourceBadge authority="verified" />
      </header>
      <ul className="flex flex-wrap gap-1.5 text-[11px]">
        {PIPELINE_STEPS.map((step) => (
          <li
            key={step}
            className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600"
          >
            {t(`steps.${step}`)}: <span className="font-semibold">{evidence.document![step]}</span>
          </li>
        ))}
      </ul>
      {evidence.injectionSignalsDetected > 0 ? (
        <p
          role="note"
          data-testid="injection-notice"
          className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
        >
          {t("injectionNotice", { count: evidence.injectionSignalsDetected })}
        </p>
      ) : null}
      {evidence.sourceExcerpt ? (
        <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] leading-relaxed text-slate-700">
          {evidence.sourceExcerpt}
        </pre>
      ) : (
        <p className="text-sm text-slate-500">{t("noText")}</p>
      )}
      {evidence.truncated ? <p className="text-[11px] text-slate-400">{t("truncated")}</p> : null}
    </section>
  );
}

export interface PacingSimulation {
  simulated: Array<{ title: string; simulatedStart: string; simulatedEnd: string; locked: boolean }>;
  conflicts: string[];
}

export function PacingPreviewPanel({ simulation }: { simulation: PacingSimulation }) {
  const t = useTranslations("teacher.assistant.workbench.pacing");
  return (
    <section data-testid="pacing-preview-panel" className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">{t("title")}</h3>
        <AssistantSourceBadge authority="verified" />
      </header>
      <ol className="flex flex-col gap-1">
        {simulation.simulated.map((unit) => (
          <li
            key={unit.title}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-2.5 py-1.5 text-sm"
          >
            <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
              {unit.locked ? <span aria-label={t("locked")}>🔒 </span> : null}
              {unit.title}
            </span>
            <span className="shrink-0 text-xs text-slate-500">
              {unit.simulatedStart} → {unit.simulatedEnd}
            </span>
          </li>
        ))}
      </ol>
      {simulation.conflicts.length > 0 ? (
        <ul data-testid="pacing-conflicts" className="flex flex-col gap-1">
          {simulation.conflicts.map((conflict) => (
            <li
              key={conflict}
              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
            >
              ▲ {conflict}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-emerald-700">{t("noConflicts")}</p>
      )}
    </section>
  );
}
