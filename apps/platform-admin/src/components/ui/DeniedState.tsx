"use client";

import { useEffect, useRef } from "react";
import { ButtonLink, Card } from "@/components/primitives";

export interface DeniedStateProps {
  title: string;
  subtitle: string;
  body: string;
  backLabel: string;
  backHref?: string;
}

/**
 * In-place permission-denied state (D18 T13 / SD-9).
 *
 * Rendered at the requested URL with HTTP 403 via Next.js `forbidden()`
 * (no silent redirect to `/platform`). Moves focus to the heading on mount
 * so keyboard and screen-reader users immediately hear why the page is
 * unavailable and who can grant access.
 */
export function DeniedState({
  title,
  subtitle,
  body,
  backLabel,
  backHref = "/platform",
}: DeniedStateProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section
      aria-labelledby="platform-denied-heading"
      data-testid="platform-denied-state"
      className="mx-auto my-8 w-full max-w-2xl"
    >
      <Card>
        <h1
          id="platform-denied-heading"
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-semibold text-ink outline-none"
        >
          {title}
        </h1>
        <p className="mt-2 text-base font-medium text-ink">{subtitle}</p>
        <p className="mt-3 text-base text-slate-600">{body}</p>
        <div className="mt-6">
          <ButtonLink href={backHref} variant="secondary" className="min-h-11">
            {backLabel}
          </ButtonLink>
        </div>
      </Card>
    </section>
  );
}
