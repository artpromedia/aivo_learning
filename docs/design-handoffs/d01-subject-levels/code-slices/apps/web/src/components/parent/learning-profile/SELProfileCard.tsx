"use client";
import { useTranslations } from "next-intl";
import type { CoverageState, SELProfile, SELSource } from "@/lib/api/family-learning-profile.v2";
import { AREA_META, CARD, CHIP, DD, DT, EYEBROW, NOTE, ROW, VALUE } from "./area-meta";
import { CoverageChip } from "./CoverageChip";

export interface SELProfileCardProps {
  profile: SELProfile | null;
  coverage: CoverageState;
}

const SKILL_ORDER = ["emotional_awareness", "regulation", "social_interaction"] as const;

function uniqueSources(profile: SELProfile): SELSource[] {
  const seen = new Set<string>();
  const out: SELSource[] = [];
  for (const s of profile.skills.flatMap((k) => k.sources)) {
    const id = `${s.role}|${s.setting}|${s.observedAt}`;
    if (!seen.has(id)) { seen.add(id); out.push(s); }
  }
  return out;
}

/** Strengths, skills, sources, supports — described, never scored. The prop type has no numeric field. */
export function SELProfileCard({ profile, coverage }: SELProfileCardProps) {
  const t = useTranslations("parent.learningProfile.sel");
  const tFour = useTranslations("parent.learningProfile.fourAreas");
  const meta = AREA_META.sel;
  const skills = SKILL_ORDER.map((key) => profile?.skills.find((s) => s.key === key) ?? { key, description: null, sources: [] });

  return (
    <article aria-label={t("aria")} className={CARD} data-area="sel">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span className="text-sm font-extrabold text-ink">{t("title")}</span>
          <span className="text-[11.5px] text-muted-faint">{tFour("withTutor", { tutor: meta.tutor })}</span>
        </div>
        <CoverageChip state={coverage} label={profile && coverage === "sufficient" ? t("described", { count: uniqueSources(profile).length }) : undefined} />
      </div>
      <span className={`${CHIP} self-start bg-violet-50 text-violet-700`}>{t("badge")}</span>

      <div className="flex flex-col gap-1.5">
        <div className={EYEBROW}>{t("strengths")}</div>
        {profile?.strengths.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {profile.strengths.map((s) => <li key={s} className="rounded-pill bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{s}</li>)}
          </ul>
        ) : <p className="m-0 text-xs text-muted">{t("notDescribed")}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className={EYEBROW}>{t("skills")}</div>
        <dl className="m-0 flex flex-col gap-2">
          {skills.map((k) => (
            <div key={k.key} className={ROW}>
              <dt className={DT}>{t(`skill.${k.key}`)}</dt>
              <dd className={DD}>
                {k.conflict ? (
                  <span className="flex flex-col items-end gap-1" data-conflict="true">
                    <span className={`${CHIP} bg-orange-50 text-orange-700`}>{tFour("sourcesDiffer")}</span>
                    {k.conflict.entries.map((e, i) => (
                      <span key={i} className="text-[12.5px] text-ink"><strong>{t(`role.${e.role}`)} · {t(`setting.${e.setting}`)}:</strong> {e.description}</span>
                    ))}
                    <span className={NOTE}>{t("conflictNote")}</span>
                  </span>
                ) : (
                  <>
                    <span className={k.description ? VALUE : "text-[13px] font-bold text-muted"}>{k.description ?? t("notDescribed")}</span>
                    {k.sources.length ? <span className={NOTE}>{k.sources.map((s) => t(`role.${s.role}`)).join(" · ")}</span> : null}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className={EYEBROW}>{t("sources")}</div>
        {profile ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {uniqueSources(profile).map((s) => (
              <li key={`${s.role}-${s.setting}-${s.observedAt}`} className="flex flex-wrap justify-between gap-x-2 text-xs">
                <span className="whitespace-nowrap font-bold text-ink">{t(`role.${s.role}`)} <span className="font-normal text-muted">· {t(`setting.${s.setting}`)}</span></span>
                <span className="whitespace-nowrap text-muted">{s.observedAtLabel ?? s.observedAt}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {profile?.pendingSources ? (
          <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-snug text-amber-900" role="note">
            {t("pendingObservations", { roles: profile.pendingSources.roles.map((r) => t(`role.${r}`)).join(", "), date: profile.pendingSources.invitedAtLabel ?? profile.pendingSources.invitedAt })}
          </div>
        ) : null}
        {!profile ? <p className="m-0 text-xs text-muted">{t(`pending.${coverage === "assessing" ? "assessing" : "not_started"}`)}</p> : null}
      </div>

      {profile?.supports.length ? (
        <div className="flex flex-col gap-1.5">
          <div className={EYEBROW}>{t("supports")}</div>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {profile.supports.map((s) => <li key={s} className="rounded-pill bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700">{s}</li>)}
          </ul>
        </div>
      ) : null}

      <p className="m-0 text-[11.5px] leading-relaxed text-muted-faint">{t("note")}</p>
      <div className="flex flex-col gap-1.5 rounded-[12px] bg-surface px-3 py-2.5">
        <div className={EYEBROW}>{tFour("howUsed")}</div>
        <p className="m-0 text-[12.5px] leading-snug text-ink">{profile?.howUsed ?? t("howUsedFallback")}</p>
      </div>
    </article>
  );
}
