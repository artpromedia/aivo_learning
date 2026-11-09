"use client";

/**
 * BandSupportRail — the band host's help surface: the hint cards the
 * ladder has revealed, the feedback banner (🌱 keep going / 🤝 together /
 * ⭐ you got it), and the single "I'm stuck" button that walks
 * hint → another → encouragement (design package
 * `Band Activities 6-12.dc.html`, hintRows / fb / stuck).
 *
 * One polite live region carries every arrival, the way StageScene keeps
 * one coach line: help and verdicts are announced once, in order.
 */
import * as React from "react";
import { Handshake, Heart, Leaf, Lightbulb, RefreshCw, Star, WifiOff, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { BandFeedbackTone, BandHelpRung, BandIconName, SupportLadder } from "./useSupportLadder";

const BAND_ICON: Record<BandIconName, LucideIcon> = {
  lightbulb: Lightbulb,
  refresh: RefreshCw,
  heart: Heart,
  leaf: Leaf,
  handshake: Handshake,
  star: Star,
  wifiOff: WifiOff,
};

function BandIcon({ name, className }: { name: BandIconName; className: string }) {
  const Icon = BAND_ICON[name];
  return <Icon aria-hidden="true" className={className} />;
}

const CARD_SKIN: Record<BandHelpRung, { background: string; borderColor: string }> = {
  hint: { background: "#FFFBEB", borderColor: "#FDE68A" },
  another: { background: "#EEF2FF", borderColor: "#C7D2FE" },
  encourage: { background: "#F5F3FF", borderColor: "#DDD6FE" },
};

const CARD_LABEL: Record<BandHelpRung, string> = {
  hint: "hintLabel",
  another: "anotherLabel",
  encourage: "encourageLabel",
};

const TONE_SKIN: Record<BandFeedbackTone, { background: string; borderColor: string; color: string }> = {
  miss: { background: "#FFF7ED", borderColor: "#FED7AA", color: "#9A3412" },
  support: { background: "#EEF2FF", borderColor: "#C7D2FE", color: "#4338CA" },
  win: { background: "#ECFDF5", borderColor: "#A7F3D0", color: "#047857" },
  unverified: { background: "#F8FAFC", borderColor: "#CBD5E1", color: "#334155" },
};

const TONE_LABEL: Record<BandFeedbackTone, string> = {
  miss: "missLabel",
  support: "supportLabel",
  win: "winLabel",
  unverified: "unverifiedLabel",
};

export interface BandSupportRailProps {
  ladder: SupportLadder;
  tutor: TutorShellIdentity;
  /**
   * D01 §1 (fix 4): the host's connectivity. An ONLINE loss makes the
   * rail's "Send it again" THE retry control for the retryable sync
   * failure (the host card renders nothing for a scene-owned loss), so
   * focus lands on it once per loss; offline the reconnect resends by
   * itself and focus stays where the learner left it.
   */
  online?: boolean;
}

export function BandSupportRail({ ladder, tutor, online }: BandSupportRailProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const feedback = ladder.feedback;
  const retryRef = React.useRef<HTMLButtonElement | null>(null);
  // Fix 4 (verify-3 F3): once per lost response, while online and with a
  // resend on offer, the retry is the next thing the learner reaches — the
  // same focus rule the host card follows for the failures it owns. The
  // banner stays in the rail's one polite live region (one announcement
  // per arrival; the focus move is what makes the recovery reachable).
  const unverifiedSeq = ladder.unverifiedSeq;
  React.useEffect(() => {
    if (!unverifiedSeq || online !== true) return;
    const retry = retryRef.current;
    if (!retry || retry.disabled) return;
    retry.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unverifiedSeq]);

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {ladder.cards.map((card, i) => (
          <div
            key={`${card.rung}-${i}`}
            className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5"
            style={CARD_SKIN[card.rung]}
          >
            <span aria-hidden className="text-base leading-6">
              <BandIcon name={card.icon} className="size-4" />
            </span>
            <p className="text-sm font-bold leading-relaxed text-slate-700">
              <span className="sr-only">{t(CARD_LABEL[card.rung])}: </span>
              {card.text}
            </p>
          </div>
        ))}
        {feedback && (
          <div
            className="flex items-center gap-3 rounded-lg border px-4 py-3.5"
            style={TONE_SKIN[feedback.tone]}
          >
            <span aria-hidden className="text-2xl leading-7 motion-safe:animate-pop-in">
              <BandIcon name={feedback.icon} className="size-6" />
            </span>
            <p className="flex-1 text-base font-extrabold leading-relaxed" style={{ color: TONE_SKIN[feedback.tone].color }}>
              <span className="sr-only">{t(TONE_LABEL[feedback.tone])}: </span>
              {feedback.message}
              {feedback.tone === "support" && feedback.revealed ? (
                // Solve-together: the SERVER's revealed answer, never a local one.
                <span className="mt-1 block text-sm font-bold" data-testid="band-revealed-answer">
                  {tStage("revealedAnswer", { value: feedback.revealed })}
                </span>
              ) : null}
            </p>
            {feedback.tone === "unverified" && feedback.retry && (
              <button
                ref={retryRef}
                type="button"
                onClick={feedback.retry}
                disabled={ladder.pending}
                data-testid="band-retry-send"
                className={cn(
                  // ≥44px hit target (handoff §1 "Retryable sync failure"); wraps under a long translation.
                  "min-h-11 min-w-11 shrink-0 whitespace-normal rounded-pill px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50",
                  FOCUS_RING,
                )}
                style={{ background: tutor.color, ...ringStyle(tutor.color) }}
              >
                {t("retrySend")}
              </button>
            )}
          </div>
        )}
        {ladder.pending && !feedback && (
          <p role="status" aria-live="polite" className="text-sm font-bold text-slate-500">
            {t("checking")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={ladder.resolved}
          onClick={ladder.stuck}
          className={cn(
            "h-12 rounded-pill px-5 text-sm font-extrabold disabled:opacity-50",
            FOCUS_RING,
          )}
          style={{ ...ringStyle(tutor.color), background: tutor.tint, color: tutor.color }}
        >
          <LearnerUiIcon name="lightbulb" className="mr-1 inline size-4 align-text-bottom" />
          {t("imStuck")}
        </button>
      </div>
    </div>
  );
}
