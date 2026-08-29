"use client";

/**
 * W2 §4.7 consolidated Support control (Aivo redesign): ONE 🛟 Support FAB
 * opens a right panel (≥1024px) or bottom sheet (below) carrying every
 * support in the prototype's fixed order: read aloud · show me differently
 * · hint · scratchpad · ask tutor · take a break · AAC & input · save &
 * exit. Nothing is ever filtered out (rule 6): the shared presentation
 * contract (lessonShellPresentation) decides how each item is DRAWN, never
 * whether it exists.
 *
 * The hint box inside the tray is the shared HintLadder primitive fed by the
 * SERVER's revealed hints for this step (view.revealedHints); the final rung
 * opens the real tutor chat to review the attempt, never an answer.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { HintLadder } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import type { LessonShellPresentation } from "@/components/home/contract";
import { FOCUS_RING } from "./identity";

export interface SupportTrayProps {
  tutor: TutorShellIdentity;
  presentation: LessonShellPresentation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Wide = right panel; narrow = bottom sheet (W2 §4.7). */
  wide: boolean;
  /** Server-revealed hints for the current step (view.revealedHints). */
  revealedHints: string[];
  hintsTotal: number;
  onReadAloud: () => void;
  onAnotherWay: () => void;
  onHint: () => void;
  onScratchpad?: () => void;
  onAskTutor: () => void;
  onBreak: () => void;
  onAacInput: () => void;
  onSaveExit: () => void;
}

interface TrayItem {
  id: string;
  emoji: string;
  label: string;
  sub: string;
  onPress: () => void;
}

export function SupportTray({
  tutor,
  presentation,
  open,
  onOpenChange,
  wide,
  revealedHints,
  hintsTotal,
  onReadAloud,
  onAnotherWay,
  onHint,
  onScratchpad,
  onAskTutor,
  onBreak,
  onAacInput,
  onSaveExit,
}: SupportTrayProps) {
  const t = useTranslations("learner.lesson.support");

  const all: TrayItem[] = [
    { id: "read_aloud", emoji: "🔊", label: t("readAloud"), sub: t("readAloudSub"), onPress: onReadAloud },
    { id: "show_differently", emoji: "🔁", label: t("showDifferently"), sub: t("showDifferentlySub"), onPress: onAnotherWay },
    { id: "hint", emoji: "💡", label: t("hint"), sub: t("hintSub"), onPress: onHint },
    ...(onScratchpad
      ? [{ id: "scratchpad", emoji: "✏️", label: t("scratchpad"), sub: t("scratchpadSub"), onPress: onScratchpad }]
      : []),
    { id: "ask_tutor", emoji: "💬", label: t("askTutor", { tutor: tutor.name }), sub: t("askTutorSub"), onPress: onAskTutor },
    { id: "break", emoji: "🫧", label: t("takeBreak"), sub: t("takeBreakSub"), onPress: onBreak },
    { id: "aac_input", emoji: "🅰️", label: t("aacInput"), sub: t("aacInputSub"), onPress: onAacInput },
    { id: "save_exit", emoji: "💾", label: t("saveExit"), sub: t("saveExitSub"), onPress: onSaveExit },
  ];
  // Rule 6: a support is re-presented, never removed. Nothing is filtered
  // out of the tray for any profile or mode; the presentation contract only
  // decides HOW each item is drawn (presentation.supportRepresentation).
  const items = all;
  const compact = presentation.compactSupportLabels;
  const compactLabel = (label: string) => label.split(/\s+/)[0] ?? label;

  const hintCount = revealedHints.length;
  const hintBox =
    hintCount > 0 ? (
      <HintLadder
        rung={Math.min(hintCount, hintsTotal || hintCount)}
        totalRungs={hintsTotal || hintCount}
        headerLabel={t("hintHeader", { n: Math.min(hintCount, hintsTotal || hintCount), total: hintsTotal || hintCount })}
        hintText={revealedHints[hintCount - 1] ?? ""}
        nextLabel={t("nextHint")}
        finalLabel={t("reviewWithTutor", { tutor: tutor.name })}
        onNext={onHint}
        onFinal={onAskTutor}
      />
    ) : null;

  // The FAB is a disclosure toggle and stays MOUNTED while the surface is
  // open (aria-expanded flips true; activating it again closes). Unmounting
  // the trigger orphans screen-reader focus and breaks the expanded
  // announcement. While open it tucks under the panel on wide widths, so the
  // panel's own close button is the visible way out there.
  const fab = (
    <button
      type="button"
      onClick={() => onOpenChange(!open)}
      aria-label={open ? t("closeAria") : t("openAria")}
      aria-expanded={open}
      className={cn(
        "fixed bottom-4 right-4 inline-flex min-h-14 items-center gap-2 rounded-pill px-5 text-[14px] font-extrabold text-white shadow-[0_10px_26px_rgba(26,26,46,0.35)] transition-transform hover:-translate-y-0.5",
        open ? "z-30" : "z-40",
        FOCUS_RING,
      )}
      style={{ background: "var(--learner-warm-toast-bg, #1A1A2E)" }}
    >
      <span aria-hidden>🛟</span> {t("label")}
    </button>
  );

  if (!open) return fab;

  const list = (
    <div className={cn(wide ? "flex flex-col gap-2" : "grid grid-cols-2 gap-2")}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onPress}
          className={cn(
            "rounded-[14px] bg-white px-3 py-2 text-left hover:border-[#C4B5FD] hover:bg-[#FBFAFF]",
            wide ? "flex min-h-[52px] items-center gap-2.5" : "flex min-h-[72px] flex-col items-center justify-center gap-1 text-center",
            FOCUS_RING,
          )}
          style={{ border: "1.5px solid var(--learner-warm-card-border, #EFE8DF)" }}
        >
          <span aria-hidden className={wide ? "text-[19px]" : "text-[22px]"}>{item.emoji}</span>
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-bold text-ink">
              {compact ? compactLabel(item.label) : item.label}
            </span>
            {!compact && (
              <span className="block truncate text-[11.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                {item.sub}
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  );

  if (wide) {
    return (
      <>
        {fab}
        <aside
        aria-label={t("label")}
        className="fixed bottom-0 right-0 top-0 z-40 flex w-[252px] flex-col gap-3 overflow-y-auto bg-white p-3"
        style={{ borderLeft: "1px solid var(--learner-warm-divider, #EDE7DF)" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
            {t("label")}
          </span>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("closeAria")}
            className={cn("grid size-9 place-items-center rounded-full hover:bg-surface", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {list}
        {hintBox}
      </aside>
      </>
    );
  }

  return (
    <>
    {fab}
    <div
      role="dialog"
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70%] overflow-y-auto rounded-t-[22px] bg-white p-4 shadow-[0_-12px_40px_rgba(26,26,46,0.25)]"
    >
      <div className="mx-auto mb-3 h-[5px] w-11 rounded-pill" style={{ background: "var(--learner-warm-control-border, #E4DCD2)" }} aria-hidden />
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
          {t("label")}
        </span>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label={t("closeAria")}
          className={cn("grid size-10 place-items-center rounded-full hover:bg-surface", FOCUS_RING)}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {list}
      {hintBox && <div className="mt-3">{hintBox}</div>}
    </div>
    </>
  );
}
