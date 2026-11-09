import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Auth card (design contract §4): 440px max, token radius (`rounded-card` →
 * --radius-3xl ≈ 28px), purple-tinted `shadow-auth`. Pure layout — no strings.
 */
export function AuthCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[440px] rounded-card border border-white bg-card p-7 shadow-auth sm:p-9",
        className,
      )}
    >
      {children}
    </div>
  );
}
