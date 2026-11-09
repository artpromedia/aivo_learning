"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type { RenderProfile } from "@aivo/lesson-shell/client";
import { showLearnerGeneratedLine, type ContentProvenance } from "@/lib/lesson/source-label";

/**
 * Learner-friendly transparency card: the brain line + active support chips.
 * Callers hide it entirely when no render profile is present.
 *
 * When the serve provenance says the script was GENERATED for this learner,
 * the card adds the single neutral line "Made for how you learn." — the ONLY
 * learner-visible content-source disclosure (ADR 0014: no model names, no
 * "AI" branding in learner UI; adult surfaces get the full SourceLabel).
 */
export function MadeForYouCard({
  renderProfile,
  contentProvenance,
}: {
  renderProfile: RenderProfile;
  contentProvenance?: ContentProvenance | null;
}) {
  const t = useTranslations("learner.lesson");
  return (
    <section className="rounded-lg border border-dashed border-violet-200 bg-violet-50/70 p-4">
      <div className="text-xs font-extrabold text-violet-700">
        <LearnerUiIcon name="sparkles" className="mr-1 inline size-4 align-text-bottom" />
        {t("madeForYouTitle")}
      </div>
      {showLearnerGeneratedLine(contentProvenance) && (
        <p className="mt-1 text-xs font-semibold leading-relaxed text-violet-900">{t("madeForHowYouLearn")}</p>
      )}
      {renderProfile.brainLine && (
        <p className="mt-1 text-xs font-semibold leading-relaxed text-violet-900">{renderProfile.brainLine}</p>
      )}
      {renderProfile.supports.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {renderProfile.supports.map((support) => (
            <span key={support} className="rounded-pill border border-violet-200 bg-white px-2 py-0.5 text-xs font-bold text-violet-700">
              {support}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
