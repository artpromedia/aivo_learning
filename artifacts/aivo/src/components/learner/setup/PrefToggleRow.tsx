"use client";

/**
 * One preference row: a real switch, with its state in words (design handoff
 * D4, board 3a section 2).
 *
 * The contract this component keeps:
 *
 *  · IT IS A SWITCH, NOT A PAINTED DIV. `role="switch"` with `aria-checked`
 *    on a real <button>, so it is in the tab order, operable with Space and
 *    Enter, and announced with its state by every screen reader.
 *  · STATE IS NEVER COLOUR ALONE. "On" or "Off" is rendered as text beside
 *    the track. A learner who cannot tell the violet track from the grey one
 *    reads the answer.
 *  · A ROW AN ADULT SET STAYS OPERABLE. It is not disabled and not hidden:
 *    turning it ON is always allowed, and asking about turning it off is a
 *    real affordance elsewhere on the page. Disabling it would hide a control
 *    the learner is allowed to use, and would hide the reason too.
 *  · A QUEUED WRITE SAYS "WAITING", NEVER "SAVED". The pending line is the
 *    honest name for a change that is on the device and not yet on the
 *    server.
 *
 * Motion is a knob translation only, emitted inside a no-preference media
 * query (Tailwind's `motion-safe:`) and timed from the --dur-* tokens.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";

export interface PrefToggleRowProps {
  /** Decorative glyph. The label always carries the meaning. */
  icon: LearnerUiIconName;
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** A write for this row is in flight. */
  busy?: boolean;
  /** The change is queued on this device and not yet on the server. */
  pending?: boolean;
  /** The server refused a switch-off here: an adult turned this support on. */
  adultSet?: boolean;
  /** Minimum row height from the resolved density, never below the board's 52px. */
  hitTarget?: number;
  testId?: string;
}

export function PrefToggleRow({
  icon,
  label,
  sub,
  checked,
  onChange,
  busy = false,
  pending = false,
  adultSet = false,
  hitTarget = 52,
  testId,
}: PrefToggleRowProps) {
  const t = useTranslations("learner.setup.prefs");
  const labelId = React.useId();
  const subId = React.useId();
  const noteId = React.useId();

  const notes: string[] = [];
  if (pending) notes.push(t("pending"));
  if (adultSet) notes.push(t("adultSet"));

  const describedBy = [sub ? subId : null, notes.length > 0 ? noteId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      data-testid={testId}
      className="flex items-center gap-3 rounded-lg border border-slate-100 px-3.5 py-1.5"
      style={{ minHeight: Math.max(52, hitTarget) }}
    >
      <span aria-hidden className="text-lg">
        <LearnerUiIcon name={icon} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <span id={labelId} className="block text-sm font-extrabold text-ink">
          {label}
        </span>
        {sub ? (
          // text-muted, not text-muted-faint: the faint tone (--fg-4) is
          // 3.63:1 on this white row, under the 4.5:1 AA floor at this size.
          <span id={subId} className="block text-xs font-bold text-muted">
            {sub}
          </span>
        ) : null}
        {notes.length > 0 ? (
          <span id={noteId} className="block text-xs font-extrabold text-amber-800">
            {notes.join(" · ")}
          </span>
        ) : null}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={describedBy || undefined}
        aria-busy={busy || undefined}
        onClick={() => onChange(!checked)}
        className="flex shrink-0 items-center gap-2 rounded-pill px-1 py-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
      >
        <span className="text-xs font-extrabold text-muted">
          {checked ? t("on") : t("off")}
        </span>
        <span
          aria-hidden
          className={`relative block h-[26px] w-[46px] rounded-full motion-safe:transition-colors ${
            checked ? "bg-primary" : "bg-slate-300"
          }`}
          style={{ transitionDuration: "var(--dur-fast)" }}
        >
          <span
            className="absolute top-[3px] block size-5 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.3)] motion-safe:transition-transform"
            style={{
              left: 3,
              transform: checked ? "translateX(20px)" : "translateX(0)",
              transitionDuration: "var(--dur-fast)",
            }}
          />
        </span>
      </button>
    </div>
  );
}
