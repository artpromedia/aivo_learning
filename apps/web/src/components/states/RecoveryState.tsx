"use client";

import * as React from "react";
import {
  Users,
  Lock,
  FileQuestion,
  Clock,
  Settings,
  WifiOff,
  Store,
  Hourglass,
  RefreshCcw,
  PackageOpen,
  ArrowUpCircle,
  CloudOff,
  GitMerge,
  ShieldQuestion,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";

/**
 * Web sibling of mobile `RecoveryCard` (ADR 0021 board 1b / design board 1j):
 * the named recovery surface for a link or fetch that cannot end on the
 * requested record. Same prop contract as mobile — `{ kind, title, body,
 * detailLine?, actions }` — and the same honesty rules: the card never fakes
 * success, never silently substitutes another record, and always offers at
 * least one way out.
 *
 * Kinds = the mobile RecoveryKind union plus the billing/recovery kinds the
 * wave-2 web surfaces render (store rails, pending purchases, reconciliation,
 * offline writes, cross-device conflicts). One taxonomy, both platforms.
 */
export type RecoveryKind =
  // mobile RecoveryCard kinds (apps/mobile/src/components/RecoveryCard.tsx)
  | "wrong-role"
  | "wrong-account"
  | "not-found"
  | "revoked"
  | "expired"
  | "unsupported"
  | "offline"
  // billing/recovery kinds (design board 1j, wave 2 web surfaces)
  | "store-unavailable"
  | "purchase-pending"
  | "reconciliation-delayed"
  | "restore-empty"
  | "app-too-old"
  | "offline-write"
  | "cross-device-conflict"
  | "verify-delay"
  // added by AIVO-DR-0021-C §06 (handoff §03) — the typed-failure taxonomy that
  // keeps a 403 distinguishable from a 404 from a 500 on every destination.
  | "forbidden"
  | "consumed"
  | "processing"
  | "conflict"
  | "rate-limited"
  | "upstream-unavailable"
  | "server-error"
  | "invalid-response"
  | "session-expired"
  | "fixture-unavailable"; // nonproduction builds only (mirrors mobile's guard)

const ICON_FOR: Record<RecoveryKind, LucideIcon> = {
  "wrong-role": Users,
  "wrong-account": Lock,
  "not-found": FileQuestion,
  revoked: Lock,
  expired: Clock,
  unsupported: Settings,
  offline: WifiOff,
  "store-unavailable": Store,
  "purchase-pending": Hourglass,
  "reconciliation-delayed": RefreshCcw,
  "restore-empty": PackageOpen,
  "app-too-old": ArrowUpCircle,
  "offline-write": CloudOff,
  "cross-device-conflict": GitMerge,
  "verify-delay": ShieldQuestion,
  forbidden: Lock,
  consumed: Clock,
  processing: Hourglass,
  conflict: GitMerge,
  "rate-limited": ShieldQuestion,
  "upstream-unavailable": CloudOff,
  "server-error": CloudOff,
  "invalid-response": Settings,
  "session-expired": Clock,
  "fixture-unavailable": PackageOpen,
};

/** Kinds whose icon chip renders in the danger wash (mirrors mobile). */
const DANGER_KINDS = new Set<RecoveryKind>(["revoked", "wrong-account"]);

/**
 * Role / live-region per kind (handoff §03.2, mirrors mobile): progress-shaped
 * states are polite `status` regions; authorization losses announce assertively;
 * everything else stays an `alert` with polite delivery.
 */
const STATUS_KINDS = new Set<RecoveryKind>(["processing", "offline", "rate-limited", "fixture-unavailable"]);
const ASSERTIVE_KINDS = new Set<RecoveryKind>(["forbidden", "revoked", "session-expired"]);

export interface RecoveryStateAction {
  label: string;
  /** Either a handler or an href — exactly one is used. */
  onPress?: () => void;
  href?: string;
  primary?: boolean;
}

export interface RecoveryStateProps {
  kind: RecoveryKind;
  title: string;
  body: string;
  /** Optional context line (e.g. the canonical link path, an order ref) — selectable, never sensitive data. */
  detailLine?: string | null;
  /**
   * Correlation id from the failed server call (x-correlation-id) — rendered in
   * the selectable detail line so support can find the trace. Never PII.
   */
  supportRef?: string | null;
  actions: RecoveryStateAction[];
  className?: string;
}

export function RecoveryState({ kind, title, body, detailLine, supportRef, actions, className }: RecoveryStateProps) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    // A11y contract (board 1b): focus lands on the heading when the card appears.
    headingRef.current?.focus();
  }, [title]);
  // Compiled out of production: a missing test seed cannot be a user-facing state.
  if (kind === "fixture-unavailable" && process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_E2E_FIXTURES) {
    return null;
  }
  const danger = DANGER_KINDS.has(kind);
  const Icon = ICON_FOR[kind];
  return (
    <div
      role={STATUS_KINDS.has(kind) ? "status" : "alert"}
      aria-live={ASSERTIVE_KINDS.has(kind) ? "assertive" : "polite"}
      data-testid={`recovery-${kind}`}
      className={cn(
        "bg-card rounded-card border border-subtle shadow-card px-8 py-10 text-center",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto mb-3.5 grid size-16 place-items-center rounded-full",
          danger ? "bg-red-50" : "bg-primary/10",
        )}
      >
        <Icon className={cn("size-[30px]", danger ? "text-error" : "text-primary")} aria-hidden />
      </div>
      <h3 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold text-ink outline-none">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>
      {detailLine ? (
        <p className="mx-auto mt-3 max-w-sm select-all truncate font-mono text-[11.5px] text-muted-faint">{detailLine}</p>
      ) : null}
      {supportRef ? (
        <p
          data-testid="recovery-support-ref"
          className="mx-auto mt-1.5 max-w-sm select-all truncate font-mono text-[11.5px] text-muted-faint"
        >
          {supportRef}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        {actions.map((a) =>
          a.href ? (
            <Button key={a.label} href={a.href} variant={a.primary ? "dark" : "ghost"} size="sm">
              {a.label}
            </Button>
          ) : (
            <Button key={a.label} variant={a.primary ? "dark" : "ghost"} size="sm" onClick={a.onPress}>
              {a.label}
            </Button>
          ),
        )}
      </div>
    </div>
  );
}
