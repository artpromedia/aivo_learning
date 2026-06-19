import * as React from "react";
import { Globe } from "lucide-react";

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
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-8 w-auto" />
          <div className="ml-auto flex items-center gap-2">
            {right}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-pill border border-default bg-card px-3 py-1.5 text-xs font-extrabold text-muted-strong hover:bg-surface"
            >
              <Globe className="size-4" aria-hidden />
              EN
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1180px] px-6 py-8">{children}</main>
    </div>
  );
}
