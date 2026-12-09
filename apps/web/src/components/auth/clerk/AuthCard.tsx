import * as React from "react";
import { cn } from "@/lib/cn";

/** The shared width and focus rules also apply outside the auth route group. */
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
        "aivo-access aivo-access-card mx-auto w-full",
        className,
      )}
    >
      {children}
    </div>
  );
}
