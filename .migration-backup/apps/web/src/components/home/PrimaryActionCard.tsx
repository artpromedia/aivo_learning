"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { trackHomeEvent } from "./contract";
import { HomePrimaryAction } from "./HomePrimaryAction";

/**
 * L1 — exactly one per home, resolved from server state via the role ladder
 * (docs 04–08). Never a hardcoded permanent CTA. Anatomy per doc 03:
 * role-accent icon block · "Next for you" eyebrow · title · why line · one
 * CTA · optional reassurance line.
 */
export function PrimaryActionCard({
  role,
  actionType,
  icon,
  title,
  why,
  ctaLabel,
  href,
  onAct,
  reassurance,
  disabled,
  loading,
  className,
}: {
  role: string;
  /** Ladder rung id — analytics only, never rendered. */
  actionType: string;
  icon?: React.ReactNode;
  title: string;
  /** Evidence/due/duration line — server-provided facts only. */
  why?: string;
  ctaLabel: string;
  href?: string;
  onAct?: () => void;
  reassurance?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}) {
  const t = useTranslations("home.common");
  const whyId = React.useId();

  React.useEffect(() => {
    trackHomeEvent({ event: "home.primary.shown", role, actionType });
  }, [role, actionType]);

  const act = () => {
    trackHomeEvent({ event: "home.primary.acted", role, actionType });
    onAct?.();
  };

  return (
    <section
      aria-labelledby={`${whyId}-title`}
      className={cn(
        "motion-safe:animate-slide-in-up rounded-panel border border-ws-border bg-ws-panel p-5 sm:p-7",
        className,
      )}
    >
      <div
        className={cn(
          icon
            ? "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            : "flex flex-col gap-4 sm:flex-row sm:items-center",
        )}
      >
        {icon && (
          <span
            aria-hidden
            className="grid size-14 shrink-0 place-items-center rounded-ws-row border border-ws-border bg-card text-2xl"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-ink">
            {t("nextForYou")}
          </p>
          <h2
            id={`${whyId}-title`}
            className="mt-1 break-words font-heading text-xl font-bold leading-snug tracking-[-0.01em] text-ink"
          >
            {title}
          </h2>
          {why && (
            <p id={whyId} className="mt-1.5 break-words text-sm text-muted">
              {why}
            </p>
          )}
        </div>
        <div
          className={cn(
            icon
              ? "col-span-full sm:col-start-3 sm:col-span-1"
              : "w-full sm:ms-auto sm:w-auto",
          )}
        >
          <HomePrimaryAction
            href={href}
            onClick={act}
            disabled={disabled}
            loading={loading}
            ariaDescribedBy={why ? whyId : undefined}
            className="min-h-12"
          >
            {ctaLabel}
          </HomePrimaryAction>
        </div>
      </div>
      {reassurance && <p className="mt-3 text-xs text-muted-faint">{reassurance}</p>}
    </section>
  );
}
