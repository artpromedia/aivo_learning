/**
 * Card affordance honesty (redesign Phase 7/10, P2-3):
 *
 *   - AdminStaticCard — flat, NO hover treatment, cannot carry a link.
 *   - AdminInteractiveCard — the whole surface is ONE link; the only card
 *     that responds to pointer (border shift + chevron affordance is the
 *     caller's job via visible children, hover ring here).
 *
 * Static and interactive can never look identical again because they are
 * different components with different chrome.
 */
import Link from "next/link";
import type { ReactNode } from "react";

export function AdminStaticCard({
  children,
  className,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={`rounded-card border border-default bg-card p-5 ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

export function AdminInteractiveCard({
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
      className={`block rounded-card border border-default bg-card p-5 transition hover:border-primary hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className ?? ""}`}
    >
      {children}
    </Link>
  );
}
