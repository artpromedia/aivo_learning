import * as React from "react";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AivoLogo } from "@/components/brand/AivoLogo";

export interface AppShellProps {
  /** right-aligned topbar slot (switchers, bell, user menu in later steps) */
  right?: React.ReactNode;
  children: React.ReactNode;
  /** warm app canvas (default) or cool canvas for learner/onboarding surfaces */
  tone?: "warm" | "cool";
}

/**
 * The role app shell: sticky topbar + content canvas. Later steps add the
 * sidebar, learner switcher, notifications and user menu to the topbar slot.
 */
export function AppShell({ right, children, tone = "warm" }: AppShellProps) {
  return (
    <div className={tone === "warm" ? "min-h-screen bg-canvas" : "min-h-screen bg-canvas-cool"}>
      <header className="sticky top-0 z-40 border-b border-default bg-card/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1180px] items-center gap-4 px-6 py-3">
          <AivoLogo className="h-8 w-auto" />
          <div className="ml-auto flex items-center gap-2">
            {right}
            <LanguageSwitcher variant="light" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1180px] px-6 py-8">{children}</main>
    </div>
  );
}
