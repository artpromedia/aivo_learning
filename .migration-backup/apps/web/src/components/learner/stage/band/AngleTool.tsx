"use client";

/**
 * AngleTool — the flagship "angle" band interface from the Learner Stage
 * Curriculum design (`design_handoff_learner_stage/designs/
 * AivoStageCurriculum.dc.html`, SC() key `angle`): two rays share a vertex,
 * the flat ray stays fixed and the gold ray rotates via large ± buttons
 * (ArrowUp/ArrowDown too), over a faint protractor arc with 15° ticks.
 * A live degree readout narrates every turn; "Check" submits
 * `{ sceneResponse: { value: degrees } }` through the shared support
 * ladder, which judges it with the scene's deterministic `range` answer
 * (target ± tolerance) — engine code decides correctness, never this
 * component (GROUNDRULES).
 *
 * Wrong = soft: brief dim + gentle motion-safe wiggle, the scene's `oops`
 * copy in the coach line, the ray stays where the learner left it, retry
 * open. Miss #1 auto-reveals the nudge, miss #2 opens solve-together — on
 * the host's support rail. No red, no timers, no buzzers. 9–12 renders
 * studio-quiet: no idle bob, subdued copy sizes.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { REGISTER_PROFILES, registerFallbackForContentBand, type AgeBand } from "@aivo/learner-ui/presentation";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";

export interface AngleToolProps {
  scene: ClientSceneSpec;
  register?: AgeBand;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  ladder: SupportLadder;
}

/** Design-space geometry (1280×800 stage; SVG placed at 460,180). */
const VX = 320; // vertex x (svg-local)
const VY = 320; // vertex y (svg-local)
const RAY = 240; // ray length
const ARC = 70; // gold angle-arc radius

const clampDeg = (value: number) => Math.min(180, Math.max(0, Math.round(value)));

