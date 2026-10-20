import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { C } from "@mobile/theme";
import { isLxEnabled, useLxCapabilities } from "@mobile/lib/learning-experience/capabilities";
import type { LxExperience } from "@mobile/lib/learning-experience/types";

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
  const capabilities = useLxCapabilities(learnerId ?? activeLearnerId ?? undefined);
  const visible = routes[variant].filter((item) => isLxEnabled(capabilities, item.experience));
  if (!visible.length) return null;
  return (
    <View style={styles.container} accessibilityLabel={t(variant === "parent" ? "links.parentNavLabel" : "links.learnerNavLabel")}>
      {visible.map((item) => (
        <Pressable
          key={item.path}
          accessibilityRole="button"
          accessibilityLabel={t(item.key)}
          onPress={() => navigate(item.screen, {
            intent: navIntent({
              canonicalPath: item.path,
              role,
              screen: item.screen,
              parentDestination: variant === "parent" ? "home" : variant === "teacher" ? "home" : "work",
              ...(learnerId || activeLearnerId ? { learnerContext: learnerId ?? activeLearnerId } : {}),
            }),
          })}
          style={styles.link}
        >
          <Text allowFontScaling style={styles.text}>{t(item.key)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8, paddingVertical: 12 },
  link: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.assistantWash },
  text: { fontSize: 16, fontWeight: "600", color: C.ink },
});
