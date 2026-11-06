"use client";

/**
 * CoordinatePlane — the flagship `coordplot` band interface: three
 * rectangle corners are plotted; the learner taps grid intersections to
 * place the missing one, then answers the area. Wrong intersection →
 * soft treatment with the scene's oops copy; the placed work stays.
 *
 * A mis-tapped intersection is half an answer, so it runs the ladder's
 * `miss` (counts the attempt, auto-reveals the nudge) but never completes
 * the activity — completion only ever goes through the judged corner +
 * area submission, evaluated by the scene's `values` answer.
 */
import * as React from "react";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";

export interface CoordinatePlaneProps {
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

const SIZE = 8; // grid runs 0..8 both axes
const CELL = 44; // px per unit in the SVG viewBox

/** The rectangle corner missing from three given ones: the x and the y that each appear once. */
export function fourthCorner(given: ReadonlyArray<readonly [number, number]>): [number, number] {
  const once = (values: number[]) => values.find((v) => values.filter((w) => w === v).length === 1);
  const x = once(given.map(([gx]) => gx));
  const y = once(given.map(([, gy]) => gy));
  return [x ?? given[0]?.[0] ?? 0, y ?? given[0]?.[1] ?? 0];
}

export function CoordinatePlane({ scene, tutor, awaitingNext, sound, ladder }: CoordinatePlaneProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const activity = scene.bandActivity?.kind === "coordplot" ? scene.bandActivity : null;
  const given = React.useMemo<Array<[number, number]>>(() => activity?.given ?? [[2, 1], [6, 1], [6, 4]], [activity]);
  // The fourth corner follows from the three GIVEN ones (a rectangle shares
  // its x with one neighbour and its y with another): derived from the
  // stimulus for the corner-tap feedback, never read from a wire key —
  // the scene's `missing`/`expected` stay on the server, which grades
  // {x, y, area} when the learner submits.
  const missing = React.useMemo(() => fourthCorner(given), [given]);

  const [placed, setPlaced] = React.useState<[number, number] | null>(null);
  const [area, setArea] = React.useState("");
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

  const px = (x: number) => 30 + x * CELL;
  const py = (y: number) => 30 + (SIZE - y) * CELL;
  const width = 60 + SIZE * CELL;

  const tapPoint = (x: number, y: number) => {
    if (locked || placed) return;
    if (x === missing[0] && y === missing[1]) {
      sound.cue("snap");
      setPlaced([x, y]);
      setStatus(t("cornerPlaced"));
      return;
    }
    const wrongMessage = scene.oops ?? t("missCorner", { x, y });
    setStatus(wrongMessage);
    ladder.miss(wrongMessage);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!placed || area.trim() === "" || locked) return;
    const parsedArea = parseLocaleNumber(area);
    if (!parsedArea.ok) return;
    const response = { values: { x: placed[0], y: placed[1], area: parsedArea.value } };
    const before = status;
    setStatus(t("checking"));
    void ladder.landed(response, { wrongMessage: t("missArea") }).then((landing) => {
      if (landing === "dropped") {
        setStatus(before); // not sent (already pending): nothing was checked (fix 4)
        return;
      }
      setStatus(landing === "right" ? (ladder.serverFeedback() ?? scene.prompt) : landing === "unverified" ? ladder.unverifiedMessage : t("missArea"));
    });
  };

  const nudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  return (
    <div className="rounded-lg p-5" style={{ background: "linear-gradient(180deg,#0F172A,#1E293B)" }}>
      <p aria-live="polite" role="status" className="mb-3 text-sm font-bold text-white/90">
        {status}
      </p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${width}`} className="mx-auto block w-full max-w-[440px]" role="group" aria-label={t("a11yGrid")}>
          {Array.from({ length: SIZE + 1 }, (_, i) => (
            <React.Fragment key={i}>
              <line x1={px(0)} y1={py(i)} x2={px(SIZE)} y2={py(i)} stroke="rgba(255,255,255,.18)" strokeWidth={i === 0 ? 2 : 1} />
              <line x1={px(i)} y1={py(0)} x2={px(i)} y2={py(SIZE)} stroke="rgba(255,255,255,.18)" strokeWidth={i === 0 ? 2 : 1} />
              <text x={px(i)} y={py(0) + 20} textAnchor="middle" fontSize="12" fill="rgba(255,255,255,.6)">{i}</text>
              <text x={px(0) - 14} y={py(i) + 4} textAnchor="middle" fontSize="12" fill="rgba(255,255,255,.6)">{i}</text>
            </React.Fragment>
          ))}
          {given.map(([x, y], i) => (
            <g key={i}>
              <circle cx={px(x)} cy={py(y)} r={9} fill={tutor.color} stroke="#fff" strokeWidth={2} />
              <text x={px(x) + 12} y={py(y) - 10} fontSize="13" fontWeight="700" fill="rgba(255,255,255,.85)">({x}, {y})</text>
            </g>
          ))}
          {placed && <circle cx={px(placed[0])} cy={py(placed[1])} r={9} fill="#FDE68A" stroke="#fff" strokeWidth={2} className="motion-safe:animate-pop-in" />}
          {!placed &&
            Array.from({ length: (SIZE + 1) * (SIZE + 1) }, (_, i) => {
              const x = i % (SIZE + 1);
              const y = Math.floor(i / (SIZE + 1));
              if (given.some(([gx, gy]) => gx === x && gy === y)) return null;
              return (
                <circle
                  key={i}
                  cx={px(x)}
                  cy={py(y)}
                  r={16}
                  fill="transparent"
                  stroke="transparent"
                  role="button"
                  tabIndex={0}
                  aria-label={t("a11yGridPoint", { x, y })}
                  onClick={() => tapPoint(x, y)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      tapPoint(x, y);
                    }
                  }}
                  style={{ cursor: "pointer", outline: "none" }}
                />
              );
            })}
        </svg>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill bg-white/15 px-4 text-sm font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
        {placed && (
          <form onSubmit={submit} className="flex items-center gap-2 motion-safe:animate-pop-in">
            <label htmlFor="coord-area" className="text-sm font-extrabold text-white/85">
              {t("areaQuestion")}
            </label>
            <input
              id="coord-area"
              inputMode="numeric"
              value={area}
              onChange={(event) => setArea(event.target.value.replace(/[^\p{Nd}]/gu, "").slice(0, 3))}
              className={cn("h-12 w-20 rounded-lg border-2 border-white/30 bg-white/95 text-center font-heading text-xl font-bold text-slate-900", FOCUS_RING)}
              style={ringStyle(tutor.color)}
            />
            <button
              type="submit"
              disabled={locked || area.trim() === ""}
              className={cn("h-12 rounded-pill px-6 font-heading text-base font-semibold text-white disabled:opacity-60", FOCUS_RING)}
              style={{ background: tutor.color, ...ringStyle(tutor.color) }}
            >
              {t("check")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
