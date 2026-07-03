"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";

/**
 * "Why this?" transparency chip → dark-violet popover with the step's
 * learner-safe personalization rationale. Hidden by callers when absent.
 */
export function WhyThisChip({ text }: { text: string }) {
  const t = useTranslations("learner.lesson");
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  return (
    <div className="relative inline-block" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex min-h-[32px] items-center gap-1 rounded-pill border-[1.5px] border-dashed border-violet-300 bg-violet-50 px-3 py-1 text-[11.5px] font-extrabold text-violet-700 hover:bg-violet-100 focus-visible:ring-violet-400",
          FOCUS_RING,
        )}
      >
        <Sparkles className="size-3" aria-hidden /> {t("whyThis")}
      </button>
      {open && (
        <div
          id={id}
          role="note"
          className="absolute left-0 top-[calc(100%+6px)] z-20 w-64 rounded-[14px] bg-violet-950 px-3.5 py-3 text-[12.5px] font-semibold leading-relaxed text-violet-50 shadow-modal motion-safe:animate-pop-in"
        >
          {text}
        </div>
      )}
    </div>
  );
}
