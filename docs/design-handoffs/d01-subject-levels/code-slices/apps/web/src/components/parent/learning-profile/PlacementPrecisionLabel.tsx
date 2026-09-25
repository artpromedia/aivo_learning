"use client";
import { useTranslations } from "next-intl";
import type { Precision } from "@/lib/family/learning-profile-model.v2";
import { CHIP } from "./area-meta";

const TONE: Record<Precision["kind"], string> = {
  point: "bg-indigo-50 text-indigo-700",
  band: "bg-primary/10 text-primary-dark",
  none: "bg-slate-100 text-slate-600",
};

/**
 * Text-only precision chip. `point` is only ever produced by `precisionFor()` — this component
 * cannot upgrade a band to a point, it just labels what the model decided.
 */
export function PlacementPrecisionLabel({ precision, size = "chip" }: { precision: Precision; size?: "chip" | "short" }) {
  const t = useTranslations("parent.learningProfile.fourAreas.precision");
  const label =
    size === "short"
      ? t(`short.${precision.kind}`)
      : precision.kind === "point"
        ? precision.testOnly ? t("pointTestOnly") : t("point")
        : t(precision.kind);
  return (
    <span className={`${size === "short" ? "rounded-pill px-1.5 py-0.5 text-[10px] font-extrabold" : CHIP} ${TONE[precision.kind]}`} data-precision={precision.kind}>
      {label}
    </span>
  );
}
