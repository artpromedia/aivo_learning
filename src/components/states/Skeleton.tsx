import * as React from "react";
import { cn } from "@/lib/cn";

/** A single shimmering placeholder bar. Width/height via className. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-3.5", className)} aria-hidden />;
}

/**
 * Skeleton mirroring a data card (avatar + lines + stat tiles) — the
 * canonical loading shape from StateKit panel 01.
 */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn("bg-card rounded-card border border-subtle shadow-card p-6", className)}
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading…</span>
      <div className="mb-5 flex items-center gap-3.5">
        <div className="size-[52px] shrink-0 rounded-full bg-slate-100" />
        <div className="flex-1">
          <Skeleton className="mb-2 w-[55%]" />
          <Skeleton className="h-2.5 w-[35%]" />
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="h-[74px] rounded-input border border-subtle bg-surface" />
        <div className="h-[74px] rounded-input border border-subtle bg-surface" />
      </div>
      <Skeleton className="mb-2.5 w-[90%]" />
      <Skeleton className="mb-2.5 w-[80%]" />
      <Skeleton className="w-[60%]" />
    </div>
  );
}
