"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { TodayEnrichmentOffer } from "@aivo/tutor-surface-protocol";
import { StepVisualView } from "@/components/learner/lesson-shell/StepVisualView";
import { useSpeech } from "@/lib/useSpeech";
import type { EnrichmentActivityPage } from "@/server/services/adaptive-plan/enrichmentResolver";

const buttonStyle = "rounded-lg border border-subtle bg-surface px-4 font-semibold text-ink disabled:opacity-50";

export function EnrichmentActivity({ offer, pages, positionUnit, civilDay, tutor }: {
  offer: TodayEnrichmentOffer;
  pages: readonly EnrichmentActivityPage[];
  positionUnit: "chapter" | "page" | "step" | "milestone";
  civilDay: string;
  tutor?: TutorShellIdentity | null;
}) {
  const t = useTranslations("learnerEnrichment");
  const actions = useTranslations("common.actions");
  const router = useRouter();
  const speech = useSpeech();
  const [speechReady, setSpeechReady] = useState(false);
  const [index, setIndex] = useState(() => Math.min(offer.savedPosition?.index ?? 0, pages.length - 1));
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const page = pages[index]!;
  useEffect(() => setSpeechReady(speech.supported), [speech.supported]);

  async function save(nextIndex?: number) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setFailed(false);
    speech.cancel();
    const operation = nextIndex === undefined ? "done" : "progress";
    const data = nextIndex === undefined ? { civilDay } : {
      civilDay,
      offerId: offer.offerId,
      activityKind: offer.kind,
      subjectKey: offer.subjectKey,
      tutorId: offer.tutorId ?? undefined,
      contentVersion: offer.contentVersion,
      positionUnit,
      positionIndex: nextIndex,
    };
    try {
      const response = await fetch(`/api/learn/enrichment/${encodeURIComponent(offer.contentId)}/${operation}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "error",
      });
      if (!response.ok) {
        setFailed(true);
        return;
      }
      if (nextIndex === undefined) router.replace("/learner");
      else setIndex(nextIndex);
    } catch {
      setFailed(true);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <article className="space-y-5 rounded-card border border-subtle bg-surface p-6" aria-busy={pending}>
      <h1>{offer.title}</h1>
      <div className="space-y-3" aria-live="polite" key={index}>
        {page.heading && <h2 className="text-xl font-semibold">{page.heading}</h2>}
        {page.paragraphs.map((text, position) => <p key={position}>{text}</p>)}
        {page.visual && tutor && <StepVisualView visual={page.visual} tutor={tutor} largeText={false} revealClues={false} />}
        {page.choices?.length ? (
          <fieldset key={index} className="space-y-2">
            <legend className="sr-only">{t("chooseAnswer")}</legend>
            {page.choices.map((choice, position) => (
              <label key={position} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-subtle px-3">
                <input type="radio" name="enrichment-choice" className="size-5 accent-primary" />
                {choice}
              </label>
            ))}
          </fieldset>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        {offer.narrationAvailable && speechReady && (
          <button type="button" className={buttonStyle} onClick={() => speech.speaking
            ? speech.cancel()
            : speech.speak([page.heading, ...page.paragraphs, ...(page.choices ?? [])].filter(Boolean).join(" "), { lang: "en" })}>
            {speech.speaking ? t("stopReading") : t("readAloud")}
          </button>
        )}
        {index > 0 && <button type="button" className={buttonStyle} disabled={pending} onClick={() => void save(index - 1)}>{actions("prev")}</button>}
        {index + 1 < pages.length && <button type="button" className={buttonStyle} disabled={pending} onClick={() => void save(index + 1)}>{actions("next")}</button>}
        <button type="button" className={buttonStyle} disabled={pending} onClick={() => void save()}>{actions("done")}</button>
      </div>
      {failed && <p role="alert">{t("saveFailed")}</p>}
    </article>
  );
}
