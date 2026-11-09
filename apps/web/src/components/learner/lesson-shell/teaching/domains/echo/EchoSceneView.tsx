"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { aacMessage, type AacState } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo-engine";
import { directionAction, directionMessage, directionResult, sentenceMessage, listeningEvidence, listeningMessage, type EchoLanguageState } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo-language-engine";
import { conversationTurn, conversationMessage, storyPlan, storyMessage } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo-discourse-engine";
import { ECHO_REVIEWED_WORDS, soundPositions, soundDifference, soundMessage, contourPlan, contourGroups, contourMessage, composerPreview, composerMissing, composerPrivate } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo-awareness-engine";

export function EchoSceneView({ state, onPick }: { state: AacState | EchoLanguageState; onPick?: (id: string) => void }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  if (!("cells" in state)) return <LanguageScene state={state} />;
  return <section aria-label={t("board")} className="min-w-0 space-y-3 rounded-xl border p-3" data-testid="echo-scene">
    <p>{state.situation}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {state.cells.map(cell => onPick ? <button type="button" className="min-h-12 break-words rounded-lg border p-2 text-left focus-visible:ring-2" key={cell.id} onClick={() => onPick(cell.id)}>{cell.word}</button> : <span className="break-words rounded-lg border p-2" key={cell.id}>{cell.word}</span>)}
    </div>
    <p className="min-h-8 break-words" aria-live="polite"><strong>{t("message")}: </strong>{aacMessage(state) || t("empty")}</p>
  </section>;
}

