"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export interface TabItem {
  id: string;
  label: React.ReactNode;
}

export interface TabsProps extends RegisterProps {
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
  sizeRegister,
  className,
  "aria-label": ariaLabel,
}: TabsProps) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const direction =
      getComputedStyle(e.currentTarget).direction ||
      e.currentTarget.closest("[dir]")?.getAttribute("dir");
    const step = (e.key === "ArrowRight" ? 1 : -1) * (direction === "rtl" ? -1 : 1);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : (index + step + items.length) % items.length;
    onValueChange(items[next].id);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-variant={variant}
      data-primitive-register={sizeRegister}
      className={cn(styles.tabs, className)}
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
            data-primitive="Tabs"
            data-primitive-register={sizeRegister}
            className={cn(styles.primitive, styles.control, styles.tab)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
