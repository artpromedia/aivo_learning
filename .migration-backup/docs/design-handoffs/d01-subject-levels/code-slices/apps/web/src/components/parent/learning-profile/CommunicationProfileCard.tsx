"use client";
import { MicOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CommunicationProfile, CoverageState } from "@/lib/api/family-learning-profile.v2";
import { AREA_META, CARD, CHIP, DD, DT, EYEBROW, GHOST_PILL, NOTE, ROW, VALUE } from "./area-meta";
import { CoverageChip } from "./CoverageChip";

export interface CommunicationProfileCardProps {
  profile: CommunicationProfile | null;
  coverage: CoverageState;
  learnerName: string;
  onResumeAac?: () => void;
}

type PendingReason = "deferred" | "inaccessible" | "unsupported" | "not_started" | "assessing" | "insufficient";
const pendingReason = (c: CoverageState): PendingReason => (c === "sufficient" || c === "provisional" ? "not_started" : c);

/**
 * Speech & language. Props are typed to make academic fields impossible (see AssertNoAcademicKeys).
 * A grade equivalent renders only when the server marks the measure as one that yields it.
 */
export function CommunicationProfileCard({ profile, coverage, learnerName, onResumeAac }: CommunicationProfileCardProps) {
  const t = useTranslations("parent.learningProfile.speech");
  const tDims = useTranslations("parent.learningProfile.speech.dimension");
  const tFour = useTranslations("parent.learningProfile.fourAreas");
  const meta = AREA_META.speech;

  return (
    <article aria-label={t("aria")} className={CARD} data-area="speech">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span className="text-sm font-extrabold text-ink">{t("title")}</span>
          <span className="text-[11.5px] text-muted-faint">{tFour("withTutor", { tutor: meta.tutor })}</span>
        </div>
        <CoverageChip state={coverage} />
      </div>
      <span className={`${CHIP} self-start bg-pink-50 text-pink-700`}>{t("badge")}</span>

      {profile ? (
        <>
          <dl className="m-0 flex flex-col gap-2">
            {profile.dimensions.map((d) => (
              <div key={d.key} className={ROW}>
                <dt className={DT}>{tDims(d.key)}</dt>
                <dd className={DD}>
                  <span className={VALUE}>{d.level}</span>
                  {d.note ? <span className={NOTE}>{d.note}</span> : null}
                </dd>
              </div>
            ))}
            <div className={`${ROW} rounded-[10px] bg-pink-50 px-2.5 py-2`}>
              <dt className="shrink-0 text-xs font-extrabold text-pink-700">{t("accessMode")}</dt>
              <dd className="m-0 text-right text-[13px] font-extrabold text-ink">{profile.accessMode}</dd>
            </div>
            {profile.gradeEquivalent ? (
              <div className={ROW}>
                <dt className={DT}>{t("gradeEquivalent")}</dt>
                <dd className={`${DD} ${VALUE}`}>{profile.gradeEquivalent.value}</dd>
              </div>
            ) : null}
          </dl>
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
            <span className="font-extrabold text-ink">{tFour("evidence")}</span>
            <span>{t("evidence", { count: profile.evidence.taskCount, sources: profile.evidence.sources.length })}</span>
            {profile.evidence.assessedAtLabel ? (<><span aria-hidden="true">·</span><span>{tFour("assessed", { date: profile.evidence.assessedAtLabel })}</span></>) : null}
          </div>
          <p className="m-0 text-[11.5px] leading-relaxed text-muted-faint">{t("note", { name: learnerName })}</p>
          <div className="flex flex-col gap-1.5 rounded-[12px] bg-surface px-3 py-2.5">
            <div className={EYEBROW}>{tFour("howUsed")}</div>
            <p className="m-0 text-[12.5px] leading-snug text-ink">{profile.howUsed ?? t("howUsedFallback")}</p>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2 rounded-[12px] border border-dashed border-default p-3.5" data-pending={pendingReason(coverage)}>
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
            <MicOff className="h-4 w-4 text-orange-700" aria-hidden="true" />
            {t(`pending.${pendingReason(coverage)}.title`)}
          </div>
          <p className="m-0 text-[12.5px] leading-snug text-muted">{t(`pending.${pendingReason(coverage)}.body`, { name: learnerName })}</p>
          <p className="m-0 text-[12.5px] leading-snug text-ink">
            <strong>{t("nextLabel")}</strong> {t(`pending.${pendingReason(coverage)}.next`)}
          </p>
          {onResumeAac ? <button type="button" onClick={onResumeAac} className={`${GHOST_PILL} self-start`}>{t("resumeAac")}</button> : null}
        </div>
      )}
    </article>
  );
}
