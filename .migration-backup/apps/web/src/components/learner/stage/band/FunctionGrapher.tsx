"use client";

/**
 * FunctionGrapher — the flagship `funcgraph` band interface (9–12 studio
 * register: quiet, no bob, subdued). Two starred points; slope/intercept
 * steppers redraw y = mx + b live; "Check" submits {m, b} through the
 * shared support ladder, judged deterministically against the scene
 * `values` answer. Miss #1 auto-reveals the nudge, miss #2 opens
 * solve-together on the host's support rail.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";
import { MathBandActivity } from "./MathBandActivity";

export interface FunctionGrapherProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  ladder: SupportLadder;
}

const RANGE = 6; // axes run -6..6
const CELL = 30;

export function FunctionGrapher(props: FunctionGrapherProps) {
  const activity = props.scene.bandActivity;
  if (activity?.kind === "funcgraph" && activity.family === "quadratic") {
    return <MathBandActivity {...props} register="g912" scene={{...props.scene,bandActivity:{kind:"mathlab",model:{mode:"function",family:"quadratic",points:activity.points},calculator:"not-allowed",precision:3}}}
      ladder={{...props.ladder,landed:(response,options)=>{
        const {a=1,b=1,h=0,k=0}=response.values??{};
        return props.ladder.landed({values:{a:a*b*b,b:-2*a*b*b*h,c:a*b*b*h*h+k}},options);
      }}} />;
  }
  return <LinearFunctionGrapher {...props} />;
}

function LinearFunctionGrapher({ scene, tutor, awaitingNext, sound, ladder }: FunctionGrapherProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const activity = scene.bandActivity?.kind === "funcgraph" ? scene.bandActivity : null;
  const points = activity?.points ?? [[1, 1], [3, 5]];

  const [m, setM] = React.useState(1);
  const [b, setB] = React.useState(0);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  // D01 §1: a verdict the HOST landed for the response this interface sent
  // and never saw verified (the reconnect resend of the same attempt key)
  // is shown here exactly as this interface's own landing would show it.
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  React.useEffect(() => {
    if (ladder.hostLanding) setStatus(ladder.hostLanding.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostLandingSeq]);
  const locked = ladder.resolved || awaitingNext || ladder.pending;

  const px = (x: number) => (x + RANGE) * CELL + 20;
  const py = (y: number) => (RANGE - y) * CELL + 20;
  const width = RANGE * 2 * CELL + 40;

  const step = (setter: React.Dispatch<React.SetStateAction<number>>, delta: number) => {
    if (locked) return;
    sound.cue("tap");
    setter((v) => Math.max(-9, Math.min(9, v + delta)));
  };

  const check = () => {
    if (locked) return;
    const wrongMessage = scene.oops ?? t("missLine");
    const before = status;
    setStatus(t("checking"));
    void ladder.landed({ values: { m, b } }, { wrongMessage }).then((landing) => {
      if (landing === "dropped") {
        setStatus(before); // not sent (already pending): nothing was checked (fix 4)
        return;
      }
      setStatus(landing === "right" ? (ladder.serverFeedback() ?? scene.prompt) : landing === "unverified" ? ladder.unverifiedMessage : wrongMessage);
    });
  };

  const nudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  const equation = `y = ${m}x ${b < 0 ? "−" : "+"} ${Math.abs(b)}`;
  const stepper = (label: string, value: number, onDelta: (d: number) => void, downLabel: string, upLabel: string) => (
    <div className="flex items-center gap-2">
      <span className="font-heading text-base font-semibold text-white/80">{label}</span>
      <button type="button" aria-label={downLabel} onClick={() => onDelta(-1)} className={cn("size-11 rounded-lg bg-white/95 text-xl font-extrabold text-slate-900 active:scale-95", FOCUS_RING)} style={ringStyle(tutor.color)}>
        −
      </button>
      <span className="min-w-[40px] text-center font-heading text-xl font-bold text-white" role="status">
        {value}
      </span>
      <button type="button" aria-label={upLabel} onClick={() => onDelta(1)} className={cn("size-11 rounded-lg bg-white/95 text-xl font-extrabold text-slate-900 active:scale-95", FOCUS_RING)} style={ringStyle(tutor.color)}>
        +
      </button>
    </div>
  );

  return (
    <div className="rounded-lg p-5" style={{ background: "linear-gradient(180deg,#020617,#0F172A)" }}>
      <p aria-live="polite" role="status" className="mb-3 text-sm font-bold text-white/85">
        {status}
      </p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${width}`} className="mx-auto block w-full max-w-[400px]" role="img" aria-label={equation}>
          {Array.from({ length: RANGE * 2 + 1 }, (_, i) => {
            const v = i - RANGE;
            return (
              <React.Fragment key={i}>
                <line x1={px(-RANGE)} y1={py(v)} x2={px(RANGE)} y2={py(v)} stroke={v === 0 ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.12)"} strokeWidth={v === 0 ? 1.5 : 1} />
                <line x1={px(v)} y1={py(-RANGE)} x2={px(v)} y2={py(RANGE)} stroke={v === 0 ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.12)"} strokeWidth={v === 0 ? 1.5 : 1} />
              </React.Fragment>
            );
          })}
          <line x1={px(-RANGE)} y1={py(m * -RANGE + b)} x2={px(RANGE)} y2={py(m * RANGE + b)} stroke="#FDE68A" strokeWidth={3} strokeLinecap="round" />
          {points.map(([x, y], i) => (
            <text key={i} x={px(x)} y={py(y) + 6} textAnchor="middle" fontSize="18" aria-label={`(${x}, ${y})`}>
              ⭐
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-5">
        {stepper(t("slopeLabel"), m, (d) => step(setM, d), t("a11ySlopeDown"), t("a11ySlopeUp"))}
        {stepper(t("interceptLabel"), b, (d) => step(setB, d), t("a11yInterceptDown"), t("a11yInterceptUp"))}
        <span className="font-heading text-lg font-semibold" style={{ color: "#FDE68A" }}>
          {equation}
        </span>
      </div>
      <div className="mt-4 flex justify-center gap-2.5">
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill bg-white/15 px-4 text-sm font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
        <button
          type="button"
          disabled={locked}
          onClick={check}
          className={cn("h-12 rounded-pill px-6 font-heading text-base font-semibold text-white", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("check")}
        </button>
      </div>
    </div>
  );
}