export function AngleTool({ scene, register, tutor, awaitingNext, sound, ladder }: AngleToolProps) {
  const t = useTranslations("learner.lesson.stage.band");

  // Deterministic config: start angle from the band payload, success rule
  // from the scene answer. Never heuristic.
  const activity = scene.bandActivity;
  const startDeg = clampDeg(activity?.kind === "angle" && activity.start != null ? activity.start : 30);
  // The target is the visible teaching target ("make a 90° angle"). How
  // close counts (the tolerance) is the SERVER's rule and never on the
  // wire: the "on the dot" beat below is exact-match presentation only.
  const target = scene.answer.kind === "range" ? scene.answer.target : 90;
  const quiet = REGISTER_PROFILES[register ?? registerFallbackForContentBand(scene.band)].quietMotion;

  const [degrees, setDegrees] = React.useState(startDeg);
  const [coach, setCoach] = React.useState(scene.greet ?? scene.prompt);
  // D01 §1: a verdict the HOST landed for the response this interface sent
  // and never saw verified (the reconnect resend of the same attempt key)
  // is shown here exactly as this interface's own landing would show it.
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  React.useEffect(() => {
    if (ladder.hostLanding) setCoach(ladder.hostLanding.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostLandingSeq]);
  const [soft, setSoft] = React.useState(false);
  const [wiggling, setWiggling] = React.useState(false);
  const [scale, setScale] = React.useState(0.5);

  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const wasOnTargetRef = React.useRef(startDeg === target);
  const softTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const wiggleTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const onTarget = degrees === target;
  const solved = ladder.resolved;
  const locked = solved || awaitingNext || ladder.pending;

  // fitStage: uniform scale of the 1280×800 design space to the host width.
  React.useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // Scale floor (ADR-002): below it the stage pans horizontally instead
    // of shrinking touch targets under ~44px effective.
    const update = () => setScale(Math.max(0.58, host.clientWidth / 1280));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  React.useEffect(
    () => () => {
      if (softTimerRef.current) clearTimeout(softTimerRef.current);
      if (wiggleTimerRef.current) clearTimeout(wiggleTimerRef.current);
    },
    [],
  );

  const step = (delta: number) => {
    if (locked) return;
    const next = clampDeg(degrees + delta);
    if (next === degrees) return;
    sound.cue("tick");
    setDegrees(next);
    // "90 on the dot. Lock it in!" beat from the design — UI copy, i18n'd.
    const nowOn = next === target;
    if (nowOn && !wasOnTargetRef.current) setCoach(t("onTarget", { degrees: next }));
    wasOnTargetRef.current = nowOn;
  };

  // Keyboard: ArrowUp/ArrowDown turn the gold ray (Shift = 5° steps).
  // Effect re-subscribes each render so the closure stays fresh (house
  // pattern — see StageScene's digit listener).
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (locked) return;
      const el = event.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (event.key === "ArrowUp") {
        event.preventDefault();
        step(event.shiftKey ? 5 : 1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        step(event.shiftKey ? -5 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const runCheck = () => {
    if (locked) return;
    const wrongMessage = scene.oops ?? t("missAngle", { degrees, target });
    const before = coach;
    setCoach(t("checking"));
    void ladder.landed({ value: degrees }, { wrongMessage }).then((landing) => {
      if (landing === "dropped") {
        setCoach(before); // not sent (already pending): nothing was checked (fix 4)
        return;
      }
      if (landing === "right") {
        const win = ladder.serverFeedback();
        if (win) setCoach(win);
        return;
      }
      if (landing === "unverified") {
        setCoach(ladder.unverifiedMessage);
        return;
      }
      missTreatment(wrongMessage);
    });
  };

  const missTreatment = (wrongMessage: string) => {
    // Soft treatment: oops copy, brief dim, gentle wiggle. Work stays put.
    setCoach(wrongMessage);
    setSoft(true);
    if (softTimerRef.current) clearTimeout(softTimerRef.current);
    softTimerRef.current = setTimeout(() => setSoft(false), 1600);
    setWiggling(true);
    if (wiggleTimerRef.current) clearTimeout(wiggleTimerRef.current);
    wiggleTimerRef.current = setTimeout(() => setWiggling(false), 500);
  };

  const giveNudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  // Ray geometry — matches the design math (angleX2/angleY2, arcPath, ticks).
  const rad = (degrees * Math.PI) / 180;
  const rayX2 = (VX + RAY * Math.cos(rad)).toFixed(1);
  const rayY2 = (VY - RAY * Math.sin(rad)).toFixed(1);
  const arcPath = `M ${VX + ARC} ${VY} A ${ARC} ${ARC} 0 0 0 ${(VX + ARC * Math.cos(rad)).toFixed(1)} ${(VY - ARC * Math.sin(rad)).toFixed(1)}`;
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const a = (i * 15 * Math.PI) / 180;
    return {
      x1: (VX + 228 * Math.cos(a)).toFixed(1),
      y1: (VY - 228 * Math.sin(a)).toFixed(1),
      x2: (VX + RAY * Math.cos(a)).toFixed(1),
      y2: (VY - RAY * Math.sin(a)).toFixed(1),
    };
  });
  const rayColor = onTarget ? "#34D399" : "#FDE68A";

  const stepButtons: Array<{ delta: number; label: string }> = [
    { delta: -5, label: "−5°" },
    { delta: -1, label: "−1°" },
    { delta: 1, label: "+1°" },
    { delta: 5, label: "+5°" },
  ];

  return (
    <div ref={hostRef} className="w-full overflow-x-auto">
      <div className="relative mx-auto overflow-hidden rounded-lg" style={{ width: 1280 * scale, height: 800 * scale, background: "#0B1026" }}>
        <div
          className="absolute left-0 top-0 select-none"
          style={{ width: 1280, height: 800, transform: `scale(${scale})`, transformOrigin: "top left" }}
        >
          {/* world backdrop — the design's angle-scene sky */}
          <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg,#1E1B4B 0%,#3730A3 55%,#4338CA 100%)" }} />

          {/* protractor + rays (decorative — the readout and controls carry the semantics) */}
          <svg width={640} height={360} viewBox="0 0 640 360" aria-hidden className="absolute z-[1]" style={{ left: 460, top: 180, overflow: "visible" }}>
            <path d={`M 560 ${VY} A ${RAY} ${RAY} 0 0 0 80 ${VY}`} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={2} />
            {ticks.map((tick, i) => (
              <line key={i} x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} stroke="rgba(255,255,255,.3)" strokeWidth={2} />
            ))}
            <path d={arcPath} fill="none" stroke="#FDE68A" strokeWidth={4} strokeLinecap="round" />
            <line x1={VX} y1={VY} x2={560} y2={VY} stroke="#fff" strokeWidth={6} strokeLinecap="round" />
            <line x1={VX} y1={VY} x2={rayX2} y2={rayY2} stroke={rayColor} strokeWidth={6} strokeLinecap="round" />
            <circle cx={VX} cy={VY} r={9} fill="#fff" />
          </svg>

          {/* soft (incorrect) dim — brief, auto-releases; work stays on the board */}
          <div aria-hidden className="pointer-events-none absolute inset-0 z-[10]" style={{ background: "rgba(15,23,42,.34)", opacity: soft ? 1 : 0, transition: "opacity 300ms ease" }} />

          {/* prompt card — scene copy verbatim (design-approved data) */}
          <div className="absolute z-20 flex flex-col gap-1.5 rounded-lg p-4 pr-5" style={{ left: 16, top: 16, maxWidth: 430, background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)" }}>
            <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: tutor.color }}>
              {scene.skill}
            </div>
            <p className={cn("font-bold leading-relaxed text-slate-900", quiet ? "text-base" : "text-lg")}>{scene.prompt}</p>
          </div>

          {/* live degree readout */}
          <div className="absolute z-20" style={{ left: 780, top: quiet ? 278 : 264, transform: "translateX(-50%)" }}>
            <div className={cn("flex flex-col items-center gap-1.5", wiggling && "motion-safe:animate-[angleWig_.45s_ease]")}>
              <div role="status" className="font-heading font-bold text-white" style={{ fontSize: quiet ? 32 : 44, textShadow: "0 4px 16px rgba(2,6,23,.5)" }}>
                <span aria-hidden>{degrees}°</span>
                <span className="sr-only">{t("a11yDegrees", { degrees })}</span>
              </div>
              {onTarget && (
                <span
                  className="rounded-pill px-3 py-1 text-sm font-extrabold motion-safe:animate-pop-in"
                  style={{ background: "rgba(52,211,153,.18)", border: "1.5px solid rgba(52,211,153,.55)", color: "#A7F3D0" }}
                >
                  ✓ {t("onTargetBadge")}
                </span>
              )}
            </div>
          </div>
          <style>{`@keyframes angleWig{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}55%{transform:translateX(5px)}80%{transform:translateX(-3px)}}`}</style>

          {/* turn controls + check */}
          <div role="group" aria-label={t("a11yAngleControls")} className="absolute z-20 flex items-center gap-3" style={{ left: 780, top: 556, transform: "translateX(-50%)" }}>
            <span className="sr-only">{t("a11yKeyboardHint")}</span>
            {stepButtons.map(({ delta, label }) => (
              <button
                key={label}
                type="button"
                disabled={locked}
                aria-label={delta < 0 ? t("turnSmaller", { degrees: -delta }) : t("turnBigger", { degrees: delta })}
                onClick={() => step(delta)}
                className={cn("h-16 w-16 rounded-lg font-heading text-xl font-bold text-slate-900 shadow-md active:scale-95", FOCUS_RING)}
                style={{ ...ringStyle(tutor.color), background: "rgba(255,255,255,.95)", opacity: locked ? 0.55 : 1 }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              disabled={locked}
              onClick={runCheck}
              className={cn("h-16 rounded-pill px-7 font-heading text-lg font-semibold text-white", FOCUS_RING)}
              style={{ ...ringStyle(tutor.color), background: "linear-gradient(135deg,var(--brand-600),#9333EA)", opacity: locked ? 0.7 : 1 }}
            >
              {t("check")}
            </button>
          </div>

          {/* coach — the one polite live region for scene copy */}
          <div className="absolute bottom-4 left-4 z-20 flex items-end gap-3">
            <div className="flex flex-col items-center gap-1">
              <span
                aria-hidden
                className={cn("grid place-items-center rounded-full", !quiet && "motion-safe:animate-floaty")}
                style={{
                  width: quiet ? 48 : 64,
                  height: quiet ? 48 : 64,
                  background: tutor.tint,
                  border: `2px solid ${tutor.border}`,
                  boxShadow: "0 8px 16px rgba(2,6,23,.32)",
                }}
              >
                <TutorAvatar slug={tutor.slug} size={quiet ? 44 : 60} />
              </span>
              <span className="font-heading text-sm font-semibold" style={{ color: "rgba(255,255,255,.85)" }}>
                {tutor.name}
              </span>
            </div>
            <div className="mb-2.5 flex flex-col items-start gap-2">
              <div
                aria-live="polite"
                className={cn("max-w-[320px] rounded-[18px_18px_18px_4px] px-3.5 py-2.5 font-bold leading-relaxed text-slate-800", quiet ? "text-sm" : "text-base")}
                style={{ background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)" }}
              >
                {coach}
              </div>
              {!solved && (
                <button
                  type="button"
                  disabled={awaitingNext}
                  onClick={giveNudge}
                  className={cn("h-11 rounded-pill px-4 text-sm font-extrabold", FOCUS_RING)}
                  style={{ ...ringStyle(tutor.color), background: "#fff", color: "var(--brand-800)" }}
                >
                  {t("nudge")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
