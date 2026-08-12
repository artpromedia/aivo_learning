// Server-renderable chrome for the Intelligence Operations consoles.
// Stateless — client islands may import freely.
import type { ReactNode } from "react";
import Link from "next/link";
import { FreshnessBadge, SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { cn } from "@/lib/cn";

/**
 * Rights pills — design principle 4: instructional rights and training rights
 * are SEPARATE claims, stacked, never merged into one "licensed" badge.
 * Training defaults to prohibited and is only ever green when the licence
 * block explicitly permits it.
 */
export function RightsPills({
  instructional,
  training,
  trainingNote,
  className,
}: {
  instructional: boolean;
  training: boolean;
  trainingNote?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <span
        className={cn(
          "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em] ring-1 ring-inset",
          instructional
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : "bg-plane-100 text-slate-500 ring-plane-200",
        )}
      >
        Instructional · {instructional ? "allowed" : "not allowed"}
      </span>
      <span
        title={trainingNote}
        className={cn(
          "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em] ring-1 ring-inset",
          training
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : "bg-red-50 text-red-700 ring-red-200",
        )}
      >
        Model training · {training ? "permitted" : "prohibited"}
      </span>
    </div>
  );
}

export type IntelTone = "ok" | "warn" | "danger" | "neutral" | "info" | "violet";

const TONE_CLS: Record<IntelTone, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warn: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  neutral: "bg-plane-100 text-slate-600 ring-plane-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-aivo-primary/10 text-aivo-primary ring-aivo-primary/25",
};

/** Pill badge with the intel tone vocabulary (11px/800, wash + inset ring). */
export function IntelBadge({ tone, children, title }: { tone: IntelTone; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ring-1 ring-inset",
        TONE_CLS[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Monospace identity chip: ids, versions, digests, condition codes. */
export function MonoCode({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <code className={cn("font-mono text-[11px] font-bold text-slate-500", className)} title={title}>
      {children}
    </code>
  );
}

/**
 * Overview health card — dot + uppercase label, Fredoka value (tabular-nums),
 * footnote, freshness badge, and its own provenance divider line. Cards report
 * INDEPENDENTLY: this one's read result never recolors a neighbour, and a
 * failed read renders Unavailable + reason code, never zero (principle 1).
 */
export function HealthCard<T>({
  label,
  href,
  read,
  value,
  foot,
  tone = "neutral",
}: {
  label: string;
  href: string;
  read: OverviewSourceResult<T>;
  /** Value derived from `read.data` — only consulted when data is non-null. */
  value: (data: T) => string;
  foot?: (data: T) => string | null;
  tone?: IntelTone | ((data: T) => IntelTone);
}) {
  const data = read.data;
  const resolvedTone: IntelTone = data == null ? "neutral" : typeof tone === "function" ? tone(data) : tone;
  const dot: Record<IntelTone, string> = {
    ok: "bg-emerald-500", warn: "bg-amber-500", danger: "bg-red-500",
    neutral: "bg-slate-400", info: "bg-sky-500", violet: "bg-aivo-primary",
  };
  const footText = data == null ? null : foot?.(data);
  return (
    <Link
      href={href}
      className="group block rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dot[resolvedTone])} />
          <span className="truncate text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            {label}
          </span>
        </div>
        <FreshnessBadge freshness={freshnessOf(read.state)} />
      </div>
      {data == null ? (
        <div className="mt-2.5">
          <UnavailableValue />
          {read.reasonCode ? <MonoCode className="ml-2 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode> : null}
        </div>
      ) : (
        <div className="mt-2 font-heading text-[23px] font-semibold tabular-nums text-ink">{value(data)}</div>
      )}
      {footText ? <div className="mt-0.5 text-[11.5px] font-semibold text-slate-400">{footText}</div> : null}
      <div className="mt-3 border-t border-plane-100 pt-2">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
      </div>
    </Link>
  );
}

/**
 * Release-posture tile (principle 2): five independent per-plane states,
 * never collapsed into one overall light.
 */
export function PostureTile({
  label,
  state,
  tone,
  note,
}: {
  label: string;
  state: string;
  tone: IntelTone;
  note: string;
}) {
  const dot: Record<IntelTone, string> = {
    ok: "bg-emerald-500", warn: "bg-amber-500", danger: "bg-red-500",
    neutral: "bg-slate-400", info: "bg-sky-500", violet: "bg-aivo-primary",
  };
  const text: Record<IntelTone, string> = {
    ok: "text-emerald-700", warn: "text-amber-700", danger: "text-red-700",
    neutral: "text-slate-500", info: "text-sky-700", violet: "text-aivo-primary",
  };
  return (
    <div className="rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3">
      <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">{label}</div>
      <div className={cn("mt-1.5 flex items-center gap-1.5 text-[13.5px] font-extrabold", text[tone])}>
        <span className={cn("h-2 w-2 rounded-full", dot[tone])} />
        {state}
      </div>
      <div className="mt-0.5 text-[11.5px] font-semibold leading-snug text-slate-500">{note}</div>
    </div>
  );
}

/**
 * Table-card footer naming who may perform the table's actions and how the
 * data is paged — the design's standing caption row.
 */
export function ConsoleFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-plane-100 px-5 py-3 text-[11.5px] font-semibold text-slate-400">
      {children}
    </div>
  );
}
