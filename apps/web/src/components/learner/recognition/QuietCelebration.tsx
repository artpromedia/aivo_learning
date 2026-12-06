"use client";

/**
 * Quiet celebration (design handoff D6, boards 3d and 3e).
 *
 * The ONE place in the learner surface that decides how a celebration is
 * drawn, and the hook that decides whether it is one at all. Everything that
 * celebrates something (the recognition page, the lesson-complete overlay)
 * goes through here, so "quiet mode is honoured everywhere" is a property of
 * the code rather than a promise repeated in several components.
 *
 * WHAT QUIET MEANS, EXACTLY.
 *
 *  · Quiet on  -> a plain line of words. No mark, no animation, no sound, and
 *    nothing that moves. The words themselves never change meaning: a learner
 *    who turns celebrations off still learns that they finished the lesson.
 *  · Reduced motion -> the mark stays, the animation does not. This is the
 *    system-level preference and it is independent of the learner's own
 *    choice: a learner can want the confetti emoji and still need the page to
 *    hold still.
 *  · Otherwise -> exactly ONE animation, on the mark, playing once. There is
 *    no loop and no second animated element anywhere in a celebration, which
 *    is the D6 a11y rule ("at most one celebration animation per event").
 *
 * The keyframes come from the shared `pop-in` utility, applied through
 * Tailwind's `motion-safe:` variant so the rule is emitted inside a
 * `prefers-reduced-motion: no-preference` query, and the duration comes from
 * the --dur-* token scale. No sound is ever played from this file: there is no
 * audio element and no call that could produce one.
 */

import * as React from "react";
import { cn } from "@/lib/cn";
import { LearnerPresentationContext } from "@/hooks/useLearnerPresentation";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { useCalmDimEverything, useLearnerRenderSettings } from "@/lib/a11y/low-stimulation";
import {
  getStoredQuietCelebration,
  resolveQuietCelebration,
  type StoredQuietCelebration,
} from "@/lib/api/learner-recognition";
import {
  readSessionPrefs,
  toggleSessionChoice,
  writeSessionPrefs,
} from "@/components/learner/setup/sessionPrefs";
import type { LearnerAgeBand } from "@/components/home/contract";

/* -------------------------------------------------------------------------- */
/*                                  The hook                                  */
/* -------------------------------------------------------------------------- */

export interface QuietCelebrationOptions {
  /**
   * An answer the caller already has. Wins over every other source, so a
   * surface that reads the preference for its own reasons (or a test) can
   * drive this without a second network read.
   */
  override?: boolean;
  /** Whose preference. Defaults to the learner the app shell resolved. */
  learnerId?: string;
  /** Age register, for the band default. Defaults to the shell's. */
  ageBand?: LearnerAgeBand;
  /**
   * `quietMode` from a recognition read the caller already holds. Used only
   * while the preference read is in flight, and only when it is `true`: the
   * service reports `false` both for "chose celebrations" and for "never
   * chose", so a false there is not evidence of a choice.
   */
  serverQuietMode?: boolean;
  /** Supply the stored value directly and skip the read entirely. */
  stored?: StoredQuietCelebration;
}

export interface QuietCelebrationHandle {
  /** Draw celebrations as a plain line. */
  quiet: boolean;
  /** The device asks for less movement. Independent of `quiet`. */
  reduceMotion: boolean;
  ageBand: LearnerAgeBand;
  learnerId: string | null;
  /** The learner's own choice, or null when they have never made one. */
  stored: StoredQuietCelebration;
  /** Publish a value a caller just persisted, so the page agrees with itself. */
  setStored: (value: StoredQuietCelebration) => void;
  /** True while a "just for today" choice is asking for quiet. */
  session: boolean;
  /**
   * Write today's session-only choice. Turning it off is what lets a learner
   * who chose quiet this morning ask for celebrations again this afternoon:
   * the session layer outranks the stored value, so it has to be lifted
   * explicitly rather than argued with.
   */
  setSessionQuiet: (value: boolean) => void;
}

/**
 * Resolve this learner's celebration mode.
 *
 * The preference read is fire and forget: while it is in flight the surface
 * shows the band default (quiet for the 9-12 register), which is the calmer of
 * the two answers, so a slow read can never be the reason an animation starts.
 */
