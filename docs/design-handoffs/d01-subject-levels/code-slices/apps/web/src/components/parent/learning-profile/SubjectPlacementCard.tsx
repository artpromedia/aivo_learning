"use client";
import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CoverageState, FamilyAcademicPlacementV2 } from "@/lib/api/family-learning-profile.v2";
import { asDisplay, isStale, precisionFor, type Precision, type SubdomainRow } from "@/lib/family/learning-profile-model.v2";
import { AREA_META, CARD, DD, DT, EYEBROW, NOTE, ROW, VALUE } from "./area-meta";
import { CoverageChip } from "./CoverageChip";
import { PlacementPrecisionLabel } from "./PlacementPrecisionLabel";

export type AcademicAreaKey = "math" | "ela";

export interface SubjectPlacementCardProps {
  areaKey: AcademicAreaKey;
  placement: FamilyAcademicPlacementV2 | null;
  coverage: CoverageState;
  /** Server-authored two-part label for ELA ("Reading sufficient · writing provisional"). */
  coverageLabel?: string;
  /** ELA only — always both rows; null placement renders "Not yet measured". */
  subdomains?: SubdomainRow[];
  onOpenEvidence?: (areaKey: AcademicAreaKey) => void;
}

function useLevelText() {
  const t = useTranslations("parent.learningProfile");
  return (precision: Precision, subject: string): string => {
    if (precision.kind === "point") return t("fourAreas.pointValue", { value: precision.value.toFixed(1), uncertainty: precision.uncertainty.toFixed(1), subject });
    if (precision.kind === "band") return t("bandLevel", { range: precision.label });
    return t("fourAreas.precision.none");
  };
}

export function SubjectPlacementCard({ areaKey, placement, coverage, coverageLabel, subdomains, onOpenEvidence }: SubjectPlacementCardProps) {
  const t = useTranslations("parent.learningProfile");
  const tSubjects = useTranslations("parent.learningProfile.subjects");
  const levelText = useLevelText();
  const meta = AREA_META[areaKey];
  const subject = tSubjects(areaKey);
  const precision = precisionFor(placement);
  const p = placement as (FamilyAcademicPlacementV2 & Record<string, unknown>) | null;
  const target = p ? asDisplay(p.targetGrade, { kind: "none" }) ?? (typeof p.targetGrade === "number" ? String(p.targetGrade) : null) : null;
  const supported = p ? asDisplay(p.currentSupportedLevel, precision) : null;
  const start = p ? asDisplay(p.currentInstructionalLevel, { kind: "none" }) : null;
  const est = placement?.estimate;
  const stale = isStale(placement);
  const assessedLabel = placement?.evidence?.assessedAtLabel ?? null;
  const howUsed = placement?.howUsed ?? (target ? t(`fourAreas.howUsedFallback.${areaKey}`, { target }) : t("fourAreas.howUsedFallback.unknown"));

  return (
    <article aria-label={t("fourAreas.cardAria", { subject })} className={CARD} data-area={areaKey}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span className="text-sm font-extrabold text-ink">{subject}</span>
          <span className="text-[11.5px] text-muted-faint">{t("fourAreas.withTutor", { tutor: meta.tutor })}</span>
        </div>
        <CoverageChip state={coverage} stale={stale} label={stale ? undefined : coverageLabel} />
      </div>
      <div className="self-start"><PlacementPrecisionLabel precision={precision} /></div>

      <dl className="m-0 flex flex-col gap-2">
        <div className={ROW}>
          <dt className={DT}>{t("fourAreas.curriculumTarget")}</dt>
          <dd className={`${DD} ${VALUE}`}>{target ?? t("notSet")}</dd>
        </div>
        <div className={ROW}>
          <dt className={DT}>{t("fourAreas.independent")}</dt>
          <dd className={DD}>
            <span className={VALUE} data-testid={`${areaKey}-independent`}>{levelText(precision, subject)}</span>
            {est ? <span className={NOTE}>{t("fourAreas.items", { count: est.independentCount })}</span> : null}
          </dd>
        </div>
        <div className={ROW}>
          <dt className={DT}>{t("fourAreas.supported")}</dt>
          <dd className={DD}>
            <span className={supported ? VALUE : "text-[13px] font-bold text-muted"} data-testid={`${areaKey}-supported`}>{supported ?? t("fourAreas.noSupportedEvidence")}</span>
            {supported && placement?.supportedEvidence?.condition ? <span className={NOTE}>{t("fourAreas.supportedCondition", { condition: placement.supportedEvidence.condition })}</span> : null}
          </dd>
        </div>
        <div className={`${ROW} rounded-[10px] bg-primary/5 px-2.5 py-2`}>
          <dt className="shrink-0 text-xs font-extrabold text-primary-dark">{t("fourAreas.start")}</dt>
          <dd className="m-0 text-right text-[13px] font-extrabold text-ink">{start ?? t("notSet")}</dd>
        </div>
      </dl>

      {subdomains?.length ? (
        <div className="flex flex-col gap-1.5 border-t border-subtle pt-2">
          <div className={EYEBROW}>{t("fourAreas.insideEla")}</div>
          {subdomains.map(({ key, placement: sub }) => {
            const sp = precisionFor(sub);
            return (
              <div key={key} className="flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink">
                  {tSubjects(key)}
                  <PlacementPrecisionLabel precision={sp} size="short" />
                </span>
                <span className="flex flex-col items-end gap-px text-right">
                  <span className="text-[13px] font-extrabold text-ink" data-testid={`${key}-level`}>{levelText(sp, tSubjects(key))}</span>
                  {sub?.estimate ? <span className={NOTE}>{t("fourAreas.items", { count: sub.estimate.independentCount })}</span> : <span className={NOTE}>{t("fourAreas.resumeToMeasure")}</span>}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
        <span className="font-extrabold text-ink">{t("fourAreas.evidence")}</span>
        <span>{est ? t("fourAreas.evidenceCounts", { independent: est.independentCount, supported: est.supportedCount }) : t("fourAreas.evidenceUnknown")}</span>
        {assessedLabel ? (<><span aria-hidden="true">·</span><span>{t("fourAreas.assessed", { date: assessedLabel })}</span></>) : null}
      </div>

      {stale ? (
        <div className="flex items-start gap-2 rounded-[10px] border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-snug text-amber-900" role="note">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("fourAreas.staleNote")}</span>
        </div>
      ) : null}

      <p className="m-0 text-[11.5px] leading-relaxed text-muted-faint">
        {precision.kind === "point" ? t("fourAreas.precision.pointNote") : precision.kind === "band" ? t("fourAreas.precision.bandNote") : t("fourAreas.precision.noneNote")}
        {areaKey === "ela" ? ` ${t("fourAreas.precision.elaNote")}` : ""}
      </p>

      <div className="flex flex-col gap-1.5 rounded-[12px] bg-surface px-3 py-2.5">
        <div className={EYEBROW}>{t("fourAreas.howUsed")}</div>
        <p className="m-0 text-[12.5px] leading-snug text-ink">{howUsed}</p>
      </div>

      {onOpenEvidence ? (
        <button type="button" onClick={() => onOpenEvidence(areaKey)} className="self-start text-[12.5px] font-extrabold text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {t("fourAreas.seeEvidence")}
        </button>
      ) : null}
    </article>
  );
}
