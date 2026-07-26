"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { trackHomeEvent } from "./contract";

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
  className,
}: {
  role: string;
  /** Ladder rung id — analytics only, never rendered. */
  actionType: string;
  /** Emoji signifier. */
  icon?: string;
  title: string;
  /** Evidence/due/duration line — server-provided facts only. */
  why?: string;
  ctaLabel: string;
  href?: string;
  onAct?: () => void;
  reassurance?: string;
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
        "animate-slide-in-up rounded-[22px] border-2 border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-card motion-reduce:animate-none sm:p-6",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
        {icon && (
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-primary/10 text-[26px]"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">
            {t("nextForYou")}
          </p>
          <h2
            id={`${whyId}-title`}
            className="mt-0.5 font-heading text-[19px] font-bold leading-snug text-ink"
          >
            {title}
          </h2>
          {why && (
            <p id={whyId} className="mt-1 text-[13.5px] text-muted">
              {why}
            </p>
          )}
        </div>
        <div className="shrink-0">
          {href ? (
            <Button shape="rounded" href={href} aria-describedby={why ? whyId : undefined} onClick={act}>
              {ctaLabel}
            </Button>
          ) : (
            <Button shape="rounded" onClick={act} aria-describedby={why ? whyId : undefined}>
              {ctaLabel}
            </Button>
          )}
        </div>
      </div>
      {reassurance && <p className="mt-3 text-[12.5px] text-muted-faint">{reassurance}</p>}
    </section>
  );
}
