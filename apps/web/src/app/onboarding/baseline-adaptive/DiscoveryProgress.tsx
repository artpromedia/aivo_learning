"use client";

/**
 * Learner-facing four-area Discovery progress strip (D01 1l). Shows the four
 * Discovery areas in order with a friendly, translated label and a coverage
 * STATE only — never a grade, a placement, a gap or any psychometric. The
 * current section is highlighted. Copy lives in the `learner.discoveryProgress.*`
 * i18n namespace (deliberately NOT `learner.discovery.*`, which is tutor
 * discovery, nor `learner.discoveryAdventure.*`, the legacy chapters).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  DISCOVERY_AREA_KEYS,
  isCountedCoverageState,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
} from "@aivo/aivo-intelligence-contracts";

/** A coarse, learner-safe rendering of an area's coverage — no levels, no gaps. */
type AreaStatus = "done" | "active" | "upcoming";

function statusFor(
  coverage: DiscoveryBundleCoverage,
  area: DiscoveryAreaKey,
  currentArea: DiscoveryAreaKey | null,
): AreaStatus {
  if (area === currentArea) return "active";
  const entry = coverage.areas.find((a) => a.key === area);
  // "Done" = the area has enough evidence to count (sufficient / provisional).
  // Everything else is simply "still to come" — never a deficit label.
  if (entry && isCountedCoverageState(entry.state)) return "done";
  return "upcoming";
}

export function DiscoveryProgress({
  coverage,
  currentArea,
}: {
  coverage: DiscoveryBundleCoverage;
  currentArea: DiscoveryAreaKey | null;
}): React.JSX.Element {
  const t = useTranslations("learner.discoveryProgress");
  return (
    <div
      className="mb-4 flex flex-wrap items-center justify-center gap-2"
      role="group"
      aria-label={t("label")}
    >
      {DISCOVERY_AREA_KEYS.map((area) => {
        const status = statusFor(coverage, area, currentArea);
        const name = t(`areas.${area}`);
        return (
          <span
            key={area}
            aria-label={`${name}: ${t(`status.${status}`)}`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold",
              status === "active" && "bg-[#EDE9FE] text-brand-800 ring-2 ring-[#C4B5FD]",
              status === "done" && "bg-[#DCFCE7] text-[#166534]",
              status === "upcoming" && "bg-[#F1EFFA] text-[#8A83A0]",
            )}
          >
            {status === "done" && <Check className="h-3.5 w-3.5" aria-hidden />}
            {name}
          </span>
        );
      })}
    </div>
  );
}
