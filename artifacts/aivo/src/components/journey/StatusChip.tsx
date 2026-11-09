"use client";

/**
 * StatusChip — inventory #2, and RequirementChip (#3) through the `required`
 * and `optional` members of the same ten-state grammar.
 *
 * One component for all ten states so a surface cannot invent an eleventh.
 * Glyph is decorative; the word carries the meaning. `announce` turns the chip
 * into a live region — polite for everything, assertive only for a genuine
 * failure (see liveRegionFor).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { STATUS_CHIP_CLASS, STATUS_GLYPH, liveRegionFor, type JourneyStatus } from "@/lib/journey/status-grammar";
import { cn } from "@/lib/cn";

export interface StatusChipProps {
  status: JourneyStatus;
  /** Overrides the default state word (e.g. "Sent · expires June 14"). */
  label?: string;
  /** Announce the chip when it changes. Off by default — chips are usually
   *  read as part of the row they sit in, and announcing every one is noise. */
  announce?: boolean;
  className?: string;
}

export function StatusChip({ status, label, announce = false, className }: StatusChipProps) {
  const t = useTranslations("parent.journey.status");
  const glyph = STATUS_GLYPH[status];
  const live = liveRegionFor(status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-extrabold",
        STATUS_CHIP_CLASS[status],
        className,
      )}
      data-journey-status={status}
      role={announce ? live : undefined}
      aria-live={announce ? (live === "alert" ? "assertive" : "polite") : undefined}
    >
      {glyph ? <span aria-hidden>{glyph}</span> : null}
      <span>{label ?? t(status)}</span>
    </span>
  );
}

/**
 * RequirementChip — the same grammar, narrowed to the two states the family
 * owns. Kept as its own export because "required vs optional" is a decision
 * surface, not a status readout, and every screen must render the pair
 * identically (Station 1 acceptance: "Required vs optional unmistakable").
 */
export function RequirementChip({ required, className }: { required: boolean; className?: string }) {
  return <StatusChip status={required ? "required" : "optional"} className={className} />;
}