function LanguageScene({ state }: { state: EchoLanguageState }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  const title = "wordIds" in state ? "sound" : "phraseWords" in state ? "contour" : "requiredSlots" in state ? "composer" : "instructions" in state ? "directions" : "features" in state ? "semantic" : "units" in state ? "sentence" : "turns" in state ? "conversation" : "events" in state ? "story" : "listening";
  const frame = (content: React.ReactNode) => <section aria-label={t(title)} data-testid="echo-scene" className="min-w-0 space-y-3 break-words rounded-xl border p-3"><h4>{t(title)}</h4><p>{state.situation}</p>{content}</section>;
  if ("wordIds" in state) return frame(<>
    <p>{t("visualOnly")}</p><p>{t("sounds")}: /{state.targetSound}/ — {t(state.position)}</p>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{state.wordIds.map(id=>{const w=ECHO_REVIEWED_WORDS[id]!;return <article className="rounded border p-3" key={id}><h5>{w.word}</h5><p>{t("sounds")}: /{w.segments.join(" / ")}/</p><p>{t("syllables")}: {w.syllables.join(" · ")} ({w.syllables.length}) <span aria-hidden="true">{"● ".repeat(w.syllables.length)}</span></p><p>{t("mouth")}: {w.mouth}</p><p>{t("positions")}: {soundPositions(id,state.targetSound).map(i=>i+1).join(", ")||t("none")}</p></article>;})}</div>
    <p>{t("differences")}: {soundDifference(state.wordIds[0]!,state.wordIds[1]!).map(i=>i+1).join(", ")||t("none")}</p>
    <p aria-live="polite">{t("response")}: {soundMessage(state)||t("empty")}</p>
  </>);
  if ("phraseWords" in state) {const plan=contourPlan(state);return frame(<>
    <p>{t("optionalVoice")}</p><p>{state.phraseWords.map((word,i)=><React.Fragment key={i}>{i>0&&" "}{plan?.stressIndex===i?<strong>{word}</strong>:word}</React.Fragment>)}</p>
    {state.meanings.map(m=><p key={m.stressIndex}>{t("stress")}: {state.phraseWords[m.stressIndex]} — {m.text}</p>)}
    {plan&&<><p>{t("pauses")}: {contourGroups(state).join(" / ")}</p><p>{t(plan.ending)}</p></>}
    <p aria-live="polite">{t("response")}: {contourMessage(state)||t("empty")}</p>
  </>);}
  if ("requiredSlots" in state) return frame(<>
    <p>{t("previewOnly")}</p><p>{t("privacyOnly")}</p><p>{t("recipient")}: {state.recipient}</p><p>{t("purpose")}: {state.purpose}</p>
    <ul>{state.parts.map(part=><li key={part.id}>{part.text}{part.private&&` — ${t("privateFlags")}`}</li>)}</ul>
    <p aria-live="polite">{t("message")}: {composerPreview(state)}</p><p>{t("missing")}: {composerMissing(state).join(", ")||t("none")}</p><p>{t("privateFlags")}: {composerPrivate(state).length}</p>
  </>);
  if ("instructions" in state) return frame(<>
    <p>{t(state.connector === "first-then" ? "firstThen" : state.connector)}{state.connector === "if" && `: ${t(state.condition ? "conditionMet" : "conditionNotMet")}`}</p>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{directionResult(state).map(o => <div className="rounded border p-2" key={o.id}>{o.name}: {o.color}, {t(o.size)}, {o.position}</div>)}</div>
    <ol className="list-inside list-decimal">{state.instructions.map((_, i) => <li key={i}>{directionAction(state, i)}</li>)}</ol>
    <p aria-live="polite">{t("response")}: {state.question || state.selectedOrder.length ? directionMessage(state) : t("empty")}</p>
  </>);
  if ("features" in state) return frame(<>
    <p>{state.targetWord} — {t(state.relation === "category" ? "features" : state.relation)}</p>
    <dl>{state.focus.map(key => <div key={key}><dt className="font-semibold">{t(key)}</dt><dd>{state.features[key]}</dd></div>)}</dl>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{state.candidates.map(candidate => <div className="rounded border p-2" key={candidate.word}><h5>{candidate.word}</h5>{state.focus.map(key => <p key={key}>{t(key)}: {candidate.features[key]}</p>)}</div>)}</div>
    <p aria-live="polite">{t("response")}: {state.selectedWord ?? t("empty")}</p>
  </>);
  if ("units" in state) return frame(<>
    <p>{t(state.time)} · {t(state.number)}{state.connectorMeaning && ` · ${t(state.connectorMeaning)}`}</p>
    <div className="flex flex-wrap gap-2">{state.units.map(unit => <span className="rounded border p-2" key={unit.id}>{unit.text}</span>)}</div>
    <p className="rounded border p-3" aria-live="polite">{t("response")}: {sentenceMessage(state) || t("empty")}</p>
  </>);
  if ("turns" in state) {
    const turn = conversationTurn(state);
    return frame(<>
      <p>{t("autonomy")}</p><p>{t("goal")}: {t(state.goal.function)}</p>
      <ol className="space-y-2">{state.turns.map(turn => <li className="rounded border p-2" key={turn.id}><strong>{t(turn.speaker)}</strong>: {turn.text}</li>)}</ol>
      <dl>{state.sharedFacts.map(fact => <div key={fact.id}><dt>{t(fact.knownBy === "both" ? "shared" : fact.knownBy)}</dt><dd>{fact.text}</dd></div>)}</dl>
      <p aria-live="polite">{t("response")}: {conversationMessage(state) || t("empty")}</p>
      {turn && <aside className="rounded border p-3"><strong>{t("partner")}</strong>: {turn.partnerReply}</aside>}
    </>);
  }
  if ("events" in state) {
    const plan = storyPlan(state);
    return frame(<>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">{state.events.map(event => <li className="rounded border p-3" key={event.id}><strong>{event.text}</strong><p>{event.detail}</p></li>)}</ol>
      <p>{t("audience")}: {state.goal.audience}</p>
      <p aria-live="polite">{t("response")}: {storyMessage(state) || t("empty")}</p>
      {plan && <><p>{t("claim")}: {state.claims.find(claim => claim.id === plan.organizer.claim)!.text}</p><p>{t("evidence")}: {plan.organizer.evidence.map(id => state.events.find(e => e.id === id)!.text).join(", ")}</p><ol>{plan.links.map((link, i) => <li key={i}>{state.events.find(e => e.id === link.from)!.text} {t(link.type)} {state.events.find(e => e.id === link.to)!.text}</li>)}</ol></>}
    </>);
  }
  const evidence = state.selectedMeaning ? listeningEvidence(state, state.selectedMeaning) : [];
  return frame(<>
    <ol className="space-y-3">{state.segments.map((segment, i) => <li className="rounded border p-3" key={segment.id}><h5>{i + 1}. {segment.speaker}</h5><p>{segment.text}</p><p>{t(segment.checked ? "checked" : "unchecked")}</p></li>)}</ol>
    <p aria-live="polite">{t("response")}: {listeningMessage(state) || t("empty")}</p>
    {state.selectedMeaning && <p>{t("evidence")}: {evidence.length ? evidence.map(id => state.segments.find(s => s.id === id)!.speaker).join(", ") : t("empty")}</p>}
  </>);
}
