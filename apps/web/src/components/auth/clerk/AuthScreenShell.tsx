import * as React from "react";
import { BrandHeader } from "./BrandHeader";
import { AuthCard } from "./AuthCard";

/**
 * Standard single-card Clerk auth screen: brand lockup over the 440px card.
 * Server-safe (no hooks) so pages can compose it directly.
 */
export function AuthScreenShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[440px]">
      <BrandHeader />
      <AuthCard>{children}</AuthCard>
    </div>
  );
}
