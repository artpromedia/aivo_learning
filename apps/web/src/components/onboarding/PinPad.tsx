"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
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
      className={cn("mb-[18px] flex justify-center gap-3.5", shake && "ring-2 ring-primary/20 rounded-input")}
      aria-hidden
    >
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "size-[18px] rounded-full transition-colors motion-reduce:transition-none",
            i < filled ? "scale-105 bg-primary" : "border-2 border-default bg-card",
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
  const t = useTranslations("auth.profile");
  const key =
    "grid min-h-16 min-w-16 place-items-center rounded-lg bg-card font-heading text-2xl font-semibold text-ink shadow-card hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
  return (
    <div role="group" aria-label={t("padLabel")} dir="ltr" className="mx-auto grid max-w-[300px] grid-cols-3 gap-2 sm:gap-3.5">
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
        aria-label={t("deleteDigit")}
        className="grid min-h-16 min-w-16 place-items-center rounded-lg bg-surface text-muted shadow-card hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        onClick={onDelete}
      >
        <Delete className="size-6" aria-hidden />
      </button>
    </div>
  );
}
