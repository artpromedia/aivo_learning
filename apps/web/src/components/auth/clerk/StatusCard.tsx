"use client";

import * as React from "react";
import { Button } from "@/components/primitives/Button";
import { FocusHeading } from "./FocusHeading";

/**
 * Lifecycle/status interstitial (design contract §4, screen K + X.failed):
 * icon chip, focused h1, body copy, primary action, optional secondary.
 *
 * `announce` (C13) makes the card itself a live region so its arrival is
 * spoken once: "assertive" (role=alert) for failure/terminal cards,
 * "polite" (role=status) for informational waits — per the 06 screen table.
 */
export function StatusCard({
  icon,
  title,
  body,
  primary,
  secondary,
  tone = "info",
  announce,
  primaryRef,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
  primary?: { label: string; onPress: () => void; loading?: boolean };
  secondary?: { label: string; onPress: () => void };
  tone?: "info" | "warn" | "error";
  announce?: "assertive" | "polite";
  /**
   * Captures the rendered primary <button> for callers that restore focus
   * after a re-entry (retry-focus rule C12). The Button primitive doesn't
   * forward refs, so the wrapper resolves the element itself.
   */
  primaryRef?: React.RefObject<HTMLButtonElement | null>;
  children?: React.ReactNode;
}) {
  const chip =
    tone === "error"
      ? "bg-red-50 text-red-600"
      : tone === "warn"
        ? "bg-amber-50 text-amber-600"
        : "bg-primary/10 text-primary";
  return (
    <div
      className="text-center"
      {...(announce
        ? { role: announce === "assertive" ? "alert" : "status", "aria-live": announce }
        : {})}
    >
      <div className={`mx-auto mb-5 grid size-16 place-items-center rounded-input ${chip}`} aria-hidden>
        {icon}
      </div>
      <FocusHeading className="font-heading text-2xl font-bold text-ink sm:text-3xl">
        {title}
      </FocusHeading>
      <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>
      {children}
      <div className="mt-6 flex flex-col gap-3">
        {primary && (
          <span
            className="contents"
            ref={(node) => {
              if (primaryRef) primaryRef.current = node?.querySelector("button") ?? null;
            }}
          >
            <Button
              type="button"
              size="lg"
              shape="rounded"
              fullWidth
              loading={primary.loading}
              onClick={primary.onPress}
            >
              {primary.label}
            </Button>
          </span>
        )}
        {secondary && (
          <Button type="button" variant="ghost" size="lg" shape="rounded" fullWidth onClick={secondary.onPress}>
            {secondary.label}
          </Button>
        )}
      </div>
    </div>
  );
}
