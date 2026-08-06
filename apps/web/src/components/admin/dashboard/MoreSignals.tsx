"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

/**
 * The collapsed secondary-signals band (SPEC §8): everything that is real
 * but not decision-first lives here, closed by default, zero-JS disclosure.
 */
export function MoreSignals({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="mt-5 rounded-[18px] border border-default bg-card shadow-card">
      <summary className="flex cursor-pointer items-center gap-2 rounded-[18px] px-5 py-4 font-heading text-base font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform [details[open]>summary>&]:rotate-180 motion-reduce:transition-none" aria-hidden />
        {summary}
      </summary>
      <div className="space-y-5 px-5 pb-5">{children}</div>
    </details>
  );
}
