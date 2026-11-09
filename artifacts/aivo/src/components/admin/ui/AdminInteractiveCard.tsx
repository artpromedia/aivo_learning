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

/** `card` = white card on the canvas · `panel` = soft lilac workspace panel. */
export type AdminCardSurface = "card" | "panel";

const SURFACE: Record<AdminCardSurface, string> = {
  card: "border-ws-border bg-card",
  panel: "border-transparent bg-ws-panel",
};

export function AdminStaticCard({
  children,
  className,
  ariaLabel,
  surface = "card",
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  surface?: AdminCardSurface;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={`rounded-ws-card border p-5 ${SURFACE[surface]} ${className ?? ""}`}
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
  surface = "card",
}: {
  href: string;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  surface?: AdminCardSurface;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={`block rounded-ws-card border p-5 ${SURFACE[surface]} transition hover:border-primary hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className ?? ""}`}
    >
      {children}
    </Link>
  );
}
