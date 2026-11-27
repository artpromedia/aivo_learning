"use client";
import { useTranslations } from "next-intl";
import { studioCommunicationSymbols } from "@aivo/aac-bridge/studio-symbols";
import { StudioCommunicationContext } from "@aivo/studio-slices/web/access";
import * as React from "react";
import { usePracticeCoach, type PracticeCoachProps } from "@aivo/studio-slices/core";

export function PracticeCoach({ attempt, feedback, hint, onRevise, canRevise = true }: PracticeCoachProps) {
  const t = useTranslations("practiceCoach");
  const board = React.useContext(StudioCommunicationContext);
  const cue = usePracticeCoach(attempt);
  const [mode, setMode] = React.useState<"write" | "voice" | "aac">();
  const [draft, setDraft] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const action = (key: string, act: () => void) => (<button key={key} type="button" className="min-h-11 rounded-lg border border-default px-3" onClick={act}>{t(key)}</button>);
  if (!attempt) return null;
  return <section aria-label={t("feedback")} className="space-y-2 rounded-lg border border-default p-3">
    {cue && <p role="status" className="font-semibold">{t(cue)}</p>}
    {feedback && <p>{feedback}</p>}
    {hint && <p>{t("hint", { hint })}</p>}
    {attempt.outcome === "revise" && onRevise && canRevise && action("revise", onRevise)}
    <p>{t("optional")}</p>
    {(["write", "voice", "aac"] as const).map(key => action(key, () => { setMode(key); setSaved(false); }))}
    {mode && !saved && <>
      {mode === "voice" && <p>{t("dictate")}</p>}
      {mode === "aac" && studioCommunicationSymbols(board.saved, ["noticed", "changed", "compared", "checked"].map(id => ({ id, label: t(id) })), board.locale).map(symbol => {
          return <button type="button" key={symbol.id} aria-label={symbol.label} className="min-h-11 rounded-lg border border-default px-3"
            onClick={() => setDraft(current => (current + " " + symbol.label).trim().slice(0, 500))}>{symbol.glyph} {symbol.label}</button>;
        })}
      <textarea aria-label={t("reflection")} className="block w-full rounded border border-default p-2" maxLength={500}
          key={mode} autoFocus={mode === "voice"} value={draft} onChange={event => setDraft(event.target.value)} />
      {draft.trim() ? action("keep", () => setSaved(true)) : null}
    </>}
    {saved && <p>{t("myNote", { note: draft })}</p>}
  </section>;
}
