"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  FRACTION_VARIANT_SHAPE,
  fractionLabel,
  isEqualPartition,
  partitionGeometry,
  type FractionVariant,
  type FractionWhole,
} from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";

/** Per-realization paint. The geometry never changes with the picture. */
const PAINT: Record<FractionVariant, { fill: string; empty: string; stroke: string }> = {
  plain: { fill: "var(--teaching-scene-violet-600)", empty: "var(--teaching-scene-white)", stroke: "var(--teaching-scene-violet-950)" },
  train_cargo: { fill: "var(--teaching-scene-teal-700)", empty: "var(--teaching-scene-teal-50)", stroke: "var(--teaching-scene-teal-900)" },
  orange: { fill: "var(--teaching-scene-orange-600)", empty: "var(--teaching-scene-orange-100)", stroke: "var(--teaching-scene-orange-900)" },
  apple: { fill: "var(--teaching-scene-red-600)", empty: "var(--teaching-scene-red-50)", stroke: "var(--teaching-scene-red-900)" },
};

export interface FractionModelViewProps {
  wholes: readonly FractionWhole[];
  variant: FractionVariant;
  aligned?: boolean;
  /** Guided mode: parts become selectable (picked indices shaded). */
  interactive?: { picked: readonly number[]; onToggle: (index: number) => void; disabled?: boolean };
  reducedMotion: boolean;
  largeText: boolean;
}

function wedge(cx: number, cy: number, r: number, start: number, size: number): string {
  if (size >= 1 - 1e-9) return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  const a0 = start * 2 * Math.PI - Math.PI / 2;
  const a1 = (start + size) * 2 * Math.PI - Math.PI / 2;
  const large = size > 0.5 ? 1 : 0;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  return `M ${cx} ${cy} L ${x0.toFixed(3)} ${y0.toFixed(3)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(3)} ${y1.toFixed(3)} Z`;
}

/**
 * One whole, drawn from the shared math engine: part widths/angles are the
 * engine's exact geometry, and the fraction label is the engine's label (an
 * unequal cut has none). Bars, the train's single cargo panel and fruit
 * discs are the same construct at the same whole size.
 */
function Whole({
  whole,
  variant,
  index,
  interactive,
  reducedMotion,
  largeText,
}: {
  whole: FractionWhole;
  variant: FractionVariant;
  index: number;
  interactive?: FractionModelViewProps["interactive"];
  reducedMotion: boolean;
  largeText: boolean;
}) {
  const t = useTranslations("learner.lesson.teaching");
  const shape = FRACTION_VARIANT_SHAPE[variant];
  const paint = PAINT[variant];
  const geo = partitionGeometry(whole);
  const shaded = new Set(interactive ? interactive.picked : whole.shaded);
  const label = whole.label && !interactive ? fractionLabel(whole) : null;
  const equal = isEqualPartition(whole);
  const aria =
    whole.parts === 1
      ? t("modelWhole")
      : equal
        ? t("modelAria", { parts: whole.parts, shaded: shaded.size })
        : t("modelAriaUnequal", { parts: whole.parts, shaded: shaded.size });
  const transition = reducedMotion ? undefined : "fill 300ms ease, opacity 300ms ease";
  const partProps = (i: number) =>
    interactive
      ? {
          role: "button" as const,
          tabIndex: interactive.disabled ? -1 : 0,
          "aria-pressed": shaded.has(i),
          "aria-label": t("pickPart", { n: i + 1, total: whole.parts }),
          onClick: () => !interactive.disabled && interactive.onToggle(i),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (interactive.disabled) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              interactive.onToggle(i);
            }
          },
          className: "cursor-pointer outline-none focus-visible:[stroke-width:5]",
        }
      : {};

  return (
    <figure className="flex flex-col items-center gap-1.5" data-testid={`fraction-whole-${index}`} data-parts={whole.parts} data-shape={shape}>
      {shape === "disc" ? (
        <svg viewBox="0 0 140 140" className="h-36 w-36" role={interactive ? "group" : "img"} aria-label={aria}>
          {variant === "apple" && <path d="M70 8 q6 -6 14 -4" stroke="var(--teaching-scene-green-800)" strokeWidth="4" fill="none" aria-hidden />}
          {geo.map((g) => (
            <path
              key={g.index}
              d={wedge(70, 74, 60, g.start, g.size)}
              fill={shaded.has(g.index) ? paint.fill : paint.empty}
              stroke={paint.stroke}
              strokeWidth={whole.parts === 1 ? 3 : 2.5}
              style={{ transition }}
              data-part={g.index}
              data-size={g.size.toFixed(4)}
              {...partProps(g.index)}
            />
          ))}
        </svg>
      ) : (
        <svg viewBox="0 0 320 96" className="h-auto w-full max-w-[420px]" role={interactive ? "group" : "img"} aria-label={aria}>
          {shape === "panel" && (
            <g aria-hidden>
              <rect x="4" y="66" width="312" height="8" rx="3" fill="var(--teaching-scene-slate-600)" />
              {[40, 120, 200, 280].map((cx) => (
                <circle key={cx} cx={cx} cy="82" r="10" fill="var(--teaching-scene-slate-800)" />
              ))}
            </g>
          )}
          {geo.map((g) => (
            <rect
              key={g.index}
              x={10 + g.start * 300}
              y={shape === "panel" ? 6 : 14}
              width={g.size * 300}
              height={shape === "panel" ? 58 : 64}
              rx={whole.parts === 1 ? 10 : 2}
              fill={shaded.has(g.index) ? paint.fill : paint.empty}
              stroke={paint.stroke}
              strokeWidth={2.5}
              style={{ transition }}
              data-part={g.index}
              data-size={g.size.toFixed(4)}
              {...partProps(g.index)}
            />
          ))}
        </svg>
      )}
      <figcaption
        className={cn("min-h-7 font-heading font-extrabold text-ink", largeText ? "text-2xl" : "text-xl")}
        data-testid={`fraction-label-${index}`}
        aria-live="polite"
      >
        {label ?? (equal ? "" : t("notEqual"))}
      </figcaption>
    </figure>
  );
}

export function FractionModelView({ wholes, variant, aligned, interactive, reducedMotion, largeText }: FractionModelViewProps) {
  const disc = FRACTION_VARIANT_SHAPE[variant] === "disc";
  return (
    <div
      className={cn(
        "flex w-full gap-4 rounded-lg border border-subtle bg-surface px-3 py-4",
        disc ? "flex-row flex-wrap items-start justify-center" : "flex-col items-stretch",
        aligned && "ring-2 ring-warning",
      )}
      data-testid="fraction-model"
      data-aligned={aligned ? "true" : "false"}
      data-variant={variant}
    >
      {wholes.map((w, i) => (
        <Whole key={i} whole={w} variant={variant} index={i} interactive={interactive} reducedMotion={reducedMotion} largeText={largeText} />
      ))}
    </div>
  );
}