export function useQuietCelebration(options: QuietCelebrationOptions = {}): QuietCelebrationHandle {
  const presentation = React.useContext(LearnerPresentationContext);
  const learnerId = options.learnerId ?? presentation?.learnerId ?? null;
  const ageBand = options.ageBand ?? presentation?.ageBand ?? "g35";

  const systemReduceMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reduceMotion = presentation?.reduceMotion || systemReduceMotion;

  // `undefined` is "the read has not answered"; `null` is "answered, and this
  // learner has never chosen". The two are not the same and the resolver
  // treats them differently.
  const [fetched, setFetched] = React.useState<StoredQuietCelebration | undefined>(undefined);
  const supplied = options.stored;

  React.useEffect(() => {
    if (supplied !== undefined || !learnerId) return;
    let cancelled = false;
    void (async () => {
      const read = await getStoredQuietCelebration(learnerId);
      if (cancelled) return;
      // A failed read stays "unanswered" rather than becoming "not chosen":
      // both land on the band default, and conflating them would let a
      // transport blip look like a decision the learner made.
      if (read.status === "success" && read.data) setFetched(read.data.stored);
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId, supplied]);

  // "Just for today" from My Learning Setup. Read on the client only: the
  // server pass has no storage, and seeding it synchronously would make the
  // hydrated markup disagree with the server markup.
  const [session, setSession] = React.useState(false);
  React.useEffect(() => {
    if (!learnerId) return;
    setSession(readSessionPrefs(learnerId).quietCelebration === true);
  }, [learnerId]);

  const setSessionQuiet = React.useCallback(
    (value: boolean) => {
      if (!learnerId) return;
      writeSessionPrefs(
        learnerId,
        toggleSessionChoice(readSessionPrefs(learnerId), "quietCelebration", value),
      );
      setSession(value);
    },
    [learnerId],
  );

  const { dimmed: calmDimmed } = useCalmDimEverything(learnerId ?? undefined);
  const { renderSettings, accessSupport } = useLearnerRenderSettings(learnerId ?? undefined);
  const lowStimulation = calmDimmed || renderSettings.lowStimulation || accessSupport.photosensitive;

  const stored: StoredQuietCelebration =
    supplied !== undefined
      ? supplied
      : fetched !== undefined
        ? fetched
        : options.serverQuietMode === true
          ? true
          : null;

  const quiet =
    options.override !== undefined
      ? options.override
      : lowStimulation || resolveQuietCelebration({ stored, session, ageBand });
  const effectiveReduceMotion = reduceMotion || lowStimulation;

  return {
    quiet,
    reduceMotion: effectiveReduceMotion,
    ageBand,
    learnerId,
    stored,
    setStored: setFetched,
    session,
    setSessionQuiet,
  };
}

/* -------------------------------------------------------------------------- */
/*                               The component                                */
/* -------------------------------------------------------------------------- */

export interface QuietCelebrationProps {
  /** Draw the plain line instead of the celebration. */
  quiet: boolean;
  /** Keep the mark, drop the animation. */
  reduceMotion?: boolean;
  /**
   * Decorative mark, shown only when celebrations are on. Never the label:
   * the words below carry the whole meaning, so a screen reader and a learner
   * who turned celebrations off read exactly the same thing.
   */
  mark: React.ReactNode;
  /** The words. Rendered in both modes, unchanged. */
  message: string;
  /** Element for the words. A heading names the surface; a p announces a change. */
  as?: "h1" | "h2" | "p";
  /**
   * Announce the words when they appear. Set false when the caller already
   * owns a persistent live region around this: nesting one inside another
   * makes some screen readers say the line twice.
   */
  live?: boolean;
  /** Set when a heading has to name a dialog through aria-labelledby. */
  messageId?: string;
  className?: string;
  messageClassName?: string;
  markClassName?: string;
}

export function QuietCelebration({
  quiet,
  reduceMotion = false,
  mark,
  message,
  as = "p",
  live = true,
  messageId,
  className,
  messageClassName,
  markClassName,
}: QuietCelebrationProps) {
  const Message = as;
  return (
    <div className={className} data-quiet={quiet ? "true" : "false"}>
      {!quiet && (
        <span
          aria-hidden
          className={cn(
            "block leading-none",
            markClassName,
            !reduceMotion && "motion-safe:animate-pop-in",
          )}
          style={reduceMotion ? undefined : { animationDuration: "var(--dur-base)" }}
        >
          {mark}
        </span>
      )}
      <Message
        id={messageId}
        // A heading is already announced as the thing it names; only the plain
        // line needs a live region, so a mode change is spoken once and a
        // heading is not announced twice.
        {...(as === "p" && live ? { role: "status" } : {})}
        className={messageClassName}
      >
        {message}
      </Message>
    </div>
  );
}
