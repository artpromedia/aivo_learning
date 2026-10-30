"use client";

/**
 * D02/D03 domain surfaces (§15/§17): the registry keyed by
 * `step.domainTask.schema`. A step with no domainTask renders nothing here;
 * a schema the registry doesn't know renders the honest "general practice"
 * note (domain.genericFallback) — never labelled evaluated-limited.
 *
 * The submitted response travels as `answer.domainResponse {schema, value}`;
 * scoring is the server's job (scorer pending → verdict unscored, never
 * marked wrong client-side).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientStep } from "@aivo/lesson-shell";
import type { TaskBinding, TaskSupportResumeState } from "@aivo/lesson-shell";
import { TS_SCHEMAS } from "@/lib/comprehension-language/contract";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import { SentenceBuilderSurface, TenseTimeSurface, WordProblemSurface } from "./comprehension";
import { DomainCapabilityNote, DomainEvidenceLine, useDomainSubmit } from "./honesty";
import { useSurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";
import { domainResponseArtifact, scoringTarget, type SurfaceScope } from "@/lib/tutor-stage/surfaceScoring";
import { SurfaceReceiptReview } from "../../SurfaceReceiptReview";

/** task-support@v1 wiring from the session (absent → supports/drafts not offered, answers unbound). */
export interface TaskSupportCtx {
  planVersion: number | null;
  resume: TaskSupportResumeState | null;
  requestSupport: LessonSessionActions["requestTaskSupport"];
  saveDraft: LessonSessionActions["saveTaskDraft"];
}

export interface DomainTaskCtx {
  step: ClientStep;
  surfaceScope?: SurfaceScope;
  /** Send {schema, value} back — travels as answer.domainResponse. Resolves
   *  with the shared hook's outcome (verdict · null offline · not-sent) for
   *  surfaces that render the server receipt. */
  onRespond: (value: unknown, opts?: { taskBinding?: TaskBinding }) => void | Promise<unknown>;
  /** Access support: speak text with the lesson's TTS (never lowers independence). */
  readAloud?: (text: string, opts?: { lang?: string }) => void;
  task?: TaskSupportCtx;
  /** Reduced-motion rendering (switch/keyboard always work). */
  reducedMotion?: boolean;
}

export function LanguagePairChips({
  instruction,
  target,
}: {
  instruction: string;
  target: string | null;
}) {
  const t = useTranslations("lingua");
  return (
    <div data-testid="lingua-pair-chips" className="flex flex-wrap gap-2" role="note" aria-label={t("pairAria")}>
      <span className="rounded-full bg-sky-50 px-3 py-1 text-[12px] font-extrabold text-sky-800">
        {t("instructionsIn", { lang: instruction })}
      </span>
      {target ? (
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-extrabold text-emerald-800">
          {t("practisingIn", { lang: target })}
        </span>
      ) : null}
    </div>
  );
}

/** Four-track progress: listen / read / speak / write stay SEPARATE — never
 *  one blended score (§16 D02). */
export function FourTrackProgress({
  tracks,
}: {
  tracks: { listen: number | null; read: number | null; speak: number | null; write: number | null };
}) {
  const t = useTranslations("lingua");
  const keys = ["listen", "read", "speak", "write"] as const;
  return (
    <ul data-testid="lingua-four-track" className="flex flex-col gap-1" aria-label={t("tracksAria")}>
      {keys.map((k) => (
        <li key={k} className="flex items-center justify-between text-[13px] font-bold text-slate-700" data-track={k}>
          <span>{t(`track.${k}`)}</span>
          <span>{tracks[k] == null ? t("trackNone") : `${tracks[k]}%`}</span>
        </li>
      ))}
    </ul>
  );
}

/** Construct swap: typing on a speak task practises writing — say so. */
export function ConstructSwapBanner({ from, to }: { from: string; to: string }) {
  const t = useTranslations("lingua");
  return (
    <p role="status" data-testid="lingua-construct-swap" className="rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-bold text-amber-800">
      {t("constructSwap", { from, to })}
    </p>
  );
}

