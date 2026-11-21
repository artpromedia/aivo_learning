import * as React from "react";
import { AlertTriangle, CheckCircle2, type LucideIcon } from "lucide-react";
import { Container } from "@/components/ui";
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs";

type Tone = "neutral" | "info" | "warn" | "danger" | "ok";

const toneClasses: Record<Tone, { block: string; tile: string; icon: string }> = {
  neutral: { block: "border-default bg-card", tile: "bg-surface text-ink-2", icon: "text-ink-2" },
  info: { block: "border-[var(--status-info-fg)] bg-[var(--status-info-bg)]", tile: "bg-canvas text-[var(--status-info-fg)]", icon: "text-[var(--status-info-fg)]" },
  warn: { block: "border-[var(--status-warn-fg)]/40 bg-[var(--status-warn-bg)]", tile: "bg-canvas text-[var(--status-warn-fg)]", icon: "text-[var(--status-warn-fg)]" },
  danger: { block: "border-[var(--admin-status-danger-fg)]/40 bg-[var(--admin-status-danger-bg)]", tile: "bg-canvas text-[var(--admin-status-danger-fg)]", icon: "text-[var(--admin-status-danger-fg)]" },
  ok: { block: "border-[var(--status-ok-fg)]/40 bg-[var(--status-ok-bg)]", tile: "bg-canvas text-[var(--status-ok-fg)]", icon: "text-[var(--status-ok-fg)]" },
};

export function PageHeader({
  crumbs,
  eyebrow,
  title,
  hero = false,
  titleClassName,
  description,
  meta,
  action,
  children,
}: {
  crumbs?: Crumb[];
  eyebrow?: string;
  title: React.ReactNode;
  hero?: boolean;
  titleClassName?: string;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className={`help-page-header border-b border-default ${hero ? "help-hero" : ""}`}>
      <Container className="py-6 sm:py-8">
        {crumbs ? <Breadcrumbs items={crumbs} /> : null}
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {eyebrow ? <p className="text-sm font-semibold text-ink-2">{eyebrow}</p> : null}
            <h1 className={`font-heading font-semibold leading-tight text-ink ${titleClassName ?? ""}`}>{title}</h1>
            {description ? <p className="mt-2 max-w-2xl text-base text-ink-2">{description}</p> : null}
            {meta ? <div className="mt-2 text-sm text-muted">{meta}</div> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
        {children ? <div className="mt-5">{children}</div> : null}
      </Container>
    </header>
  );
}

export function AdminPageHeader({
  title,
  description,
  action,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading font-semibold leading-tight text-ink">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-base text-ink-2">{description}</p> : null}
        {children}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  as = "section",
  bodyClassName = "p-5",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  as?: "section" | "div" | "article";
  bodyClassName?: string;
}) {
  const Element = as;
  return (
    <Element className="overflow-hidden rounded-card border border-default bg-card">
      {title || description || action ? (
        <div className="flex items-center justify-between gap-3 border-b border-default px-5 py-4">
          <div>
            {title ? <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2> : null}
            {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </Element>
  );
}

export function StateBlock({
  tone = "neutral",
  icon: Icon,
  title,
  body,
  action,
  role,
}: {
  tone?: Tone;
  icon: LucideIcon;
  title: React.ReactNode;
  body?: React.ReactNode;
  action?: React.ReactNode;
  role?: "alert" | "status";
}) {
  const styles = toneClasses[tone];
  return (
    <div className={`rounded-card border p-6 sm:p-8 ${styles.block}`} role={role}>
      <div className="flex items-start gap-4">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-sm ${styles.tile}`}>
          <Icon className={`size-5 ${styles.icon}`} aria-hidden />
        </span>
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2>
          {body ? <p className="mt-1 text-base text-ink-2">{body}</p> : null}
          {action ? <div className="mt-5 flex flex-wrap gap-3">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function Banner({ tone, children, role }: { tone: "ok" | "warn" | "danger"; children: React.ReactNode; role?: "alert" | "status" }) {
  const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
  const styles = toneClasses[tone];
  return (
    <div className={`flex items-start gap-2 rounded-card border px-4 py-3 text-sm font-semibold ${styles.block} ${styles.icon}`} role={role}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="text-ink">{children}</span>
    </div>
  );
}

export function buttonClass(variant: "primary" | "secondary" | "quiet" = "secondary") {
  const base = "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-pill px-4 text-sm font-bold transition focus-visible:outline-none";
  if (variant === "primary") return `${base} bg-action text-action-fg hover:bg-action-hover`;
  if (variant === "quiet") return `${base} text-ink-2 underline-offset-4 hover:underline`;
  return `${base} border border-default bg-card text-ink hover:bg-surface-hover`;
}

export function StatusChip({ tone = "neutral", icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; children: React.ReactNode }) {
  const styles = toneClasses[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-semibold ${styles.block} ${styles.icon}`}>
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}{children}
    </span>
  );
}

export const inputClass = "w-full min-h-[44px] rounded-input border border-default bg-card px-3 text-base text-ink placeholder:text-muted";
export const labelClass = "mb-1.5 block text-sm font-semibold text-ink";
export const hintClass = "mt-1 text-sm text-muted";
