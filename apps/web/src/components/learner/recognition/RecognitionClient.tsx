"use client";

/**
 * Recognition (design handoff D6, boards 3d and 3e). Replaces the rewards
 * page: stars, a badge wall and a burning streak counter.
 *
 * WHAT CHANGED AND WHY.
 *
 *  1. THE STREAK IS GONE FROM THE LEARNER SURFACE. Not renamed, not made
 *     gentler: absent. A streak is the one number here that can go DOWN, and
 *     a learner who was ill for a week must not open this page and be told
 *     what they lost. family-svc excludes the streak badge keys from the
 *     recognition payload entirely, and nothing in this file counts days,
 *     ranks anybody or shows a countdown. The streak survives as a private
 *     datum adults read elsewhere.
 *  2. RECOGNITION IS WIDER THAN FINISHING THINGS. The old surface could only
 *     see lessons completed. The kinds this renders are effort, revision,
 *     self-advocacy, support use, persistence, independence, mastery and a
 *     personal goal, so trying again and asking for what you need count as
 *     much as a checkpoint met.
 *  3. EVERY WIN IS A SERVER ROW. There is no client-side derivation at all:
 *     `usableWins` filters, it never synthesises, and an empty list renders
 *     one honest line rather than a padded grid of placeholders.
 *  4. THE PAGE IS AGE-BANDED FROM ONE DATA SOURCE. The Pre-K-2 and 3-5
 *     registers get the 3d card grid, 6-8 gets the same cards with dates and
 *     no mascot voice, 9-12 gets the 3e dated list. Same rows, same words for
 *     the same evidence, different register.
 *  5. QUIET MODE IS A REAL PREFERENCE. The header chip is a toggle that writes
 *     `quietCelebration` through the preferences service, so the choice
 *     follows the learner into the lesson shell (CompleteOverlay reads the
 *     same value) and onto their other devices. It is never applied
 *     optimistically: the chip moves when the write lands, and says so when it
 *     does not.
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Sparkles, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { LearnerPresentationContext } from "@/hooks/useLearnerPresentation";
// Namespace import on purpose: the mobile/web parity auditor reads the
// `api.<method>(` call shape to compare what a route reads on each surface,
// and the mobile Rewards screen consumes this same module through the shared
// alias. Importing it under the repo's usual `api` name keeps the two sides
// comparable instead of invisible to the gate.
import * as api from "@/lib/api/learner-recognition";
import { usableWins } from "@/lib/api/learner-recognition";
import type { LearnerAgeBand } from "@/components/home/contract";
import { QuietCelebration, useQuietCelebration } from "./QuietCelebration";
import { WinCard, type WinCardVariant } from "./WinCard";
import { KnowledgeCollection } from "../stage/KnowledgeCollection";

export interface RecognitionClientProps {
  learnerId: string;
  /** Overrides the register resolved by the app shell. Tests and previews. */
  ageBand?: LearnerAgeBand;
}

/** Which board a register renders. 6-8 is the hybrid (HANDOFF section 2). */
export function recognitionVariant(ageBand: LearnerAgeBand): WinCardVariant {
  if (ageBand === "g912") return "row";
  if (ageBand === "g68") return "hybrid";
  return "card";
}

/** The one honest line the toggle can leave behind. */
type NoticeKey = "quietSaved" | "celebrationsSaved" | "saveFailed" | null;