/** Honest fallback: this tutor's own activity isn't built — general practice. */
export function GenericDomainTask({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  return (
    <div data-testid="domain-generic" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="text-[13px] font-bold text-slate-600">{t("genericFallback")}</p>
      <button
        type="button"
        onClick={() => onRespond({ acknowledged: true })}
        className="mt-2 rounded-full bg-slate-700 px-4 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
      >
        {t("continue")}
      </button>
    </div>
  );
}

/* ---- Schema-keyed surfaces (the first drawn set; more land as Claude
   Code's scorers do — an unregistered schema falls back honestly). ---- */

function LinguaSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("lingua");
  const dt = step.domainTask!;
  const p = dt.payload as { prompt?: string; targetUtterance?: string; rubricNote?: string };
  const track =
    dt.schema === "LING-L@v1" ? "listen" : dt.schema === "LING-R@v1" ? "read"
    : dt.schema === "LING-S@v1" ? "speak" : "write";
  const [text, setText] = React.useState("");
  return (
    <div data-testid="lingua-surface" data-track={track} className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
      <p className="text-[14px] font-extrabold text-slate-800">{p.prompt ?? t(`prompt.${track}`)}</p>
      {track === "read" ? (
        // §17: the read variant never offers read-aloud.
        <p className="mt-1 text-[12px] font-bold text-slate-500">{t("readNoAloud")}</p>
      ) : null}
      {track === "speak" ? (
        <p className="mt-1 text-[12px] font-bold text-slate-500">{p.rubricNote ?? t("speakRubric")}</p>
      ) : null}
      <label className="mt-2 block">
        <span className="sr-only">{t(`answerAria.${track}`)}</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          data-testid="lingua-answer"
          className="w-full rounded-lg border border-emerald-300 px-3 py-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
      </label>
      <button
        type="button"
        onClick={() => onRespond({ text })}
        disabled={!text.trim()}
        className="mt-2 rounded-full bg-emerald-600 px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {t("check")}
      </button>
    </div>
  );
}

function RatioTableSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const p = step.domainTask!.payload as { rows: { cells: (string | number | null)[] }[]; prompt?: string };
  const [cells, setCells] = React.useState<Record<string, string>>({});
  return (
    <div data-testid="nova-ratio" className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-3">
      {p.prompt ? <p className="mb-2 text-[13px] font-bold text-slate-700">{p.prompt}</p> : null}
      <table className="w-full border-collapse">
        <tbody>
          {p.rows.map((row, ri) => (
            <tr key={ri}>
              {row.cells.map((c, ci) => (
                <td key={ci} className="border border-indigo-200 px-2 py-1 text-center text-[13px] font-bold">
                  {c == null ? (
                    <input
                      aria-label={t("cellAria", { row: ri + 1, col: ci + 1 })}
                      value={cells[`${ri}:${ci}`] ?? ""}
                      onChange={(e) => setCells((s) => ({ ...s, [`${ri}:${ci}`]: e.target.value }))}
                      className="w-14 rounded border border-indigo-300 px-1 py-0.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    />
                  ) : (
                    c
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={() => onRespond({ cells })}
        className="mt-2 rounded-full bg-indigo-600 px-4 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        {t("check")}
      </button>
    </div>
  );
}

import {
  SageSurface, EchoCommSurface, PixelCodeSurface, MuseProcessSurface,
  SparkPoeSurface, ChronoSequenceSurface, ChronoSourceSurface, AtlasMapSurface,
  CadenceBeatSurface, CadenceNoteSurface, VigorHealthSurface, ForgeSurface,
  CompassSeqSurface, HarmonyFeelingsSurface,
} from "./surfaces";

export const DOMAIN_SURFACE_REGISTRY: Partial<Record<string, React.ComponentType<DomainTaskCtx>>> = {
  "LING-L@v1": LinguaSurface,
  "LING-R@v1": LinguaSurface,
  "LING-S@v1": LinguaSurface,
  "LING-W@v1": LinguaSurface,
  "NOVA-RATIO@v1": RatioTableSurface,
  "SAGE-DEC@v1": SageSurface,
  "SAGE-FLU@v1": SageSurface,
  "SAGE-COMP@v1": SageSurface,
  "SAGE-WRI@v1": SageSurface,
  "ECHO-COMM@v1": EchoCommSurface,
  "PIXEL-CODE@v1": PixelCodeSurface,
  "MUSE-PROC@v1": MuseProcessSurface,
  "SPARK-POE@v1": SparkPoeSurface,
  "CHR-SEQ@v1": ChronoSequenceSurface,
  "CHR-SRC@v1": ChronoSourceSurface,
  "ATL-MAP@v1": AtlasMapSurface,
  "CAD-BEAT@v1": CadenceBeatSurface,
  "CAD-NOTE@v1": CadenceNoteSurface,
  "VIG-HLTH@v1": VigorHealthSurface,
  "FRG-OUT@v1": ForgeSurface,
  "FRG-PROC@v1": ForgeSurface,
  "COMP-SEQ@v1": CompassSeqSurface,
  "HAR-ID@v1": HarmonyFeelingsSurface,
  [TS_SCHEMAS.wordProblem]: WordProblemSurface,
  [TS_SCHEMAS.sentence]: SentenceBuilderSurface,
  [TS_SCHEMAS.tense]: TenseTimeSurface,
};

export function DomainTaskPanel(props: DomainTaskCtx) {
  if (!props.step.domainTask) return null;
  const Surface = DOMAIN_SURFACE_REGISTRY[props.step.domainTask.schema];
  const Renderer = Surface ?? GenericDomainTask;
  if (props.step.servedSurfaceId) return <ServedDomainTask key={JSON.stringify([props.surfaceScope, props.step.servedSurfaceId])} {...props} Renderer={Renderer} />;
  const taskIdentity = JSON.stringify([
    props.step.id,
    props.step.domainTask.schema,
    props.step.domainTask.itemRef ?? null,
    props.task?.planVersion ?? null,
  ]);
  if (
    props.step.domainTask.schema === TS_SCHEMAS.wordProblem ||
    props.step.domainTask.schema === TS_SCHEMAS.sentence ||
    props.step.domainTask.schema === TS_SCHEMAS.tense
  ) {
    return <Renderer {...props} />;
  }
  return <DomainSubmitPanel key={taskIdentity} {...props} Renderer={Renderer} />;
}

function ServedDomainTask({ Renderer, ...props }: DomainTaskCtx & { Renderer: React.ComponentType<DomainTaskCtx> }) {
  const review = useSurfaceSubmission(scoringTarget(props.step.servedSurfaceId, props.step.surfaceId), props.surfaceScope);
  return <>
    <Renderer {...props} onRespond={async (value) => { await review.submit(domainResponseArtifact(value)); return null; }} />
    <SurfaceReceiptReview review={review} lessonApplyUnavailable />
  </>;
}

function DomainSubmitPanel({
  Renderer,
  ...props
}: DomainTaskCtx & { Renderer: React.ComponentType<DomainTaskCtx> }) {
  const t = useTranslations("redteamD02");
  const identity = JSON.stringify([
    props.step.id,
    props.step.domainTask!.schema,
    props.step.domainTask!.itemRef ?? null,
    props.task?.planVersion ?? null,
  ]);
  const submission = useDomainSubmit(props.onRespond, identity);
  const schema = props.step.domainTask!.schema;
  return (
    <div data-testid="domain-submit-surface">
      <fieldset disabled={submission.pending} className="m-0 min-w-0 border-0 p-0">
        <Renderer {...props} onRespond={submission.submit} />
      </fieldset>
      <DomainCapabilityNote schema={schema} />
      {submission.pending ? (
        <p role="status" aria-live="polite" data-testid="d02-submit-pending" className="mt-2 text-[13px] font-bold text-slate-600">
          {t("sending")}
        </p>
      ) : null}
      {submission.unconfirmed ? (
        <p role="status" data-testid="d02-submit-unconfirmed" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">
          {t("unconfirmed")}
        </p>
      ) : null}
      <DomainEvidenceLine response={submission.response} />
    </div>
  );
}
