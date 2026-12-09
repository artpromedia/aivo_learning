"use client";

import * as React from "react";
import { Check, CircleHelp, Hand, Leaf, MessageCircle, MousePointerClick, Pause, X } from "lucide-react";
import { useTranslations } from "next-intl";

/** Anonymous communication choices deliberately contain no personal board data. */
export function LearnerEntrySupports({ children, enabled = true }: { children: React.ReactNode; enabled?: boolean }) {
  const t = useTranslations("auth.access");
  const [board, setBoard] = React.useState(false);
  const [calm, setCalm] = React.useState(false);
  const [scan, setScan] = React.useState(false);
  const [phrase, setPhrase] = React.useState("");
  const down = React.useRef<number | null>(null);
  const root = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!enabled) return;
    try {
      setCalm(sessionStorage.getItem("aivo.entry.calm") === "on");
      setScan(sessionStorage.getItem("aivo.entry.scan") === "on");
    } catch { /* These settings still work in memory. */ }
    return () => window.speechSynthesis?.cancel();
  }, [enabled]);

  function toggle(key: "calm" | "scan", value: boolean) {
    if (key === "calm") {
      setCalm(value);
      if (value) window.speechSynthesis?.cancel();
    } else setScan(value);
    try { sessionStorage.setItem("aivo.entry." + key, value ? "on" : "off"); } catch { /* Session storage unavailable. */ }
  }

  function say(message: string) {
    setPhrase(message);
    const synth = window.speechSynthesis;
    const lang = document.documentElement.lang;
    const voice = synth?.getVoices().find((v) => v.localService && v.lang.split("-")[0].toLowerCase() === lang.split("-")[0].toLowerCase());
    if (!voice) return;
    const speech = new SpeechSynthesisUtterance(message);
    speech.voice = voice;
    speech.lang = lang;
    synth.cancel();
    synth.speak(speech);
  }

  // Manual scanning stays within this task. Never intercept typing, modified
  // shortcuts, IME composition or a key that began outside the task.
  function onSpace(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!scan || e.code !== "Space" || e.altKey || e.metaKey || e.ctrlKey ||
        e.nativeEvent.isComposing || (e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true]")) return;
    e.preventDefault();
    if (e.type === "keydown") {
      if (!e.repeat) down.current = performance.now();
      return;
    }
    const start = down.current;
    down.current = null;
    if (start === null || !root.current) return;
    const items = Array.from(root.current.querySelectorAll<HTMLElement>("button:enabled,a[href]"))
      .filter((node) => !node.closest("[hidden],[inert]") && node.getClientRects().length);
    const current = items.findIndex((item) => item === document.activeElement);
    if (performance.now() - start >= 550 && current >= 0) items[current].click();
    else items[(current + 1) % items.length]?.focus();
  }

  if (!enabled) return <>{children}</>;
  const item = "inline-flex min-h-16 min-w-16 items-center justify-center gap-2 rounded-input border border-default bg-card px-3 font-bold text-primary aria-pressed:bg-primary/10";
  return (
    <div ref={root} className="aivo-access-learner" data-calm={calm ? "true" : undefined}
      onKeyDownCapture={onSpace} onKeyUpCapture={onSpace} onBlur={() => { down.current = null; }}>
      {children}
      <div className="mx-auto mt-5 flex max-w-lg flex-wrap justify-center gap-2">
        <button type="button" className={item} aria-expanded={board} onClick={() => { setBoard(!board); setPhrase(""); }}>
          <MessageCircle aria-hidden />{t("pinBoard")}
        </button>
        <button type="button" className={item} aria-pressed={calm} onClick={() => toggle("calm", !calm)}>
          <Leaf aria-hidden />{t("pinCalm")}{calm && <Check aria-hidden />}
        </button>
        <button type="button" className={item} aria-pressed={scan} onClick={() => toggle("scan", !scan)}>
          <MousePointerClick aria-hidden />{t("pinScan")}{scan && <Check aria-hidden />}
        </button>
      </div>
      {scan && <p className="mt-2 text-center text-sm font-bold" role="status">{t("pinScanHow")}</p>}
      {board && (
        <div className="mx-auto mt-3 grid max-w-md grid-cols-2 gap-2 rounded-panel bg-surface p-3">
          {([["pinNeed", CircleHelp], ["pinBreak", Pause], ["pinYes", Check], ["pinNo", X], ["pinGive", Hand]] as const).map(([key, Icon]) => (
            <button key={key} type="button" className={item} onClick={() => say(t(key))}><Icon aria-hidden />{t(key)}</button>
          ))}
          <p className="col-span-2 text-center text-xl font-bold" role="status">{phrase}</p>
        </div>
      )}
    </div>
  );
}
