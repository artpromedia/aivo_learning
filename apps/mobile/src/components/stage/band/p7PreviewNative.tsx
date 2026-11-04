import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { Button, Label, type P7NativeProps } from "./p7NativeUi";
export function PreviewNative({
  p,
  frames,
}: {
  p: P7NativeProps;
  frames: React.ReactNode[];
}) {
  const t = useTranslations("learner.lesson.stage.band.p7"),
    kit = useTranslations("learner.lesson.stage.kit");
  const [step, setStep] = React.useState(0),
    [playing, setPlaying] = React.useState(false),
    [osReduced, setReduced] = React.useState(true);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (mounted) setReduced(v);
    });
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  const stepOnly = p.prefersReducedMotion || p.lowStim || osReduced;
  React.useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t("frame", { value: step }));
  }, [step, t]);
  React.useEffect(() => {
    if (stepOnly || !playing) return;
    let frame = 0,
      last = 0;
    const tick = (time: number) => {
      if (time - last >= 900) {
        last = time;
        setStep((v) => {
          if (v >= frames.length - 1) {
            setPlaying(false);
            return v;
          }
          return v + 1;
        });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, stepOnly, frames.length]);
  return (
    <>
      <Label>{t("previewOnly")}</Label>
      <Button
        p={p}
        label={kit("play")}
        disabled={Boolean(stepOnly) || !frames.length}
        onPress={() => setPlaying(true)}
      />
      <Button p={p} label={kit("pause")} onPress={() => setPlaying(false)} />
      <Button
        p={p}
        label={kit("step")}
        disabled={!frames.length}
        onPress={() => {
          setPlaying(false);
          setStep((v) => Math.min(frames.length - 1, v + 1));
        }}
      />
      <Button
        p={p}
        label={kit("reset")}
        onPress={() => {
          setPlaying(false);
          setStep(0);
        }}
      />
      <Label>{t("frame", { value: step })}</Label>
      {frames[step] ?? <Label>{t("empty")}</Label>}
    </>
  );
}
