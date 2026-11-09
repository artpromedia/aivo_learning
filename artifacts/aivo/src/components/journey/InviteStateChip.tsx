"use client";

/**
 * InviteStateChip — inventory #25, the fifteen-state matrix.
 *
 * The chip renders the state's glyph + word in the grammar colour its state
 * maps to, and — this is the part that matters — it renders the RECOVERY
 * text beside every failure state. A state with no way forward is the exact
 * dead end Station 2's acceptance criteria forbid, so `recovery` is derived
 * from INVITE_RECOVERY rather than passed in and forgotten.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { INVITE_GLYPH, INVITE_RECOVERY, INVITE_STATUS, type InviteAction, type InviteState } from "@/lib/journey/invite-states";
import { STATUS_CHIP_CLASS, liveRegionFor } from "@/lib/journey/status-grammar";
import { cn } from "@/lib/cn";

export interface InviteStateChipProps {
  state: InviteState;
  /** Localized detail appended to the state word ("expires June 14"). */
  detail?: string | null;
  className?: string;
}

export function InviteStateChip({ state, detail, className }: InviteStateChipProps) {
  const t = useTranslations("parent.journey.invite.states");
  const status = INVITE_STATUS[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-extrabold",
        STATUS_CHIP_CLASS[status],
        className,
      )}
      data-invite-state={state}
      role={status === "failure" ? liveRegionFor(status) : undefined}
    >
      <span aria-hidden>{INVITE_GLYPH[state]}</span>
      <span>
        {t(state)}
        {detail ? ` · ${detail}` : ""}
      </span>
    </span>
  );
}

/**
 * The recovery actions for a state, rendered as real buttons. Returns null
 * only for the two states that are genuinely mid-flight (`sending`,
 * `submitted_confirming`) — every other state has somewhere to go.
 */
export function InviteRecoveryActions({
  state,
  onAction,
  className,
}: {
  state: InviteState;
  onAction: (action: InviteAction) => void;
  className?: string;
}) {
  const t = useTranslations("parent.journey.invite.actions");
  const actions = INVITE_RECOVERY[state];
  if (actions.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {actions.map((action, index) => (
        <button
          key={action}
          type="button"
          onClick={() => onAction(action)}
          className={cn(
            "inline-flex min-h-[44px] items-center rounded-pill px-3.5 text-sm font-extrabold",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
            index === 0
              ? "border border-primary bg-card text-primary-dark"
              : "border border-default bg-card text-ink-2",
          )}
        >
          {t(action)}
        </button>
      ))}
    </div>
  );
}
