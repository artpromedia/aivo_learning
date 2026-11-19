"use client";

import { useTranslations } from "next-intl";
import type { LearnerSkillProgress as Skill } from "@/lib/lesson-shell/skill-progress";
import { subjectDisplayName } from "@/lib/subjects/canonical";

export function LearnerSkillProgress({ skills, partial }: { skills: Skill[]; partial?: boolean }) {
  const t = useTranslations("learner.progress");
  const subjectT = useTranslations("subjectNames");
  return (
    <section data-testid="learner-skill-progress" className="mt-4 space-y-2">
      <h2 className="text-base font-bold text-ink">{t("skillsTitle")}</h2>
      {skills.length > 0 && <ul className="space-y-2">
        {skills.map((skill) => <li key={JSON.stringify([skill.subject, skill.skillId])} className="rounded-lg border border-subtle p-3 text-sm text-ink">
          <span className="font-semibold">{skill.label ?? skill.skillId}</span>
          <span className="block text-muted">{subjectDisplayName(skill.subject, subjectT)}</span>
          <span className="block text-muted">{t(`skillsState.${skill.state}`)}</span>
        </li>)}
      </ul>}
      {(partial || skills.length === 0) && <p className="text-sm text-muted">{t(partial ? "skillsPartial" : "skillsEmpty")}</p>}
    </section>
  );
}
