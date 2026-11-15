"use client";

/**
 * SubjectPlacementCard — one academic Discovery area (Math or ELA) on the
 * family view (D01 16 / 1a). Everything is a server value; nothing is
 * re-derived:
 *   - the independent LEVEL is the contracts' precision display
 *     (`precisionLabelFor` / `PlacementPrecisionLabel`): a band renders as a
 *     working range and NEVER prints `exactGradeEquivalent`; a point renders
 *     its calibrated value only under a valid artifact, otherwise degrades;
 *   - the "with supports" LEVEL renders only when the placement carries
 *     `supportedEvidence` (2.0) — the 1.0 `currentSupportedLevel` (equal to
 *     independent on legacy rows) is never shown as supported evidence;
 *   - ELA shows its two subdomain rows, each with its own precision; a missing
 *     subdomain reads "Not yet measured", never its sibling's value.
 *
 * Accessibility (24): facts are a `dl`; the coverage state is visible text;
 * the "see evidence" control is a real button with a 44px target and a focus
 * ring.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { Clock } from "lucide-react";
import { normalizeLevelBand } from "@aivo/learner-ui";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import type { CoverageState, DiscoveryAreaKey, ElaSubdomainKey, TutorKey } from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import type { FamilyAcademicPlacement } from "@/lib/api/family-learning-profile";
import {
  precisionLabelFor,
  supportedConditionKeys,
  type PrecisionLabel,
  type SubdomainRow,
} from "@/lib/family/learning-profile-model";
import { PlacementPrecisionLabel } from "./PlacementPrecisionLabel";
import { CoverageChip } from "./CoverageChip";

/** The minimal coverage facts a card's chip needs — a full `DiscoveryAreaRow`
 *  satisfies it. */
export interface CardCoverage {
  state: CoverageState | null;
  subdomains?: readonly { key: ElaSubdomainKey; state: CoverageState | null }[] | null;
}
import { AREA_META } from "./area-meta";
import { profileGradeText } from "./grade-label";

/** Known supported-condition keys → catalog leaf; an unknown key is dropped
 *  (never rendered raw). */
const CONDITION_LEAVES: Record<string, string> = {
  hint_given: "hint_given",
  visual_model_shown: "visual_model_shown",
  worked_example_shown: "worked_example_shown",
};

/** The independent level text for a precision display, or "Not yet measured". */
function IndependentValue({ precision }: { precision: PrecisionLabel }) {
  const t = useTranslations("parent.learningProfile");
  if (precision.kind === "point" && precision.value !== null) {
    const range =
      precision.lower !== null && precision.upper !== null
        ? t("fourAreas.pointRange", { lower: precision.lower, upper: precision.upper })
        : null;
    return (
      <span>
        {precision.value}
        {range && <span className="ml-1 text-xs font-bold text-muted-faint">({range})</span>}
      </span>
    );
  }
  if (precision.kind === "band" && precision.bandLabel) {
    return <>{t("bandLevel", { band: precision.bandLabel })}</>;
  }
  return <>{t("levelUnknown")}</>;
}

function FactRow({
  label,
  labelClass,
  rowClass,
  children,
}: {
  label: string;
  labelClass?: string;
  rowClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 rounded-md px-1 py-0.5", rowClass)}>
      <dt className={cn("text-xs font-bold text-muted", labelClass)}>{label}</dt>
      <dd className="text-right text-sm font-extrabold text-ink">{children}</dd>
    </div>
  );
}

function CardShell({
  area,
  tutor,
  coverage,
  stale,
  children,
}: {
  area: DiscoveryAreaKey;
  tutor: TutorKey;
  coverage: CardCoverage;
  stale?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("parent.learningProfile");
  const tt = useTranslations("tutors");
  const meta = AREA_META[area];
  // Every DiscoveryAreaKey is a subjects.* leaf (math · ela · speech · sel),
  // so the key resolves directly — no raw-code fallback.
  return (
    <div data-area={area} className="rounded-lg border border-default bg-card p-4 ">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={cn("size-2.5 shrink-0 rounded-full", meta.dotClass)} aria-hidden />
          <div>
            <div className="text-sm font-extrabold text-ink">{t(`subjects.${area}`)}</div>
            <div className="text-xs text-muted-faint">
              {t("fourAreas.withTutor", { tutor: tt(tutor) })}
            </div>
          </div>
        </div>
        <CoverageChip
          state={coverage.state}
          subdomains={coverage.subdomains?.map((s) => ({ key: s.key, state: s.state }))}
          stale={stale}
        />
      </div>
      {children}
    </div>
  );
}

/** The "How Aivo uses this" panel + the evidence drawer link. */
function Footer({ learnerName, onOpenEvidence }: { learnerName: string; onOpenEvidence: () => void }) {
  const t = useTranslations("parent.learningProfile.fourAreas");
  return (
    <>
      <div className="mt-3 rounded-lg bg-surface px-3 py-2.5">
        <div className="text-xs font-extrabold text-ink-2">{t("howUsed")}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          {t("howUsedBody", { name: learnerName })}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenEvidence}
        className="mt-2 inline-flex min-h-11 items-center text-xs font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
      >
        {t("seeEvidence")}
      </button>
    </>
  );
}

