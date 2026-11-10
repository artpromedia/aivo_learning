"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function SpeechPanel({ speech }: { speech: NonNullable<LinguaState["display"]["speech"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const [expanded, setExpanded] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [acknowledgement, setAcknowledgement] = React.useState<{ kind: "participation"; observedSpeech: false } | null>(null);
  return <div className="min-w-0 space-y-3 break-words" data-testid="lingua-speech">
    <h4>{t("writtenMessage")}</h4><p lang="es">{speech.message}</p>
    <p>{t("purpose")}: {speech.purpose}</p><p>{t("audience")}: {speech.audience}</p>
    <p>{t("practiceOptions")}</p><p>{t("accentNote")}</p>
    <p data-testid="lingua-stress">{speech.focus}</p><p>{speech.contrast}</p>
    <button type="button" className="min-h-12 rounded border p-3" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("syllables")}</button>
    {expanded && <ul data-testid="lingua-syllables">{speech.words.map((pattern, i) => <li key={i}>{pattern}</li>)}</ul>}
    <h5>{t("pauseGroups")}</h5><ol>{speech.pauses.map((part, i) => <li key={i}><span lang="es">{part.text}</span> — {part.annotation}</li>)}</ol>
    <h5>{t("selfRepair")}</h5><p lang="es">{speech.repair.original} → {speech.repair.repaired}</p><p>{speech.repair.reason}</p>
    <h5>{t("alternativeExpression")}</h5><p lang="es">{speech.alternative}</p>
    <label className="block">{t("typedEquivalent")}<textarea className="min-h-24 w-full min-w-0 rounded border p-3" aria-label={t("typedEquivalent")} lang="es" value={typed} onChange={event => setTyped(event.target.value)} /></label>
    <button type="button" className="min-h-12 rounded border p-3" disabled={!!acknowledgement} onClick={() => setAcknowledgement({ kind: "participation", observedSpeech: false })}>{t("practised")}</button>
    {acknowledgement?.kind === "participation" && <p role="status" data-testid="lingua-participation">{t("participationNote")}</p>}
  </div>;
}
