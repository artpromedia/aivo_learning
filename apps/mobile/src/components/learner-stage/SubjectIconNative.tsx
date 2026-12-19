import * as React from "react";
import { View } from "react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { Icon } from "@mobile/icons";
import { normalizeSubjectId } from "@/lib/subjects/canonical";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";

export function subjectIconNameFor(subjectKey?: string | null, tutorId?: string | null, kind?: string | null): string {
  if (kind === "calm" || kind === "reset") return "calm";
  if (kind === "discovery") return "compass";
  const raw = subjectKey ?? (tutorId ? subjectKeyForTutor(tutorId) : null);
  const norm = raw ? normalizeSubjectId(raw) : null;
  switch (norm) {
    case "math":
      return "hash";
    case "science":
      return "brain";
    case "social-studies":
      return "syllabus";
    case "coding":
      return "code";
    case "speech":
      return "mic";
    case "social":
      return "heart";
    case "geography":
    case "world-languages":
      return "globe";
    case "music":
      return "music";
    case "physical-education":
      return "activity";
    case "engineering":
      return "wrench";
    case "executive-function":
    case "life":
      return "compass";
    case "art":
      return "palette";
    default:
      return "resources";
  }
}

export function SubjectIconBox({
  subjectKey,
  tutorId,
  kind,
  size = 52,
  locked = false,
}: {
  subjectKey?: string | null;
  tutorId?: string | null;
  kind?: string | null;
  size?: number;
  locked?: boolean;
}) {
  const palette = T.themes.light;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.25),
        borderWidth: 1,
        borderColor: palette.line,
        backgroundColor: palette.background,
        alignItems: "center",
        justifyContent: "center",
        opacity: locked ? 0.55 : 1,
      }}
    >
      <Icon
        name={subjectIconNameFor(subjectKey, tutorId, kind)}
        size={Math.max(18, Math.round(size * 0.48))}
        color={palette.ink}
      />
    </View>
  );
}
