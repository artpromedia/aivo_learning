"use client";

import * as React from "react";
import Link from "next/link";
import { usePadColor } from "./pad-color-context";
import { trackPadEvent, type PadCtaPlacement } from "@/lib/pad-analytics";

/**
 * Variant-aware link into the reserve flow. Every waitlist CTA on the product
 * page routes through here so the selected color always carries into the form
 * and the `waitlist_cta_clicked` event fires with its placement.
 */
export function PadReserveLink({
  placement,
  deposit = false,
  className,
  children,
}: {
  placement: PadCtaPlacement;
  /** Link straight into the deposit plan (`&plan=deposit`). */
  deposit?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { colorId } = usePadColor();
  const href = `/aivo-pad/reserve?color=${colorId}${deposit ? "&plan=deposit" : ""}`;
  return (
    <Link
      href={href}
      className={className}
      onClick={() => trackPadEvent({ event: "waitlist_cta_clicked", placement })}
    >
      {children}
    </Link>
  );
}

/** The primary gradient pill CTA (hero / pricing / waitlist band / final). */
export function PadPrimaryCta({
  placement,
  className = "",
  children,
}: {
  placement: PadCtaPlacement;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <PadReserveLink
      placement={placement}
      className={`inline-flex items-center justify-center rounded-pill bg-gradient-primary font-heading font-semibold text-white shadow-purple transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${className}`}
    >
      {children}
    </PadReserveLink>
  );
}
