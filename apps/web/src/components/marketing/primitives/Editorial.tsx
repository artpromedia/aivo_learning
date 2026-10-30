import * as React from "react";
import Image from "next/image";

/**
 * Editorial marketing primitives — the bright white / pale-lilac layer used by
 * the homepage, the IEP & neurodiverse family page and the schools & districts
 * page. Presentational only (no hooks, no copy of their own), so server and
 * client bands can share them and every string stays in the locale catalogs.
 *
 * Direction and motion rules:
 *  - every offset uses logical properties (start/end, ms/me) so the layer
 *    mirrors under RTL without a second stylesheet;
 *  - the only motion is Cloud Coach's gentle float, opt-in, wrapped in
 *    `motion-safe:` and additionally neutralised by the global
 *    prefers-reduced-motion rule in globals.css.
 */

/** Pill eyebrow: a dot + a short label, on a white chip with a lilac rim. */
export function Eyebrow({
  children,
  surface = "light",
  className = "",
}: {
  children: React.ReactNode;
  surface?: "light" | "dark";
  className?: string;
}) {
  const tone =
    surface === "dark"
      ? "border-glass-weak bg-glass-faint text-primary-light"
      : "border-violet-200 bg-card text-primary-dark";
  return (
    <p
      className={`editorial-eyebrow inline-flex max-w-full items-center gap-2 rounded-chip border px-3.5 py-1.5 font-body text-[13px] font-bold ${tone} ${className}`}
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/**
 * Soft lilac / sky washes behind a light band. Decorative, aria-hidden,
 * pointer-events-none; positioned with logical insets so they mirror in RTL.
 */
export function LilacWash({ variant = "hero" }: { variant?: "hero" | "band" | "cyan" }) {
  if (variant === "band") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -end-40 size-[520px] rounded-full bg-violet-100/70 blur-[90px]" />
      </div>
    );
  }
  const second = variant === "cyan" ? "bg-cyan-100/70" : "bg-sky-100/80";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-48 -start-32 size-[560px] rounded-full bg-violet-100 blur-[100px]" />
      <div className={`absolute -bottom-56 -end-24 size-[520px] rounded-full ${second} blur-[100px]`} />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-card" />
    </div>
  );
}

const COACH_SIZES = {
  hero: { px: 168, cls: "w-[clamp(104px,14cqw,168px)]", sizes: "168px" },
  inline: { px: 96, cls: "w-[96px]", sizes: "96px" },
  small: { px: 64, cls: "w-16", sizes: "64px" },
} as const;

/**
 * The existing Cloud Coach illustration (/assets/cloud-coach.png, 673×689),
 * never redrawn or replaced. It is a companion that encourages and offers a
 * break — never a subject tutor and never a chat widget, so it has no input,
 * no send button and no fake conversation state.
 *
 * `alt` is required: pass "" when the surrounding copy already says what the
 * companion is doing, or a localized description when it stands alone.
 */
export function CloudCoach({
  alt,
  size = "inline",
  float = false,
  priority = false,
  className = "",
}: {
  alt: string;
  size?: keyof typeof COACH_SIZES;
  float?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const s = COACH_SIZES[size];
  return (
    <Image
      src="/assets/cloud-coach.png"
      alt={alt}
      width={s.px}
      height={Math.round((s.px * 689) / 673)}
      sizes={s.sizes}
      priority={priority}
      className={`h-auto select-none drop-shadow-[0_18px_28px_rgba(91,33,182,0.18)] ${s.cls} ${
        float ? "motion-safe:animate-floaty" : ""
      } ${className}`}
    />
  );
}

/**
 * A speech bubble next to Cloud Coach. Plain text in a <p>; the tail points
 * toward the inline-start edge (the coach) and mirrors in RTL.
 */
export function CoachBubble({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={`relative rounded-2xl rounded-es-md border border-violet-200 bg-card px-4 py-3 font-body text-[13.5px] font-semibold leading-snug text-ink shadow-card ${className}`}
    >
      {children}
    </p>
  );
}

/**
 * Rounded product frame: a thin window bar over a white body. `label` names
 * what the frame shows (and whether it is synthetic, conceptual or real) and
 * is rendered as text, never only as colour.
 */
export function ProductFrame({
  children,
  label,
  badge,
  className = "",
}: {
  children: React.ReactNode;
  label?: string;
  /** Status chip slot (e.g. SyntheticBadge). */
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-[22px] border border-violet-100 bg-card shadow-[var(--shadow-card-cool)] ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-violet-100 bg-violet-50/60 px-4 py-2.5">
        <span aria-hidden className="size-2 rounded-full bg-violet-200" />
        <span aria-hidden className="size-2 rounded-full bg-violet-200" />
        <span aria-hidden className="size-2 rounded-full bg-violet-200" />
        {label ? (
          <span className="ms-2 min-w-0 flex-[1_1_8rem] break-words font-body text-[11.5px] font-bold leading-snug text-muted-strong">{label}</span>
        ) : null}
        {badge ? <div className="ms-auto flex shrink-0 [&>*]:static">{badge}</div> : null}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

/**
 * Ordered journey rail: step pills joined by arrows. Renders an <ol> so
 * assistive tech hears the sequence; the connectors are decorative and flip
 * under RTL.
 */
export function JourneyRail({ steps, label }: { steps: string[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-x-2 gap-y-3">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-pill border border-violet-200 bg-card px-3.5 py-1.5 font-body text-[13px] font-bold text-primary-dark shadow-card">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
            {step}
          </span>
          {i < steps.length - 1 ? (
            <span aria-hidden className="inline-block font-body text-sm font-bold text-violet-300 rtl:rotate-180">
              →
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
