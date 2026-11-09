"use client";

/**
 * One recognised thing (design handoff D6, boards 3d and 3e).
 *
 * The same server row in three registers. Nothing about the DATA changes
 * between them, only how it is drawn and how it is worded:
 *
 *   card    boards 3d, the Pre-K-2 and 3-5 registers. A tinted round mark and
 *           a plain-language label ("Kept trying").
 *   hybrid  the 6-8 register (HANDOFF section 2: 1a chrome at 1b density).
 *           The card, plus the date, no mascot voice.
 *   row     board 3e, the 9-12 register. A coloured dot, the adult word for
 *           the same thing ("Persistence"), the evidence and the date.
 *
 * TWO HONESTY RULES LIVE HERE.
 *
 *  1. THE DETAIL LINE COMES FROM THE SERVER'S EVIDENCE KEY OR IT DOES NOT
 *     COME. `evidenceKey` is a closed machine key naming the row a win was
 *     derived from. A key this build has no words for renders NO detail line
 *     at all, because a plausible sentence under a real win is still a
 *     sentence nobody earned. Adding a key to the service means adding it to
 *     {@link KNOWN_EVIDENCE_KEYS} and to the message catalog.
 *  2. A NULL TIMESTAMP RENDERS NO DATE. Not "recently", not today's date.
 *
 * There is no count, no total, no rank and no comparison anywhere in this
 * component, and there is nothing here that can go down.
 */

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import type { RecognitionKind, RecognitionWin } from "@/lib/api/learner-recognition";

/** How a band draws a win. */
export type WinCardVariant = "card" | "hybrid" | "row";

export interface RecognitionKindStyle {
  /** Decorative mark. The label always carries the meaning (never emoji-only). */
  icon: LearnerUiIconName;
  /** Tinted disc behind the mark on a card. */
  tint: string;
  /** The 3e list dot. Colour is never the only carrier: the label is right beside it. */
  dot: string;
}

/**
 * Per-kind presentation.
 *
 * The tints and dots are the board's own values expressed through the
 * palette the rest of the learner surface already uses, plus the
 * `--learner-floor-*` token for support use (the same green that marks the
 * support floor on board 3a, which is exactly what that win is about). No new
 * colour is introduced anywhere for this surface.
 */
export const RECOGNITION_KIND_STYLE: Readonly<Record<RecognitionKind, RecognitionKindStyle>> = {
  effort: { icon: "activity", tint: "bg-orange-100", dot: "bg-orange-500" },
  revision: { icon: "pencil", tint: "bg-sky-100", dot: "bg-sky-500" },
  self_advocacy: { icon: "hand", tint: "bg-violet-100", dot: "bg-violet-600" },
  support_use: { icon: "handshake", tint: "bg-[var(--learner-floor-bg)]", dot: "bg-teal-500" },
  persistence: { icon: "repeat", tint: "bg-rose-100", dot: "bg-amber-500" },
  independence: { icon: "sparkles", tint: "bg-amber-100", dot: "bg-amber-400" },
  mastery: { icon: "award", tint: "bg-emerald-100", dot: "bg-emerald-500" },
  personal_goal: { icon: "target", tint: "bg-pink-100", dot: "bg-cyan-500" },
};

/**
 * Evidence keys this build has words for (family-svc BADGE_WIN_MAP and
 * MILESTONE_WIN_MAP). Anything else renders as the kind alone.
 */
export const KNOWN_EVIDENCE_KEYS: readonly string[] = [
  "badge_first_lesson",
  "badge_lessons_10",
  "badge_lessons_25",
  "milestone_lesson_completed",
];

/** A timestamp only becomes a date when it is one. */
export function winDate(at: string | null): Date | null {
  if (!at) return null;
  const parsed = new Date(at);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface WinCardProps {
  win: RecognitionWin;
  variant: WinCardVariant;
}

export function WinCard({ win, variant }: WinCardProps) {
  const t = useTranslations("learner.recognition");
  const format = useFormatter();
  const style = RECOGNITION_KIND_STYLE[win.kind];

  // The 9-12 register uses the adult word for the same kind; the younger
  // registers use the plain-language one. Same row, same evidence.
  const label = variant === "row" ? t(`kindPlain.${win.kind}` as never) : t(`kind.${win.kind}` as never);
  const detail = KNOWN_EVIDENCE_KEYS.includes(win.evidenceKey)
    ? t(`evidence.${win.evidenceKey}` as never)
    : null;
  const date = winDate(win.at);
  const dateText = date ? format.dateTime(date, { dateStyle: "medium" }) : null;

  if (variant === "row") {
    return (
      <li className="flex items-center gap-3 rounded-lg border border-subtle bg-white px-4 py-3">
        <span className={cn("size-2 shrink-0 rounded-full", style.dot)} aria-hidden />
        <span className="text-sm font-extrabold text-ink">{label}</span>
        {detail && (
          <>
            <span className="text-muted-faint" aria-hidden>
              ·
            </span>
            <span className="text-sm font-semibold text-muted">{detail}</span>
          </>
        )}
        {date && dateText && (
          <time className="ml-auto shrink-0 text-xs font-semibold text-muted-faint" dateTime={win.at ?? undefined}>
            {dateText}
          </time>
        )}
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-subtle bg-white p-4 text-center">
      <span
        className={cn("mx-auto mb-2 grid size-11 place-items-center rounded-full text-xl", style.tint)}
        aria-hidden
      >
        <LearnerUiIcon name={style.icon} className="size-8" />
      </span>
      <span className="block text-sm font-extrabold leading-snug text-ink">{label}</span>
      {detail && <span className="mt-0.5 block text-xs font-semibold leading-snug text-muted">{detail}</span>}
      {variant === "hybrid" && date && dateText && (
        <time className="mt-1 block text-xs font-semibold text-muted-faint" dateTime={win.at ?? undefined}>
          {dateText}
        </time>
      )}
    </li>
  );
}
