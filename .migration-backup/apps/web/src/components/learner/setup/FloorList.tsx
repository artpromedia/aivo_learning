"use client";

/**
 * "Always here": the support floor, as chips (design handoff D4, board 3a
 * section 1).
 *
 * The list is the SHARED SUPPORT_FLOOR constant, the same one the lesson
 * tray renders from, re-exported through the presentation contract. It is
 * never re-typed here: a floor that could be listed twice could disagree
 * with itself, and the whole point of the floor is that it is the same
 * everywhere the learner goes.
 *
 * These chips are not controls. There is no switch, no aria-disabled button
 * and nothing to press, because there is nothing to decide: the supports are
 * on, they stay on, and the chip beside the heading says so in words. Every
 * chip carries its label as text, so an emoji never has to carry the meaning
 * for a screen reader or for a learner who does not read that glyph.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { FLOOR_CHIP, FLOOR_IDS } from "./catalog";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

export interface FloorListProps {
  /** Minimum chip height from the resolved density, never below the board's 44px. */
  hitTarget?: number;
  headingId: string;
}

export function FloorList({ hitTarget = 44, headingId }: FloorListProps) {
  const t = useTranslations("learner.setup");
  const minHeight = Math.max(44, hitTarget);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="setup-floor"
      className="rounded-lg border border-slate-100 bg-white p-5 sm:p-[22px]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("floor.title")}
        </h2>
        <span
          className="rounded-pill px-2.5 py-1 text-xs font-extrabold"
          style={{
            background: "var(--learner-floor-bg, #ECFDF5)",
            color: "var(--learner-floor-fg, #065F46)",
          }}
        >
          {t("floor.chip")}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-muted">{t("floor.body")}</p>

      <ul className="mt-3 flex flex-wrap gap-2">
        {FLOOR_IDS.map((id) => {
          const chip = FLOOR_CHIP[id];
          return (
            <li key={id}>
              <span
                data-testid={`floor-chip-${id}`}
                className="inline-flex items-center gap-[7px] rounded-pill px-[15px] text-sm font-extrabold"
                style={{
                  minHeight,
                  border: "1.5px solid var(--learner-floor-border, #A7F3D0)",
                  background: "var(--learner-floor-bg, #ECFDF5)",
                  color: "var(--learner-floor-fg, #065F46)",
                }}
              >
                <LearnerUiIcon name={chip.icon} className="size-4" />
                {t(`floor.items.${chip.key}` as never)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
