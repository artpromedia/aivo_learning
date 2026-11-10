import * as React from "react";
import { useTranslations } from "next-intl";
import type { SageState } from "./sage-types";

export function SageSceneView({ kind, state, largeText, mini = false }: { kind: string; state: SageState; largeText: boolean; reducedMotion?: boolean; mini?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.sage");
  if (state.board) {
    const board = state.board;
    return <figure className={`m-0 min-w-0 space-y-4 rounded-xl border-2 border-current p-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="sage-scene-view" data-kind={kind}>
      <figcaption className="break-words font-bold">{board.heading}</figcaption>
      <p className="break-words">{board.goal}</p>
      {board.strokes && <svg viewBox="0 0 60 60" className="h-36 w-36 max-w-full" role="img" aria-label={board.heading} data-testid="sage-letter-strokes">
        {board.strokes.map((stroke, i) => <g key={i} opacity={state.reveal || i === 0 ? 1 : 0.2}>
          <polyline points={stroke.points.map((point) => point.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx={stroke.start[0]} cy={stroke.start[1]} r="3" fill="currentColor" />
          <text x={stroke.start[0] + 4} y={stroke.start[1] + 3} fill="currentColor" fontSize="7">{i + 1}</text>
        </g>)}
      </svg>}
      <ol className="m-0 list-none space-y-2 p-0" data-testid="sage-writing-plan">{board.rows.map((row, i) => <li key={i} className="min-w-0 rounded-lg border border-current p-3"><strong>{row.label}</strong><p className="break-words">{row.text}</p></li>)}</ol>
      {board.source && <blockquote className="m-0 space-y-2 border-l-4 border-current pl-3" data-text-locked="true"><strong>{t("sourceLabel")}: {board.source.title}</strong><p>{board.source.quote}</p></blockquote>}
      {board.before && <p className="whitespace-pre-wrap break-words"><strong>{t("beforeLabel")}: </strong>{board.before}</p>}
      {state.reveal && board.after && <p className="whitespace-pre-wrap break-words" data-testid="sage-writing-result"><strong>{t("afterLabel")}: </strong>{board.after}</p>}
      {state.reveal && board.changes && <div className="space-y-2" data-testid="sage-revision-diff">{board.changes.map((change, i) => <p key={i} className="break-words"><del>{change.from}</del>{" "}<ins>{change.to}</ins></p>)}</div>}
    </figure>;
  }
  if (state.passages) return <figure className={`m-0 min-w-0 space-y-4 rounded-xl border-2 border-current p-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="sage-scene-view" data-kind={kind}>
    <figcaption className="text-sm font-bold">{t("englishStudy")}</figcaption>
    {state.passages.map((passage, p) => <section key={`${p}-${passage.title}`} className="min-w-0 space-y-2" data-testid={`sage-passage-${p}`}>
      <h3 className="break-words font-bold">{p + 1}. {passage.title}</h3>
      <ol className="m-0 list-none space-y-2 p-0">{passage.sentences.map((sentence, s) => {
        const span = state.highlights?.find((item) => item.passage === p && item.sentence === s);
        let wordIndex = -1;
        return <li key={s} className={`flex min-w-0 gap-2 rounded-lg border-l-4 p-2 ${span ? "border-current" : "border-transparent"}`} data-highlighted={Boolean(span)}>
          <span className="shrink-0 text-sm font-bold">{state.sentenceNumbers?.[s] ?? s + 1}.</span>
          <span className="min-w-0 break-words leading-relaxed">{sentence.split(/(\s+)/).map((part, index) => {
            if (!part.trim()) return part;
            wordIndex++;
            return span && (!span.words || span.words.includes(wordIndex)) ? <mark key={index} className="rounded bg-teaching-mark-bg text-ink">{part}</mark> : <React.Fragment key={index}>{part}</React.Fragment>;
          })}</span>
        </li>;
      })}</ol>
    </section>)}
    {kind === "phrase_reader" && state.reveal && state.mode !== "expression_dialogue" && <p className="break-words border-t-2 border-current pt-3 font-bold" data-testid="sage-phrase-groups">{state.units?.join(" | ")}</p>}
  </figure>;
  const concealed = !state.reveal && (state.oral || state.mode.startsWith("encode"));
  const units = concealed ? [] : (state.units ?? []).slice(0, state.visibleUnits);
  return <figure className={`m-0 min-w-0 space-y-3 rounded-xl border-2 border-current p-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="sage-scene-view" data-kind={kind}>
    <figcaption className="text-sm font-bold">{t("englishStudy")}</figcaption>
    {!state.oral && !state.mode.startsWith("encode") && <p className="break-words font-bold">{state.content}</p>}
    <ol aria-label={t("units")} className="flex list-none flex-wrap gap-2 p-0">
      {units.map((unit, index) => <li key={index} aria-current={index === state.focusIndex ? "step" : undefined} className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 px-3 py-2 font-bold ${index === state.focusIndex ? "border-current ring-2 ring-current ring-offset-2" : "border-current/30"}`}>{unit}</li>)}
    </ol>
    {state.reveal && !state.oral && state.sounds && !mini && <p className="break-words">{state.sounds.map((sound, index) => `/${sound}/ (${state.units?.[index]}: ${state.content})`).join(" • ")}</p>}
  </figure>;
}
