import * as React from "react";
import { cn } from "@/lib/cn";
import type { StateVisual } from "./tokens";

/**
 * Base state pill: glyph + text + color, always all three (never
 * color-only — 06-accessibility-localization.md). `dashed` renders a
 * dashed border for `ai_summary` (model interpretation, not a direct
 * record) per 03-agent-spec.md's provenance table.
 */
export function Pill({
  visual,
  className,
  ...rest
}: { visual: StateVisual; className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs font-extrabold leading-none",
        visual.dashed && "border-dashed",
        className,
      )}
      style={{ color: visual.text, backgroundColor: visual.bg, borderColor: `${visual.text}40` }}
      {...rest}
    >
      {visual.Icon ? (
        <visual.Icon className="size-3.5" data-icon={visual.iconName} aria-hidden="true" />
      ) : (
        <span aria-hidden="true">{visual.glyph}</span>
      )}
      <span>{visual.label}</span>
    </span>
  );
}
