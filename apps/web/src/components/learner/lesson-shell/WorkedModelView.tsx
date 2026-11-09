"use client";

import * as React from "react";
import { Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TutorShellIdentity, WireModelState, WorkedModel } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

/**
 * worked-model/v1 renderer (teaching-program/v1).
 *
 * Demonstration mode steps through the model's ordered reasoning beats —
 * one whole → equal parts → one part highlighted → its name — with the beat's
 * caption, reasoning ("why") and narration in sync, Back / Next / Replay and
 * a "Hear this step" control. Stimulus mode draws an item's unlabeled
 * pictures (A/B) and nothing else.
 *
 * The drawing is generated from the SEMANTIC state, never a bitmap: part
 * sizes, highlight and the fraction label come from the server's checked
 * state, so a themed skin (a freight car's cargo panel, an orange, an apple
 * tart) can never draw unequal "fourths" or print a wrong label. Highlighted
 * parts carry a hatch as well as color (meaning is never color-only); every
 * picture has its text equivalent as the accessible name; nothing animates
 * (reduced-motion safe by construction).
 */
export interface WorkedModelViewProps {
  model: WorkedModel;
  tutor: TutorShellIdentity;
  largeText: boolean;
  /** Speaks a beat's narration. Omitted → no speech affordance. */
  onSpeak?: (text: string) => void;
  /** Called when the learner reaches the final beat (demonstration only). */
  onReachedEnd?: () => void;
}

const SKIN = {
  plain: { fill: "var(--model-skin-plain-fill)", stroke: "var(--model-skin-plain-stroke)" },
  cargo_panel: { fill: "var(--model-skin-cargo-fill)", stroke: "var(--model-skin-cargo-stroke)" },
  orange: { fill: "var(--model-skin-orange-fill)", stroke: "var(--model-skin-orange-stroke)" },
  apple: { fill: "var(--model-skin-apple-fill)", stroke: "var(--model-skin-apple-stroke)" },
} as const;

function sectorPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const a0 = (from - 0.25) * 2 * Math.PI;
  const a1 = (to - 0.25) * 2 * Math.PI;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

/** One semantic state drawn in a skin. Exported for tests. */
export function ModelPicture({
  state,
  art,
  highlight,
  patternId,
  size = 1,
}: {
  state: WireModelState;
  art: WorkedModel["skin"]["art"];
  highlight: string;
  patternId: string;
  size?: number;
}) {
  const skin = SKIN[art] ?? SKIN.plain;
  const parts = state.parts ?? [1];
  const shaded = new Set(state.shaded);
  const width = 300 * size;
  const labelY = state.shape === "bar" ? 112 : 196;
  const viewH = state.label ? labelY + 22 : labelY - 14;
  let acc = 0;

  return (
    <svg viewBox={`0 0 320 ${viewH}`} width={width} className="h-auto max-w-full" aria-hidden focusable="false">
      <defs>
        <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill={highlight} />
          <line x1="0" y1="0" x2="0" y2="8" stroke="var(--model-skin-hatch)" strokeWidth="2" strokeOpacity="0.55" />
        </pattern>
      </defs>
      {state.shape === "bar" ? (
        <g>
          {art === "cargo_panel" && (
            // Decorative freight-car chassis: ONE car, ONE cargo panel (an
            // area whole) — never separate cars to count.
            <g data-testid="chassis">
              <rect x="6" y="80" width="308" height="8" rx="3" fill={skin.stroke} />
              <circle cx="56" cy="94" r="9" fill={skin.stroke} />
              <circle cx="96" cy="94" r="9" fill={skin.stroke} />
              <circle cx="224" cy="94" r="9" fill={skin.stroke} />
              <circle cx="264" cy="94" r="9" fill={skin.stroke} />
            </g>
          )}
          {parts.map((p, i) => {
            const x = 10 + acc * 300;
            const w = p * 300;
            acc += p;
            return (
              <rect
                key={i}
                data-part={i}
                data-shaded={shaded.has(i) ? "true" : "false"}
                x={x}
                y={14}
                width={w}
                height={62}
                fill={shaded.has(i) ? `url(#${patternId})` : skin.fill}
                stroke={skin.stroke}
                strokeWidth={2.5}
              />
            );
          })}
        </g>
      ) : (
        <g>
          {art === "apple" && <circle cx="160" cy="92" r="84" fill="var(--model-skin-apple-rim)" />}
          {state.parts === null ? (
            <circle data-part={0} data-shaded="false" cx="160" cy="92" r="76" fill={skin.fill} stroke={skin.stroke} strokeWidth={2.5} />
          ) : (
            parts.map((p, i) => {
              const from = acc;
              acc += p;
              return (
                <path
                  key={i}
                  data-part={i}
                  data-shaded={shaded.has(i) ? "true" : "false"}
                  d={sectorPath(160, 92, 76, from, acc)}
                  fill={shaded.has(i) ? `url(#${patternId})` : skin.fill}
                  stroke={skin.stroke}
                  strokeWidth={2.5}
                />
              );
            })
          )}
        </g>
      )}
      {state.label && (
        <text
          data-testid="model-label"
          x="160"
          y={labelY}
          textAnchor="middle"
          fontSize="26"
          fontWeight="800"
          fill="var(--model-skin-label)"
        >
          {state.label}
        </text>
      )}
    </svg>
  );
}

