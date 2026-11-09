"use client";

/**
 * PlacementPrecisionLabel — the text-only precision chip (D01 16 / 03
 * "Precision states"): Point · calibrated scale, Range · provisional band, or
 * Not yet measured.
 *
 * It takes the PLACEMENT, never a precision kind: the decision is the
 * contracts' point rule (lib/family/learning-profile-model
 * `precisionLabelFor`), so no caller can hand this chip a point the rule did
 * not grant, and `exactGradeEquivalent` is never read. A point backed by a
 * test-only calibration contract says so in both sizes.
 */
import { useTranslations } from "next-intl";
import type { PlacementPrecisionInput } from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import { precisionLabelFor, type PrecisionLabelKey } from "@/lib/family/learning-profile-model";
import { CHIP, CHIP_SHORT } from "./area-meta";

const TONE: Record<PrecisionLabelKey, string> = {
  point: "bg-indigo-50 text-indigo-700",
  pointTestOnly: "bg-indigo-50 text-indigo-700",
  band: "bg-violet-50 text-violet-800",
  none: "bg-slate-100 text-slate-600",
};

export function PlacementPrecisionLabel({
  placement,
  size = "chip",
  className,
}: {
  placement: PlacementPrecisionInput | null | undefined;
  /** "chip" for the card header; "short" for the per-row form inside ELA. */
  size?: "chip" | "short";
  className?: string;
}) {
  const t = useTranslations("parent.learningProfile");
  const { labelKey } = precisionLabelFor(placement);
  const short = size === "short";
  let label: string;
  switch (labelKey) {
    case "point":
      label = short ? t("fourAreas.precision.short.point") : t("fourAreas.precision.point");
      break;
    case "pointTestOnly":
      label = short ? t("fourAreas.precision.short.pointTestOnly") : t("fourAreas.precision.pointTestOnly");
      break;
    case "band":
      label = short ? t("bandChip") : t("fourAreas.precision.band");
      break;
    default:
      label = t("levelUnknown");
  }
  return (
    <span data-precision={labelKey} className={cn(short ? CHIP_SHORT : CHIP, TONE[labelKey], className)}>
      {label}
    </span>
  );
}
