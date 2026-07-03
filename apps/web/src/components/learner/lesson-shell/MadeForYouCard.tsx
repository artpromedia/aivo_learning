"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { RenderProfile } from "@aivo/lesson-shell";

/**
 * Learner-friendly transparency card: the brain line + active support chips.
 * Callers hide it entirely when no render profile is present.
 */
export function MadeForYouCard({ renderProfile }: { renderProfile: RenderProfile }) {
  const t = useTranslations("learner.lesson");
  return (
    <section className="rounded-[18px] border border-dashed border-violet-200 bg-violet-50/70 p-4">
      <div className="text-[12.5px] font-extrabold text-violet-700">
        <span aria-hidden>✨ </span>
        {t("madeForYouTitle")}
      </div>
      {renderProfile.brainLine && (
        <p className="mt-1 text-[12.5px] font-semibold leading-relaxed text-violet-900">{renderProfile.brainLine}</p>
      )}
      {renderProfile.supports.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {renderProfile.supports.map((support) => (
            <span key={support} className="rounded-pill border border-violet-200 bg-white px-2 py-0.5 text-[11px] font-bold text-violet-700">
              {support}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
