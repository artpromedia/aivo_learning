import type { MouseEventHandler, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * Visual primitives — aligned with the AIVO Learning Design System.
 * Cards use generous rounding + soft slate-tinted shadows on white, headings
 * use Fredoka, primary actions use AIVO purple with a violet-tinted hover
 * shadow. Tones (ok/warn/danger/info) come from `aivo.success/warning/error`.
 */

/**
 * Static surface. Deliberately NO hover elevation — a static card must not
 * imitate a clickable one (affordance honesty, command-center spec §7.3/A10).
 * Interactive surfaces use `InteractiveCard` (or a real link/button inside).
 */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-card border border-ws-border bg-white p-6 shadow-[0_1px_2px_rgba(27,26,34,0.04)]", className)}>
      {children}
    </div>
  );
}

/**
 * A card that IS a navigation target: whole surface is one link, with hover
 * border + elevation and a visible focus ring. The only card variant that may
 * respond to the pointer.
 */
export function InteractiveCard({
  href,
  children,
  className,
  ariaLabel,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn(
        "group block rounded-card border border-ws-border bg-white p-6 shadow-[0_1px_2px_rgba(27,26,34,0.04)] transition",
        "hover:border-plane-300 hover:shadow-md motion-reduce:transition-none",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
        className,
      )}
    >
      {children}
    </Link>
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

type ButtonVariant = "primary" | "ghost" | "secondary" | "danger";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  // AIVO purple primary, with the violet-tinted shadow on hover that mirrors
  // the customer-facing CTAs in design_handoff_aivo_lms/colors_and_type.css.
  primary:
    "bg-aivo-primary text-white shadow-sm hover:bg-aivo-primary-dark hover:shadow-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
  secondary:
    "bg-white text-aivo-primary ring-1 ring-inset ring-aivo-primary/30 hover:bg-aivo-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
  ghost: "bg-transparent text-plane-700 hover:bg-ws-pill-hover",
  danger:
    "bg-internal text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-internal",
};

const BUTTON_BASE =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold transition motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50";

interface ButtonCommonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/**
 * Inert-by-construction protection (command-center spec, Phase 1): a visible
 * Button MUST carry a real outcome. The discriminated union below makes a
 * handler-less `type="button"` a **compile error** — the only legal shapes are:
 *
 *   · `onClick` handler (a real client-side outcome)
 *   · `type="submit"` (submits the enclosing real form)
 *   · `formAction` (Server Action / form target)
 *
 * Navigation renders as `ButtonLink` (a real href), and static labels/status
 * use `Badge`/`ReadOnlyPill` — never button styling. The clicks auditor
 * (scripts/check-clicks-audit.mjs) enforces the same rule textually so a cast
 * can't smuggle an inert control past the type system.
 */
type ButtonActionProps =
  | { onClick: MouseEventHandler<HTMLButtonElement>; type?: "button"; formAction?: never }
  | { type: "submit"; onClick?: MouseEventHandler<HTMLButtonElement>; formAction?: never }
  | {
      formAction: string | ((formData: FormData) => void | Promise<void>);
      type?: "submit";
      onClick?: never;
    };

export type ButtonProps = ButtonCommonProps & ButtonActionProps;

export function Button(props: ButtonProps) {
  const { children, variant = "primary", disabled, className } = props;
  const onClick = "onClick" in props ? props.onClick : undefined;
  const formAction = "formAction" in props ? props.formAction : undefined;
  const type = props.type ?? (formAction ? "submit" : "button");
  return (
    <button
      type={type}
      onClick={onClick}
      formAction={formAction}
      disabled={disabled}
      aria-label={props["aria-label"]}
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], className)}
    >
      {children}
    </button>
  );
}

/**
 * Navigation styled as a button — the ONLY way to give a link button visuals.
 * `href` is mandatory, so a "button" that goes nowhere cannot be expressed.
 */
export function ButtonLink({
  children,
  href,
  variant = "primary",
  className,
  prefetch,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  href: string;
  variant?: ButtonVariant;
  className?: string;
  prefetch?: boolean;
  "aria-label"?: string;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      aria-label={ariaLabel}
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], className)}
    >
      {children}
    </Link>
  );
}

/**
 * Page title block: optional eyebrow (scope / context chip), a large display
 * title with strong hierarchy, a one-line purpose, and the page's real actions
 * aligned to the end on wide screens (wrapping beneath on narrow ones).
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-3">{eyebrow}</div> : null}
        <h1 className="font-heading text-[30px] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[36px]">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-[70ch] text-[14.5px] text-slate-600">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

// NOTE: the rich, sortable/paginated table lives in `@/components/ui/DataTable`
// (the design system). Primitives intentionally no longer ships a table.
