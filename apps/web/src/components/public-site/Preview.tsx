"use client";

import { useEffect, useRef, useState } from "react";
import type { AbstractIntlMessages } from "next-intl";
import { IntlClientProvider } from "@/i18n/IntlClientProvider";
import { ArrowRight, ChevronDown, CirclePause, Lightbulb, RotateCcw, UserRound, Volume2 } from "lucide-react";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { ChoiceGrid } from "@/components/learner/lesson-shell/ChoiceGrid";
import { CloudCoachStrip } from "@/components/primitives/CloudCoachStrip";
import { track } from "@/lib/marketing/analytics";
import type { Locale } from "@/i18n/config";
import type messages from "./Preview.messages.json";
import styles from "./Preview.module.css";

type Copy = typeof messages.en;
type Dialog = "review" | "pause" | "adult";

export function Preview({ locale, copy, gridMessages }: {
  locale: Locale;
  copy: Copy;
  gridMessages: AbstractIntlMessages;
}) {
  const [selection, select] = useState<number | null>(null);
  const [message, setMessage] = useState(copy.explore);
  const [modal, setModal] = useState<Dialog | null>(null);
  const line = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track({ name: "product_tour_opened" });
  }, []);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const chosen = copy.chosen.replace("{point}", selection === null ? "" : copy.points[selection]);

  // No session, reveal, scoring or lesson API. A pick changes this draft only.
  const step: ClientStep = {
    id: "preview-fractions", stage: "practice", kind: "mcq", prompt: copy.question,
    choices: copy.points.map(t => ({ t })),
  };
  const tutor: TutorShellIdentity = {
    slug: "nova", name: copy.coach, subject: copy.label, emoji: "",
    color: "var(--access-focus)", tint: "var(--access-soft)", border: "var(--access-line)",
    promise: copy.explore, shell: copy.path,
  };

  function stopReading() {
    if (!speech.current) return;
    speech.current.onerror = speech.current.onend = null;
    speech.current = null;
    window.speechSynthesis?.cancel();
  }
  useEffect(() => stopReading, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);

  function read() {
    stopReading();
    const unavailable = () => setMessage(`${copy.offline} ${copy.question}`);
    try {
      const synth = window.speechSynthesis;
      const voice = synth?.getVoices().find(v => v.localService && v.lang.split(/[-_]/)[0].toLowerCase() === locale);
      if (!voice || !window.SpeechSynthesisUtterance) return unavailable();
      const utterance = new SpeechSynthesisUtterance(copy.question);
      utterance.lang = voice.lang;
      utterance.voice = voice;
      utterance.onend = () => { speech.current = null; };
      utterance.onerror = () => { speech.current = null; unavailable(); };
      speech.current = utterance;
      setMessage(copy.question);
      synth.speak(utterance);
    } catch {
      speech.current = null;
      unavailable();
    }
  }

  function show(next: string) {
    stopReading();
    setMessage(next);
  }

  function open(next: Dialog) {
    stopReading();
    if (next === "review" && selection === null) {
      setMessage(copy.choose);
      line.current?.querySelector("button")?.focus();
      return;
    }
    setModal(next);
  }

  return (
    <>
      <div className={styles.label}><strong>{copy.label}</strong><span>{copy.note}</span></div>
      <details className={styles.path}>
        <summary>{copy.path}<ChevronDown aria-hidden /></summary>
        <ol>{copy.stages.map((name, i) => <li key={name} aria-current={i === 3 ? "step" : undefined}>{name}</li>)}</ol>
      </details>
      <div className={styles.lesson} id="lesson">
        <section id="compare-fractions" className={styles.practice}>
          <h1>{step.prompt}</h1>
          <p>{copy.instructions}</p>
          <div className={styles.line} dir="ltr" ref={line}>
            <IntlClientProvider locale={locale} messages={gridMessages} timeZone="UTC">
              <ChoiceGrid
                step={step} tutor={tutor} phase="idle" awaitingNext={false}
                largeText reducedOn={false} unscored initialPicked={selection}
                onPick={i => { select(i); show(copy.chosen.replace("{point}", copy.points[i])); }}
              />
            </IntlClientProvider>
          </div>
          <button type="button" className={styles.primary} onClick={() => open("review")}>{copy.review}<ArrowRight aria-hidden /></button>
        </section>
        <CloudCoachStrip
          subject={copy.coach} message={message} pose="pointing" size={82}
          help={{ label: copy.coach, controls: <>
            <button type="button" onClick={read}><Volume2 aria-hidden />{copy.read}</button>
            <button type="button" onClick={() => show(copy.example)}><RotateCcw aria-hidden />{copy.again}</button>
            <button type="button" onClick={() => show(copy.clue)}><Lightbulb aria-hidden />{copy.hint}</button>
            <button type="button" onClick={() => open("pause")}><CirclePause aria-hidden />{copy.pause}</button>
            <button type="button" onClick={() => open("adult")}><UserRound aria-hidden />{copy.adult}</button>
          </> }}
        />
      </div>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby="preview-title" aria-describedby="preview-detail" onClose={() => setModal(null)}>
        {modal && <>
          <h2 id="preview-title">{modal === "review" ? copy.confirm : modal === "pause" ? copy.breakTitle : copy.adultTitle}</h2>
          <p id="preview-detail">{modal === "review" ? chosen : modal === "pause" ? copy.breakDetail : copy.adultDetail}</p>
          <div className={styles.actions}>
            <button type="button" onClick={() => dialog.current?.close()}>{copy.back}</button>
            {modal === "review" && <button type="button" className={styles.primary} onClick={() => {
              dialog.current?.close();
              setMessage(copy.kept);
            }}>{copy.keep}</button>}
          </div>
        </>}
      </dialog>
    </>
  );
}
