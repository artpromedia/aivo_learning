"use client";

/**
 * SELProfileCard — the social-emotional section (D01 16 / 1b). SEL is
 * described, never scored: `SelProfile` carries no numeric field by type, so
 * this card can render no grade, emotional age, IQ or diagnosis.
 *
 * With no governed SEL producer in production today, the family view serves
 * `selProfile: null`, so this card renders the typed PENDING body chosen by the
 * area's coverage state — never simulated data. When a profile IS present, a
 * skill with no description reads "Not yet described" (never invented), and a
 * conflict keeps BOTH reports side by side — never averaged.
 *
 * Accessibility (24): skills are a `dl`; a conflict is two visible entries with
 * their roles; strengths/supports are visible-text chips (never colour alone).
 */
import { useTranslations, useFormatter } from "next-intl";
import { Users } from "lucide-react";
import type { CoverageState, SelProfile, SelSkill } from "@aivo/aivo-intelligence-contracts";

const PENDING_BODY: Record<string, "not_started" | "assessing" | "unsupported" | "provisional"> = {
  not_started: "not_started",
  assessing: "assessing",
  insufficient: "assessing",
  provisional: "provisional",
  unsupported: "unsupported",
  inaccessible: "unsupported",
  deferred: "unsupported",
  sufficient: "not_started",
};

function Header() {
  const t = useTranslations("parent.learningProfile.sel");
  return (
    <div className="flex items-center gap-2">
      <span className="size-2.5 shrink-0 rounded-full bg-tutor-harmony" aria-hidden />
      <div>
        <div className="text-[14px] font-extrabold text-ink">{t("title")}</div>
        <div className="text-[11.5px] text-muted-faint">{t("badge")}</div>
      </div>
    </div>
  );
}

function Chips({ items, tone }: { items: string[]; tone: "strength" | "support" }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {items.map((item, i) => (
        <span
          key={`${item}-${i}`}
          className={
            tone === "strength"
              ? "rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700"
              : "rounded-pill bg-violet-50 px-2 py-0.5 text-[11px] font-extrabold text-violet-700"
          }
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function SkillRow({ skill }: { skill: SelSkill }) {
  const t = useTranslations("parent.learningProfile.sel");
  const format = useFormatter();
  return (
    <div className="rounded-[10px] bg-surface px-3 py-2">
      <div className="text-[12.5px] font-extrabold text-ink">{t(`skillLabels.${skill.key}`)}</div>
      {skill.conflict ? (
        <div className="mt-1">
          <div className="mb-1 inline-flex items-center rounded-pill bg-orange-50 px-2 py-0.5 text-[10.5px] font-extrabold text-orange-700">
            {t("conflictNote")}
          </div>
          <div className="flex flex-col gap-1">
            {skill.conflict.entries.map((e, i) => (
              <p key={i} className="text-[12px] text-ink-2">
                <span className="font-extrabold">{t(`roleLabels.${e.role}`)} · {t(`settingLabels.${e.setting}`)}: </span>
                {e.description}
              </p>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-0.5 text-[12px] text-ink-2">{skill.description ?? t("notDescribed")}</p>
      )}
      {skill.sources.length > 0 && (
        <ul className="mt-1 flex flex-col gap-0.5">
          {skill.sources.map((s, i) => (
            <li key={i} className="text-[11px] text-muted-faint">
              {t("sourceLine", {
                role: t(`roleLabels.${s.role}`),
                setting: t(`settingLabels.${s.setting}`),
                date: format.dateTime(new Date(s.observedAt), { dateStyle: "medium" }),
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SELProfileCard({
  profile,
  coverage,
}: {
  profile: SelProfile | null;
  coverage: CoverageState | null;
}) {
  const t = useTranslations("parent.learningProfile.sel");

  if (!profile) {
    const key = PENDING_BODY[coverage ?? "not_started"] ?? "not_started";
    return (
      <div data-area="sel" data-sel-state={key} className="rounded-[16px] border border-default bg-card p-4 shadow-card">
        <Header />
        <div className="mt-3 rounded-[12px] border border-dashed border-subtle bg-surface p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
            <Users className="size-4 text-muted-strong" aria-hidden />
            {t(`pending.${key}.title`)}
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{t(`pending.${key}.body`)}</p>
        </div>
      </div>
    );
  }

  const undescribed = profile.skills.some((s) => s.description === null && !s.conflict);

  return (
    <div data-area="sel" data-sel-state="described" className="rounded-[16px] border border-default bg-card p-4 shadow-card">
      <Header />
      {profile.strengths.length > 0 && (
        <div className="mt-2.5">
          <div className="text-[12px] font-extrabold text-ink-2">{t("strengths")}</div>
          <Chips items={profile.strengths} tone="strength" />
        </div>
      )}
      <div className="mt-3">
        <div className="text-[12px] font-extrabold text-ink-2">{t("skills")}</div>
        <div className="mt-1 flex flex-col gap-2">
          {profile.skills.map((s) => (
            <SkillRow key={s.key} skill={s} />
          ))}
        </div>
      </div>
      {undescribed && <p className="mt-2 text-[11.5px] leading-relaxed text-amber-700">{t("pendingObservations")}</p>}
      {profile.supports.length > 0 && (
        <div className="mt-3">
          <div className="text-[12px] font-extrabold text-ink-2">{t("supports")}</div>
          <Chips items={profile.supports} tone="support" />
        </div>
      )}
      {profile.learnerTaskEvidence && (
        <p className="mt-2 text-[11.5px] text-muted-faint">
          {t("tasksResponded", { count: profile.learnerTaskEvidence.tasksResponded })}
        </p>
      )}
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted-faint">{t("note")}</p>
    </div>
  );
}