/** The evidence + stale line shared by both card shapes. */
function EvidenceLine({
  placement,
  stale,
}: {
  placement: FamilyAcademicPlacement | null;
  stale: boolean;
}) {
  const t = useTranslations("parent.learningProfile");
  const format = useFormatter();
  const estimate = placement?.estimate;
  const assessedAt = placement?.evidence?.assessedAt ?? null;
  const staleSince = placement?.evidence?.staleSince ?? assessedAt;
  return (
    <>
      {estimate && (
        <p className="mt-2.5 text-xs text-muted">
          <span className="font-extrabold text-ink-2">{t("fourAreas.evidence")}: </span>
          {t("fourAreas.evidenceCounts", {
            independent: estimate.independentCount,
            supported: estimate.supportedCount,
            total: estimate.evidenceCount,
          })}
          {assessedAt && (
            <>
              {" · "}
              {t("fourAreas.assessed", {
                date: format.dateTime(new Date(assessedAt), { dateStyle: "medium" }),
              })}
            </>
          )}
        </p>
      )}
      {stale && staleSince && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-amber-700">
          <Clock className="mt-0.5 size-[13px] shrink-0" aria-hidden />
          <span>
            {t("fourAreas.staleNote", {
              since: format.dateTime(new Date(staleSince), { dateStyle: "medium" }),
            })}
          </span>
        </p>
      )}
    </>
  );
}

/** Math (single academic placement). */
export function MathPlacementCard({
  placement,
  coverage,
  stale = false,
  learnerName,
  onOpenEvidence,
}: {
  placement: FamilyAcademicPlacement | null;
  coverage: CardCoverage;
  stale?: boolean;
  learnerName: string;
  onOpenEvidence: () => void;
}) {
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const levelCopy = useLevelCopy("parent");
  const precision = precisionLabelFor(placement);
  const conditions = supportedConditionKeys(placement);
  const supportedLevel = conditions && placement?.currentSupportedLevel ? placement.currentSupportedLevel : null;
  const conditionLabels = (conditions ?? [])
    .map((k) => CONDITION_LEAVES[k])
    .filter((leaf): leaf is string => Boolean(leaf))
    .map((leaf) => tf(`conditions.${leaf}`));
  return (
    <CardShell area="math" tutor={AREA_META.math.tutor} coverage={coverage} stale={stale}>
      <div className="mt-2.5">
        <PlacementPrecisionLabel placement={placement} />
      </div>
      <dl className="mt-2.5 flex flex-col gap-1.5">
        <FactRow label={tf("curriculumTarget")}>{profileGradeText(tMeta, placement?.targetGrade, t("notSet"))}</FactRow>
        <FactRow label={tf("independent")}>
          <IndependentValue precision={precision} />
        </FactRow>
        <FactRow label={tf("supported")}>
          {supportedLevel ? (
            <span>
              {t("bandLevel", { band: supportedLevel })}
              {conditionLabels.length > 0 && (
                <span className="ml-1 block text-xs font-bold text-muted-faint">
                  {conditionLabels.join(" · ")}
                </span>
              )}
            </span>
          ) : (
            <span className="text-xs font-bold text-muted-faint">{tf("supportedNone")}</span>
          )}
        </FactRow>
        <FactRow
          label={tf("start")}
          labelClass="text-ink"
          rowClass="bg-[color-mix(in_srgb,var(--aivo-primary)_6%,transparent)]"
        >
          {placement?.currentInstructionalLevel
            ? normalizeLevelBand(placement.currentInstructionalLevel)
              ? levelCopy({ deliveryBand: placement.currentInstructionalLevel, gradeBand: placement.targetGrade }).label
              : t("bandLevel", { band: placement.currentInstructionalLevel })
            : t("levelUnknown")}
        </FactRow>
      </dl>
      {precision.kind === "band" && (
        <p className="mt-2 text-xs leading-relaxed text-muted-faint">{tf("precision.bandNote")}</p>
      )}
      <EvidenceLine placement={placement} stale={stale} />
      <Footer learnerName={learnerName} onOpenEvidence={onOpenEvidence} />
    </CardShell>
  );
}

/** ELA (reading + writing measured separately). */
export function ElaPlacementCard({
  subdomains,
  coverage,
  stale = false,
  learnerName,
  onOpenEvidence,
}: {
  subdomains: SubdomainRow[];
  coverage: CardCoverage;
  stale?: boolean;
  learnerName: string;
  onOpenEvidence: () => void;
}) {
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const target = subdomains.find((s) => s.placement?.targetGrade)?.placement?.targetGrade ?? null;
  const anyPlacement = subdomains.find((s) => s.placement)?.placement ?? null;
  return (
    <CardShell area="ela" tutor={AREA_META.ela.tutor} coverage={coverage} stale={stale}>
      <dl className="mt-2.5 flex flex-col gap-1.5">
        <FactRow label={tf("curriculumTarget")}>{profileGradeText(tMeta, target, t("notSet"))}</FactRow>
      </dl>
      <p className="mt-2 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
        {tf("insideEla")}
      </p>
      <div className="mt-1.5 flex flex-col gap-2">
        {subdomains.map((row) => (
          <div key={row.key} data-subdomain={row.key} className="rounded-md bg-surface px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-ink">{t(`subjects.${row.key}`)}</span>
              <PlacementPrecisionLabel placement={row.placement} size="short" />
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-ink-2">
              {row.placement ? <IndependentValue precision={row.precision} /> : t("levelUnknown")}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-faint">{tf("precision.elaNote")}</p>
      <EvidenceLine placement={anyPlacement} stale={stale} />
      <Footer learnerName={learnerName} onOpenEvidence={onOpenEvidence} />
    </CardShell>
  );
}
