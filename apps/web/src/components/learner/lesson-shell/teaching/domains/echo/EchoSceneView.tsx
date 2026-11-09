"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { aacMessage, type AacState } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo-engine";

export function EchoSceneView({ state, onPick }: { state: AacState; onPick?: (id: string) => void }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  return <section aria-label={t("board")} className="min-w-0 space-y-3 rounded-xl border p-3" data-testid="echo-scene">
    <p>{state.situation}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {state.cells.map(cell => onPick ? <button type="button" className="min-h-12 break-words rounded-lg border p-2 text-left focus-visible:ring-2" key={cell.id} onClick={() => onPick(cell.id)}>{cell.word}</button> : <span className="break-words rounded-lg border p-2" key={cell.id}>{cell.word}</span>)}
    </div>
    <p className="min-h-8 break-words" aria-live="polite"><strong>{t("message")}: </strong>{aacMessage(state) || t("empty")}</p>
  </section>;
}
