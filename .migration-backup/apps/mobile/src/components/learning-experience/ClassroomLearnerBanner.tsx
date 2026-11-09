import * as React from "react";
import { Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { getLearnerClassroomSession } from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import { lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Live-class state banner on the learner Today surface (TodayGate). */
export function ClassroomLearnerBanner() {
  const t = useTranslations("learningExperience");
  const classroomAvailable = useLearningExperienceAvailability("classroom");
  const [state, setState] = React.useState<string | null>(null);
  React.useEffect(() => { if (!classroomAvailable) return; void getLearnerClassroomSession().then((r) => setState(r.ok && r.data.active && r.data.state !== "working" ? r.data.state : null)); }, [classroomAvailable]);
  if (!state) return null;
  return <View accessibilityLabel={t(`classroom.effectiveStateValues.${state}`)} style={styles.notice}><Text style={styles.body}>{t(`classroom.effectiveStateValues.${state}`)}</Text></View>;
}
