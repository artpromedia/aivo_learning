import { View } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, SPACE } from "@mobile/theme";
import type { LearnerSkillProgress as Skill } from "@/lib/lesson-shell/skill-progress";
import { subjectDisplayName } from "@/lib/subjects/canonical";

export function LearnerSkillProgress({ skills, partial }: { skills: Skill[]; partial?: boolean }) {
  const t = useTranslations("learner.progress");
  const subjectT = useTranslations("subjectNames");
  return (
    <View testID="learner-skill-progress" style={{ gap: SPACE.sm }}>
      <Text accessibilityRole="header" style={{ color: C.ink, fontFamily: FONT.heading }}>{t("skillsTitle")}</Text>
      {skills.map((skill) => <View key={JSON.stringify([skill.subject, skill.skillId])} style={{ paddingVertical: SPACE.sm }}>
        <Text style={{ color: C.ink, fontFamily: FONT.body }}>{skill.label ?? skill.skillId}</Text>
        <Text style={{ color: C.muted, fontFamily: FONT.body }}>{subjectDisplayName(skill.subject, subjectT)}</Text>
        <Text style={{ color: C.muted, fontFamily: FONT.body }}>{t(`skillsState.${skill.state}`)}</Text>
      </View>)}
      {(partial || skills.length === 0) && <Text style={{ color: C.muted, fontFamily: FONT.body }}>{t(partial ? "skillsPartial" : "skillsEmpty")}</Text>}
    </View>
  );
}
