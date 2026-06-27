import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Visual primitives \u2014 aligned with the AIVO Learning Design System.
 * Cards use generous rounding + soft slate-tinted shadows on white, headings
 * use Fredoka, primary actions use AIVO purple with a violet-tinted hover
 * shadow. Tones (ok/warn/danger/info) come from `aivo.success/warning/error`.
 */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-plane-200 bg-white p-6 shadow-sm transition hover:shadow-md",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "info";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-plane-100 text-plane-700 ring-1 ring-inset ring-plane-200",
    ok: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    warn: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200",
    danger: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
    info: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "ghost" | "secondary" | "danger";
  disabled?: boolean;
  className?: string;
}) {
  const variants: Record<string, string> = {
    // AIVO purple primary, with the violet-tinted shadow on hover that mirrors
    // the customer-facing CTAs in design_handoff_aivo_lms/colors_and_type.css.
    primary:
      "bg-aivo-primary text-white shadow-sm hover:bg-aivo-primary-dark hover:shadow-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
    secondary:
      "bg-white text-aivo-primary ring-1 ring-inset ring-aivo-primary/30 hover:bg-aivo-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
    ghost: "bg-transparent text-plane-700 hover:bg-plane-100",
    danger:
      "bg-internal text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-internal",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function DataTable({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-plane-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-plane-200 bg-plane-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {columns.map((c) => (
              <th key={c} className="px-5 py-3 font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-plane-100">
          {rows.map((cells, i) => (
            <tr key={i} className="transition hover:bg-aivo-primary/5">
              {cells.map((cell, j) => (
                <td key={j} className="px-5 py-3 text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
