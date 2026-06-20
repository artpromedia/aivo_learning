"use client";

import * as React from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/cn";

export function PinDots({
  filled,
  count = 4,
  shake,
}: {
  filled: number;
  count?: number;
  shake?: boolean;
}) {
  return (
    <div
      className={cn("mb-[18px] flex justify-center gap-3.5", shake && "animate-shake")}
      aria-hidden
    >
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "size-[18px] rounded-full transition-all",
            i < filled ? "scale-105 bg-primary" : "border-2 border-[#D8D0EA] bg-white",
          )}
        />
      ))}
    </div>
  );
}

export function PinKeypad({
  onPress,
  onDelete,
  disabled,
}: {
  onPress: (d: string) => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const key =
    "grid h-16 place-items-center rounded-[18px] bg-card font-heading text-[26px] font-semibold text-ink shadow-card hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
  return (
    <div className="mx-auto grid max-w-[300px] grid-cols-3 gap-3.5">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
        <button key={n} type="button" disabled={disabled} className={key} onClick={() => onPress(n)}>
          {n}
        </button>
      ))}
      <span aria-hidden />
      <button type="button" disabled={disabled} className={key} onClick={() => onPress("0")}>
        0
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-label="Delete"
        className="grid h-16 place-items-center rounded-[18px] bg-surface text-muted shadow-card hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        onClick={onDelete}
      >
        <Delete className="size-6" aria-hidden />
      </button>
    </div>
  );
}
