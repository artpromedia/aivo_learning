import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { C } from "@mobile/theme";
import { useLearningExperienceAvailability, type LxExperience } from "@mobile/lib/learning-experience/capabilities";

type Variant = "learner" | "parent" | "teacher";
const routes: Record<Variant, Array<{ experience: LxExperience; key: string; path: string; screen: string }>> = {
  learner: [
    { experience: "projects", key: "links.projects", path: "/learner/projects", screen: "lx-projects" },
    { experience: "learnerVoice", key: "links.myGoals", path: "/learner/voice", screen: "lx-voice" },
    { experience: "projects", key: "portfolio.title", path: "/learner/portfolio", screen: "lx-portfolio" },
    { experience: "offlinePackages", key: "entryPoints.downloads", path: "/learner/downloads", screen: "lx-downloads" },
  ],
  parent: [
    { experience: "coLearning", key: "entryPoints.helpChildLearn", path: "/parent/co-learning", screen: "parent-co-learning" },
    { experience: "projects", key: "links.sharedWork", path: "/parent/portfolio", screen: "parent-lx-portfolio" },
    { experience: "learnerVoice", key: "links.supportRequests", path: "/parent/support-requests", screen: "parent-support-requests" },
  ],
  teacher: [
    { experience: "classroom", key: "entryPoints.teachClass", path: "/teacher/teach", screen: "teacher-teach" },
  ],
};

export function LxCapabilityLinks({ variant, learnerId }: { variant: Variant; learnerId?: string }) {
  const t = useTranslations("learningExperience");
  const { navigate, activeLearnerId } = useApp();
  const role = variant === "learner" ? "learner" : variant === "parent" ? "parent" : "teacher";
  const items = routes[variant];
  return (
    <View style={styles.container} accessibilityLabel={t(variant === "parent" ? "links.parentNavLabel" : "links.learnerNavLabel")}>
      {/* canonicalPath is the row's literal `path` ("/learner/projects", …) —
          the route-intent audit resolves it to the table above. */}
      {items.map(({ experience, key, path, screen }) => <CapabilityLink
          key={path}
          experience={experience}
          label={t(key)}
          onPress={() => navigate(screen, {
            intent: navIntent({
              canonicalPath: path,
              role,
              screen,
              parentDestination: variant === "parent" ? "home" : variant === "teacher" ? "home" : "work",
              ...(learnerId || activeLearnerId ? { learnerContext: learnerId ?? activeLearnerId } : {}),
            }),
          })}
        />)}
    </View>
  );
}

function CapabilityLink({ experience, label, onPress }: { experience: LxExperience; label: string; onPress: () => void }) {
  const available = useLearningExperienceAvailability(experience);
  if (!available) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.link}>
    <Text allowFontScaling style={styles.text}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  container: { gap: 8, paddingVertical: 12 },
  link: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.assistantWash },
  text: { fontSize: 16, fontWeight: "600", color: C.ink },
});
