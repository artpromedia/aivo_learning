"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export type ContextTint = "violet" | "teal" | "amber" | "sky";

const tintStyles: Record<ContextTint, { row: string; avatar: string }> = {
  violet: { row: "border-violet-200 bg-violet-50 hover:border-violet-300", avatar: "bg-primary text-white" },
  teal: { row: "border-teal-200 bg-teal-50 hover:border-teal-300", avatar: "bg-teal-600 text-white" },
  amber: { row: "border-amber-200 bg-amber-50 hover:border-amber-300", avatar: "bg-amber-500 text-white" },
  sky: { row: "border-sky-200 bg-sky-50 hover:border-sky-300", avatar: "bg-sky-600 text-white" },
};

/**
 * Role/learner/school chooser row (design contract §4): 72px min height,
 * initial avatar, name + sub line, chevron affordance.
 */
export function ContextOption({
  initial,
  name,
  sub,
  tint = "violet",
  onPress,
}: {
  initial: string;
  name: string;
  sub?: string;
  tint?: ContextTint;
  onPress: () => void;
}) {
  const styles = tintStyles[tint];
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        "aivo-access-choice flex min-h-[72px] w-full items-center gap-3.5 rounded-input border-[1.5px] px-4 py-3 text-start motion-safe:transition-colors",
        styles.row,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full font-heading text-lg font-bold",
          styles.avatar,
        )}
      >
        {initial.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-heading text-lg font-bold text-ink">{name}</span>
        {sub && <span className="block break-words text-sm text-muted">{sub}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted rtl:rotate-180" aria-hidden />
    </button>
  );
}
