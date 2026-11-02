"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type SocialProvider = "google" | "apple" | "microsoft";

/**
 * Provider marks drawn inline with currentColor only (the design-system CI
 * bans literal colours; the monochrome marks keep contrast in every theme).
 */
function ProviderMark({ provider }: { provider: SocialProvider }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="currentColor">
        <path d="M21.35 11.1h-9.17v2.96h5.3c-.23 1.24-.93 2.29-1.98 3l3.2 2.48c1.87-1.72 2.95-4.26 2.95-7.28 0-.7-.06-1.22-.3-1.16Z" />
        <path d="M12.18 22c2.7 0 4.96-.89 6.62-2.42l-3.2-2.48c-.89.6-2.03.95-3.42.95-2.63 0-4.86-1.77-5.65-4.16H3.22v2.56A9.99 9.99 0 0 0 12.18 22Z" />
        <path d="M6.53 13.89a6.03 6.03 0 0 1 0-3.83V7.5H3.22a10.02 10.02 0 0 0 0 8.95l3.31-2.56Z" />
        <path d="M12.18 5.95c1.47 0 2.79.5 3.83 1.5l2.85-2.85C17.13 2.98 14.88 2 12.18 2A9.99 9.99 0 0 0 3.22 7.5l3.31 2.56c.79-2.39 3.02-4.11 5.65-4.11Z" />
      </svg>
    );
  }
  if (provider === "apple") {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="currentColor">
        <path d="M16.36 12.86c.03 3.06 2.68 4.08 2.71 4.09-.02.07-.42 1.45-1.4 2.87-.84 1.23-1.72 2.45-3.1 2.48-1.36.02-1.8-.8-3.35-.8-1.55 0-2.04.78-3.32.83-1.33.05-2.35-1.33-3.2-2.55C2.96 17.28 1.62 12.7 3.4 9.6c.88-1.54 2.46-2.52 4.18-2.54 1.31-.03 2.54.88 3.35.88.8 0 2.3-1.09 3.88-.93.66.03 2.52.27 3.71 2.01-.1.06-2.22 1.3-2.16 3.84ZM13.77 5.34c.7-.85 1.18-2.04 1.05-3.22-1.01.04-2.24.68-2.97 1.53-.65.75-1.23 1.96-1.07 3.11 1.13.09 2.28-.57 2.99-1.42Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="currentColor">
      <path d="M3 3h8.5v8.5H3V3Zm9.5 0H21v8.5h-8.5V3ZM3 12.5h8.5V21H3v-8.5Zm9.5 0H21V21h-8.5v-8.5Z" />
    </svg>
  );
}

/**
 * Social sign-in button (design contract §4): 52px min height, full-width,
 * pending spinner replaces the mark — never a silent press. Label is the
 * already-translated "Continue with {provider}" string.
 */
export function ProviderButton({
  provider,
  onPress,
  loading = false,
  disabled = false,
  children,
  className,
  "data-testid": testId,
}: {
  provider: SocialProvider;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  /** Stable E2E id (spec/11) — same value as the native testID. */
  "data-testid"?: string;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled || loading}
      data-testid={testId}
      className={cn(
        "flex min-h-[52px] w-full items-center justify-center gap-3 rounded-input border-[1.5px] border-default bg-card px-4",
        "text-base font-extrabold text-ink transition-colors hover:border-primary-light hover:bg-primary/5",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    >
      {loading ? (
        <Loader2 className="size-5 animate-spin text-primary motion-reduce:hidden" aria-hidden />
      ) : (
        <ProviderMark provider={provider} />
      )}
      {children}
    </button>
  );
}