export function WorkedModelView({ model, tutor, largeText, onSpeak, onReachedEnd }: WorkedModelViewProps) {
  const t = useTranslations("learner.lesson");
  const uid = React.useId().replace(/:/g, "");
  const [index, setIndex] = React.useState(0);
  const total = model.beats.length;
  const beat = model.beats[Math.min(index, total - 1)]!;
  const reachedEnd = React.useRef(false);

  React.useEffect(() => {
    if (model.mode === "demonstration" && index >= total - 1 && !reachedEnd.current) {
      reachedEnd.current = true;
      onReachedEnd?.();
    }
  }, [index, total, model.mode, onReachedEnd]);

  if (model.mode === "stimulus") {
    return (
      <div className="flex flex-wrap items-end justify-center gap-4" data-testid="worked-model-stimulus">
        {model.beats.map((b, i) => (
          <figure key={b.id} role="img" aria-label={b.staticEquivalent} className="flex flex-col items-center">
            <ModelPicture
              state={b.state}
              art={model.skin.art}
              highlight={tutor.color}
              patternId={`${uid}-s${i}`}
              size={model.beats.length > 1 ? 0.62 : 1}
            />
            {b.tag && (
              <figcaption className="mt-1 font-heading text-sm font-extrabold text-ink">
                {t("modelPicture", { tag: b.tag })}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    );
  }

  const btn = cn(
    "min-h-11 rounded-lg border-2 bg-card px-4 font-heading text-sm font-bold disabled:opacity-50",
    FOCUS_RING,
  );
  const btnStyle = { borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) };

  return (
    <div className="space-y-3 rounded-lg border border-subtle bg-surface px-4 py-4" data-testid="worked-model">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-muted" data-testid="model-step">
          {t("modelStep", { current: index + 1, total })}
        </span>
        {onSpeak && (
          <button
            type="button"
            className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-xs font-extrabold", FOCUS_RING)}
            style={{ background: tutor.tint, color: tutor.color, ...ringStyle(tutor.color) }}
            onClick={() => onSpeak(beat.narration)}
          >
            <Volume2 className="size-4" aria-hidden />
            {t("modelHear")}
          </button>
        )}
      </div>

      <figure role="img" aria-label={beat.staticEquivalent} className="flex justify-center">
        <ModelPicture state={beat.state} art={model.skin.art} highlight={tutor.color} patternId={`${uid}-b`} />
      </figure>

      {/* The caption and narration change together with the picture; a
          polite live region announces each beat for screen-reader users. */}
      <div aria-live="polite" aria-atomic="true">
        <p className={cn("font-heading font-extrabold text-ink", largeText ? "text-xl" : "text-lg")} data-testid="model-caption">
          {beat.caption}
        </p>
        <p className={cn("mt-1 font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-lg" : "text-base")} data-testid="model-narration">
          {beat.narration}
        </p>
        <p className="mt-1 text-sm font-semibold text-muted">
          <span className="font-extrabold">{t("modelWhy")}</span> {beat.why}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} style={btnStyle} disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
          {t("modelBack")}
        </button>
        <button
          type="button"
          className={btn}
          style={btnStyle}
          disabled={index >= total - 1}
          onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
        >
          {t("modelNext")}
        </button>
        <button type="button" className={btn} style={btnStyle} onClick={() => setIndex(0)}>
          {t("modelReplay")}
        </button>
      </div>
    </div>
  );
}
