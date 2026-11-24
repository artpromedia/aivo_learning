"use client";
import * as React from "react";
import { AivoLogo } from "@/components/brand/AivoLogo";
import styles from "./Discovery.module.css";

export function Frame({
  id,
  title,
  label,
  children,
  large,
  quiet,
}: {
  id: string;
  title: string;
  label?: string;
  children: React.ReactNode;
  large?: boolean;
  quiet?: boolean;
}) {
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [id, title]);
  return (
    <section
      data-screen={id}
      data-large={large || undefined}
      data-quiet={quiet || undefined}
      className={styles.frame}
    >
      <header className={styles.brand}>
        <AivoLogo />
        <span>Discovery</span>
      </header>
      <div className={styles.workspace}>
        <div className={styles.card}>
          {label && <p className={styles.label}>{label}</p>}
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
        </div>
      </div>
    </section>
  );
}

/** Use only local installed voices. Keep alternative reading support available if the browser has none. */
export function ReadAloud({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = React.useState("");
  React.useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
    },
    [text],
  );
  function speak() {
    const synth = window.speechSynthesis;
    const voice = synth
      ?.getVoices()
      .find(
        (v) =>
          v.localService &&
          v.lang.split("-")[0] ===
            (document.documentElement.lang || "en").split("-")[0],
      );
    if (!voice) {
      setMessage(
        "This device has no local voice available. Use your screen reader or ask someone to read the directions.",
      );
      return;
    }
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.onerror = () =>
      setMessage(
        "Reading stopped. You can try again or use your screen reader.",
      );
    synth.cancel();
    synth.speak(speech);
    setMessage("");
  }
  return (
    <span>
      <button type="button" onClick={speak}>
        {label}
      </button>
      {message && <span role="status">{message}</span>}
    </span>
  );
}
