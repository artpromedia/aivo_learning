import * as React from "react";
import { cn } from "@/lib/cn";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * Brand lockup above the auth card (design contract §4): the aivo-logo-* PNG
 * at 58px. `variant` picks the mark for the surface behind it.
 */
export function BrandHeader({
  variant = "purple",
  className,
}: {
  variant?: "purple" | "white";
  className?: string;
}) {
  return (
    <div className={cn("aivo-access-brand mb-6 flex justify-center", className)}>
      <AivoLogo variant={variant} className="h-[58px] w-auto" />
    </div>
  );
}
