"use client";
import * as React from "react";
import { CommunicationBoard, StudioCommunicationContext } from "@aivo/studio-slices/web/access";
import { Keyboard, Mic, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { SPEECH_ALTERNATIVE_MAX_LENGTH, SPEECH_SAID_ALOUD } from "@aivo/stage-runtime/learner";
import type { StageIdentity, WorkspaceDraft } from "@aivo/tutor-surface-protocol";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { StageAction } from "./StageAction";
import styles from "./StageAudioControls.module.css";

/**
 * Policy-governed alternatives on a speech surface: typed text, talk-to-type dictation (text only) and the
 * self-attested "I said it out loud". The server records each as `typed_fallback`: none is acoustic evidence.
 * Dictation uses the existing speech-capture policy and is requested only from its own button.
 */
export function StageSpeechAlternatives({ stage, surfaceId, locale, draft, consented, disabled, minimumTarget, onDraft, dictatedRef, aacRef }: {
  stage: StageIdentity; surfaceId: string; locale: string; draft: WorkspaceDraft | null; consented: boolean; disabled?: boolean; minimumTarget?: number;
  onDraft(draft: WorkspaceDraft): void; dictatedRef: React.MutableRefObject<string | null>; aacRef?: React.MutableRefObject<string | null>;
}) {
  const t = useTranslations("stageAudio");
  const id = React.useId();
  const { aac } = React.useContext(StudioCommunicationContext);
  const [symbols, setSymbols] = React.useState<{ id: string; label: string }[]>([]);
  const text = draft?.kind === "text" && draft.surfaceId === surfaceId ? draft.value : "";
  const attested = draft?.kind === "selection" && draft.surfaceId === surfaceId && draft.ids[0] === SPEECH_SAID_ALOUD;
  const latest = React.useRef(onDraft); latest.current = onDraft;
  const dictation = useSpeechRecognition((heard) => {
    const value = heard.trim().slice(0, SPEECH_ALTERNATIVE_MAX_LENGTH);
    if (!value) return;
    if (aacRef) aacRef.current = null;
    setSymbols([]);
    dictatedRef.current = value;
    latest.current({ kind: "text", surfaceId, value });
  }, { captureEnabled: consented, captureContext: { kind: "lesson", sessionId: stage.sessionId, turnId: stage.problemId }, locale });
  const canDictate = consented && dictation.supported && dictation.eligible && !dictation.permissionDenied;
  const dictationStatus = dictation.listening ? t("dictating") : dictation.permissionDenied ? t("dictationDenied") : !canDictate ? t("dictationUnavailable") : dictatedRef.current && dictatedRef.current === text ? t("dictationNote") : "";
  React.useEffect(() => () => dictation.cancel(), [dictation.cancel, stage.sessionId, stage.problemId, stage.revision]);
  return <fieldset className={styles.capture} data-testid="stage-speech-alternatives" disabled={disabled}>
    <legend className={styles.status}>{t("alternatives")}</legend>
    <label htmlFor={id} className={styles.status}><Keyboard aria-hidden className="mr-2 inline size-5" />{t("typeLabel")}</label>
    <textarea id={id} data-testid="stage-speech-typed" rows={2} maxLength={SPEECH_ALTERNATIVE_MAX_LENGTH} value={text} lang={locale}
      className={styles.typed}
      onChange={(event) => { if (dictatedRef.current !== event.target.value) dictatedRef.current = null; if (aacRef) aacRef.current = null; setSymbols([]); onDraft({ kind: "text", surfaceId, value: event.target.value }); }} />
    {aac && <CommunicationBoard fringe={[]} sequence={symbols} onChange={next => {
      const previous = symbols.map(item => item.label).join(" ");
      const prefix = previous && text.endsWith(previous) ? text.slice(0, -previous.length).trimEnd() : text;
      const value = [prefix, ...next.map(item => item.label)].filter(Boolean).join(" ");
      if (value.length > SPEECH_ALTERNATIVE_MAX_LENGTH) return;
      setSymbols(next);
      dictatedRef.current = null;
      if (aacRef) aacRef.current = value;
      onDraft({ kind: "text", surfaceId, value });
    }} />}
    <div className={styles.captureRow}>
      {canDictate && !dictation.listening && <StageAction actionId="stage-dictate" label={t("dictate")} minimumTarget={minimumTarget} disabled={disabled} onPress={() => { dictation.start(); }}><Mic aria-hidden className="size-5" /> {t("dictate")}</StageAction>}
      {dictation.listening && <StageAction actionId="stage-dictate-stop" label={t("dictateStop")} minimumTarget={minimumTarget} onPress={() => { dictation.stop(); }}><Square aria-hidden className="size-5" /> {t("dictateStop")}</StageAction>}
      <StageAction actionId="stage-said-aloud" label={t("saidAloud")} selected={attested} minimumTarget={minimumTarget} disabled={disabled} onPress={() => { dictatedRef.current = null; if (aacRef) aacRef.current = null; setSymbols([]); onDraft({ kind: "selection", surfaceId, ids: [SPEECH_SAID_ALOUD] }); }}>{t("saidAloud")}</StageAction>
    </div>
    <p className={styles.status} role="status" aria-live="polite">{attested ? t("saidAloudChosen") : dictationStatus}</p>
  </fieldset>;
}