export function RecognitionClient({ learnerId, ageBand: ageBandProp }: RecognitionClientProps) {
  const t = useTranslations("learner.recognition");
  const tc = useTranslations("common");
  const presentation = React.useContext(LearnerPresentationContext);
  const ageBand = ageBandProp ?? presentation?.ageBand ?? "g35";
  const variant = recognitionVariant(ageBand);
  // The board draws a 40px chip; the learner a11y floor is 44px, and the
  // resolved register may ask for more (safe_unknown asks for 72px).
  const hitTarget = Math.max(44, presentation?.density.hitTarget ?? 44);

  const recognition = useResult(() => api.getLearnerRecognition(learnerId), [learnerId]);
  const wins = React.useMemo(() => usableWins(recognition.data), [recognition.data]);

  const celebration = useQuietCelebration({
    learnerId,
    ageBand,
    serverQuietMode: recognition.data?.quietMode,
  });
  const quiet = celebration.quiet;

  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<NoticeKey>(null);

  const headingId = React.useId();
  const hintId = React.useId();

  /* --------------------------- recognition_viewed -------------------------- */

  const viewed = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (recognition.status !== "success" || !recognition.data) return;
    if (viewed.current === learnerId) return;
    viewed.current = learnerId;
    trackLearnerEvent("recognition_viewed", {
      band: ageBand,
      state: wins.length === 0 ? "empty" : "ready",
      // A structural count of rows already on the screen. Never a score.
      count: Math.min(wins.length, 1000),
    });
  }, [recognition.status, recognition.data, learnerId, ageBand, wins.length]);

  /* ------------------------------- the toggle ------------------------------ */

  async function onToggleQuiet() {
    if (saving) return;
    const next = !quiet;
    setSaving(true);
    setNotice(null);
    const written = await api.setQuietCelebration(learnerId, next);
    setSaving(false);
    if (written.status !== "success") {
      // Nothing was applied, so nothing is taken back. The chip has not moved.
      setNotice("saveFailed");
      return;
    }
    celebration.setStored(next);
    // Turning celebrations back on also lifts a "just for today" quiet choice,
    // otherwise the session layer would keep overriding the answer the learner
    // just gave and the chip would look broken.
    if (!next) celebration.setSessionQuiet(false);
    setNotice(next ? "quietSaved" : "celebrationsSaved");
    trackLearnerEvent("quiet_mode_toggled", { state: next ? "on" : "off", band: ageBand });
  }

  const title = ageBand === "g912" ? t("titleScholar") : t("title");

  return (
    // <main>: the surface's content landmark, same idiom as home / stages /
    // setup / calm (the client root owns it; the shell renders only chrome).
    <main className="mx-auto max-w-[1040px] px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-5">
        <Link
          href="/learner"
          className="inline-flex items-center gap-1.5 rounded-input border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary"
          style={{ minHeight: hitTarget }}
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
      </div>

      <header className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-subtle pb-5">
        <h1 id={headingId} className="font-heading text-2xl font-semibold text-ink">
          {title}
        </h1>
        <button
          type="button"
          onClick={() => void onToggleQuiet()}
          aria-pressed={quiet}
          aria-describedby={hintId}
          data-testid="quiet-toggle"
          className={cn(
            "inline-flex items-center gap-2 rounded-input border px-4 text-sm font-extrabold",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            quiet ? "border-subtle bg-surface text-muted-strong" : "border-amber-200 bg-amber-50 text-amber-700",
          )}
          style={{ minHeight: hitTarget }}
        >
          {quiet ? <VolumeX className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {quiet ? t("celebrationsQuiet") : t("celebrationsOn")}
        </button>
      </header>
      <p id={hintId} className="mb-5 text-xs font-semibold text-muted">
        {t("quietHint")}
      </p>

      {/* Persistent live region: it exists before the toggle is ever pressed,
          which is what makes the answer reliably announced. The children carry
          no live role of their own, so nothing is said twice. */}
      <div role="status" className="mb-4 empty:mb-0">
        {notice === "saveFailed" && <p className="text-sm font-bold text-error">{t("saveFailed")}</p>}
        {(notice === "quietSaved" || notice === "celebrationsSaved") && (
          <QuietCelebration
            quiet={quiet}
            reduceMotion={celebration.reduceMotion}
            live={false}
            mark={<Sparkles className="size-5" aria-hidden />}
            message={notice === "quietSaved" ? t("quietSaved") : t("celebrationsSaved")}
            className="flex items-center gap-2"
            markClassName="text-xl"
            messageClassName="text-sm font-bold text-ink"
          />
        )}
      </div>

      {recognition.status === "loading" && <Loading label={t("loading")} />}
      {recognition.status === "error" && (
        <ErrorState
          title={t("errorTitle")}
          body={t("errorBody")}
          onRetry={recognition.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      )}
      {recognition.status === "success" && recognition.data && (
        <>
          {wins.length === 0 ? (
            <p data-testid="recognition-empty" className="text-sm font-semibold text-muted">
              {t("empty")}
            </p>
          ) : (
            <ul
              aria-labelledby={headingId}
              data-testid="recognition-list"
              data-variant={variant}
              className={cn(
                "list-none",
                variant === "row" ? "flex flex-col gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-3",
              )}
            >
              {/* Keyed by position: the service already ordered these, and two
                  genuine rows can legitimately share a kind, an evidence key
                  and a timestamp. */}
              {wins.map((win, index) => (
                <WinCard key={`${index}-${win.kind}-${win.evidenceKey}`} win={win} variant={variant} />
              ))}
            </ul>
          )}
        </>
      )}

      {recognition.status === "success" && <KnowledgeCollection collection={recognition.data?.collection} />}
      <footer className="mt-8 border-t border-subtle pt-4 text-xs font-semibold text-muted">
        <p>{t("privacy")}</p>
        <p className="mt-1">
          {t("optional")}{" "}
          <Link href="/learner/setup" className="font-extrabold text-primary underline">
            {t("manage")}
          </Link>
        </p>
      </footer>
    </main>
  );
}
