"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { SimControls } from "../kit";

export function Preview({ register, reducedMotion, frames }: { register: AgeBand; reducedMotion?: boolean; frames: React.ReactNode[] }) {
  const t = useTranslations("learner.lesson.stage.band.p7");
  const [step, setStep] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [calm, setCalm] = React.useState(true);
  const [mediaReduced, setMediaReduced] = React.useState(true);
  React.useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => { setCalm(document.documentElement.dataset.sensory !== "standard"); setMediaReduced(media?.matches ?? false); };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sensory"] });
    media?.addEventListener("change", update);
    return () => { observer.disconnect(); media?.removeEventListener("change", update); };
  }, []);
  const stepOnly = reducedMotion || calm || mediaReduced;
  React.useEffect(() => {
    if (!playing || stepOnly) return;
    let frame: number;
    let last = 0;
    const animate = (time: number) => { if (time - last >= 700) { last = time; setStep(current => Math.min(frames.length - 1, current + 1)); } frame = requestAnimationFrame(animate); };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [playing, stepOnly, frames.length]);
  return <section aria-label={t("preview")}><p>{t("previewOnly")}</p><SimControls register={register} currentStep={step} totalSteps={frames.length} reducedMotion={Boolean(stepOnly)} onStep={() => { setPlaying(false); setStep(s => Math.min(frames.length - 1, s + 1)); }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onReset={() => { setPlaying(false); setStep(0); }} /><div role="status" aria-live="polite">{frames[Math.max(0, step)] ?? t("empty")}</div></section>;
}
