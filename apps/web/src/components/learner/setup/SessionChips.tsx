"use client";

/**
 * "Just for today": session-only choices (design handoff D4, board 3a
 * section 3).
 *
 * Four chips, each a real preference field, each ADDITIVE. Choosing one turns
 * a support on for this session; un-choosing it removes the override so the
 * learner's stored setup shows through again. A chip can never write `false`
 * over a support, so this layer is structurally incapable of removing one
 * (see ./sessionPrefs).
 *
 * The chips are toggle buttons with `aria-pressed`, not switches: a switch
 * says "this setting is on", and these say "I picked this for now". The
 * heading chip promises the choices reset tonight, and sessionPrefs enforces
 * that promise on read rather than trusting anyone to remember.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import {
  SESSION_CHOICE_FIELDS,
  type SessionChoiceField,
  type SessionPrefs,
} from "./sessionPrefs";

/** The label is always rendered as text beside its decorative icon. */
const CHIP_ICON: Readonly<Record<SessionChoiceField, LearnerUiIconName>> = {
  quietCelebration: "volumeOff",
  reducedMotion: "activity",
  extraWaitTime: "timer",
  aacEnabled: "hand",
};

export interface SessionChipsProps {
  prefs: SessionPrefs;
  onToggle: (field: SessionChoiceField, next: boolean) => void;
  /** Minimum chip height from the resolved density, never below the board's 48px. */
  hitTarget?: number;
  headingId: string;
}

export function SessionChips({ prefs, onToggle, hitTarget = 48, headingId }: SessionChipsProps) {
  const t = useTranslations("learner.setup");
  const minHeight = Math.max(48, hitTarget);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="setup-session"
      className="rounded-lg border border-[#F1F5F9] bg-white p-5 sm:p-[22px]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("session.title")}
        </h2>
        <span className="rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-800">
          {t("session.chip")}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-muted">{t("session.body")}</p>

      <ul className="mt-3 flex flex-wrap gap-2">
        {SESSION_CHOICE_FIELDS.map((field) => {
          const on = prefs[field] === true;
          return (
            <li key={field}>
              <button
                type="button"
                aria-pressed={on}
                data-testid={`session-chip-${field}`}
                onClick={() => onToggle(field, !on)}
                className={`inline-flex items-center gap-[7px] rounded-lg px-4 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 ${
                  on
                    ? "border-2 border-primary bg-violet-50 text-primary-dark"
                    : "border-[1.5px] border-subtle bg-white text-ink hover:bg-surface"
                }`}
                style={{ minHeight }}
              >
                <LearnerUiIcon name={CHIP_ICON[field]} className="size-4" />
                <span>{t(`session.items.${field}` as never)}</span>
                {/* State in words, never the border colour alone. */}
                <span className="text-xs font-bold text-muted">
                  {on ? t("session.onState") : t("session.offState")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
