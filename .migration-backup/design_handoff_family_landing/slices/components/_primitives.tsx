"use client";
import { ReactNode } from "react";
import clsx from "clsx";

/** Shared marketing primitives, styled with the Aivo Tailwind preset tokens. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-extrabold uppercase tracking-[.12em] text-primary">{children}</p>;
}

export function SyntheticBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-pill border border-primary/25 bg-primary/10 px-2 py-[3px] text-[10.5px] font-extrabold tracking-wide text-primary">
      {label}
    </span>
  );
}

type BtnVariant = "primary" | "outline" | "ghost";
export function Button({
  variant = "primary", className, children, ...rest
}: { variant?: BtnVariant } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-pill font-heading font-bold transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2",
        variant === "primary" && "bg-gradient-primary text-white shadow-purple hover:brightness-105",
        variant === "outline" && "border-[1.5px] border-slate-300 bg-white text-primary hover:border-primary",
        variant === "ghost" && "border-2 border-white/25 bg-white/5 text-white backdrop-blur hover:bg-white/10",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ProfileMark({ kind }: { kind: "ok" | "info" | "muted" }) {
  const map = { ok: "text-success", info: "text-tutor-chrono", muted: "text-muted" } as const;
  const glyph = { ok: "✓", info: "◦", muted: "?" } as const;
  return <span className={clsx("font-extrabold shrink-0", map[kind])}>{glyph[kind]}</span>;
}
