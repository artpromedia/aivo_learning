"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onValueChange: (id: string) => void;
  variant?: "segmented" | "underline";
  className?: string;
  "aria-label"?: string;
}

export function Tabs({
  items,
  value,
  onValueChange,
  variant = "segmented",
  className,
  "aria-label": ariaLabel,
}: TabsProps) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const next = (index + dir + items.length) % items.length;
    onValueChange(items[next].id);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        variant === "segmented"
          ? "inline-flex gap-1.5 rounded-2xl bg-slate-100 p-1.5"
          : "flex gap-1 border-b border-default",
        className,
      )}
    >
      {items.map((item, i) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onValueChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex items-center gap-2 text-sm font-extrabold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              variant === "segmented"
                ? cn(
                    "rounded-xl px-4 py-2",
                    active ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                  )
                : cn(
                    "-mb-px border-b-2 px-4 py-2.5",
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-muted hover:text-ink",
                  ),
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
