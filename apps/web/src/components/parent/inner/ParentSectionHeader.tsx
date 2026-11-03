import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Warm adult page/section header for the parent inner pages (title, short
 * purpose line, optional primary action). Learner tab pages render under the
 * learner layout's h1, so they default to h2.
 */
export function ParentSectionHeader({
  title,
  description,
  eyebrow,
  actions,
  level = 2,
  id,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  level?: 1 | 2;
  id?: string;
  className?: string;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <header className={cn("mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{eyebrow}</p> : null}
        <Heading
          id={id}
          className={cn("font-heading font-bold text-ink", level === 1 ? "text-2xl" : "text-xl")}
        >
          {title}
        </Heading>
        {description ? <p className="mt-1 text-sm text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Flat 1px-bordered warm section card (8px radius, no resting shadow). */
export function ParentSectionCard({
  children,
  className,
  as: Tag = "section",
  ...rest
}: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" }) {
  return (
    <Tag className={cn("rounded-card border border-default bg-card p-5 sm:p-6", className)} {...rest}>
      {children}
    </Tag>
  );
}
