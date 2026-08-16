import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Brand lockup above the auth card (design contract §4): the aivo-logo-* PNG
 * at 58px. `variant` picks the mark for the surface behind it.
 */
export function BrandHeader({
  variant = "purple",
  alt = "Aivo Learning",
  className,
}: {
  variant?: "purple" | "white";
  /** Localized alt text (pages pass the translated app name). */
  alt?: string;
  className?: string;
}) {
  const src = variant === "white" ? "/assets/aivo-logo-white.png" : "/assets/aivo-logo-purple.png";
  return (
    <div className={cn("mb-6 flex justify-center", className)}>
      <img src={src} alt={alt} className="h-[58px] w-auto" />
    </div>
  );
}
