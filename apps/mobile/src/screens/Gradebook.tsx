import { StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, SPACE, useSizeClass } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { MasteryMap, LessonRun } from "@mobile/shared";
import { useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations, type TFn } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
  resultState,
} from "@mobile/components/mobile-parent";

const SUBJECT_NAME: Record<string, string> = {
  math: "subjectMath",
  ela: "subjectEla",
  science: "subjectScience",
  history: "subjectHistory",
  coding: "subjectCoding",
  speech: "subjectSpeech",
};
const LEVEL_LABEL: Record<string, string> = {
  new: "levelNew",
  building: "levelBuilding",
  on_grade: "levelOnGrade",
  advanced: "levelAdvanced",
};
const STATUS_LABEL: Record<string, string> = {
  completed: "statusCompleted",
  in_progress: "statusInProgress",
  ready: "statusReady",
};
const whenLabel = (t: TFn, iso?: string) => {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { days });
};

function masteryTone(pct: number): "ok" | "warn" | "info" | "neutral" | "danger" {
  return pct >= 75 ? "ok" : pct >= 60 ? "info" : pct >= 40 ? "warn" : "danger";
}

function runTone(status: string): "ok" | "warn" | "info" | "neutral" {
  return status === "completed" ? "ok" : status === "in_progress" ? "info" : "neutral";
}

export function Gradebook({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("mobile.pages.gradebook");
  const learnerId = useSessionUserId();
  const sizeClass = useSizeClass();
  const wide = tablet ?? sizeClass !== "compact";
  const mastery = useData<MasteryMap | undefined>(
    () => api.getMasteryMap(learnerId),
    [learnerId],
    undefined as never,
  );
  const runs = useData<LessonRun[]>(
    () => api.listLessonRuns(learnerId),
    [learnerId],
    [],
  );
  const masteryState = resultState(mastery, {
    isEmpty: (data) => !data || data.bySubject.length === 0,
  });
  const runsState = resultState(runs, { isEmpty: (data) => !data || data.length === 0 });
  const recent = runs.status === "success" && runs.data
    ? [...runs.data]
      .filter((run) => run.status !== "ready")
      .sort((a, b) => (b.completedAt ?? b.startedAt ?? "").localeCompare(a.completedAt ?? a.startedAt ?? ""))
      .slice(0, 5)
    : [];
  const masteryPanelKind = masteryState.kind;
  const runsPanelKind = runsState.kind;

  return (
    <ParentPage
      title={t("myGrades")}
      subtitle={t("growingSub")}
      trailing={<BackToHome />}
      connection={masteryState.connection ?? runsState.connection}
    >
      <View style={[styles.columns, wide && styles.wideColumns]}>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{t("masteryBySubject")}</Text>
          {masteryPanelKind ? (
            <ParentResultPanel kind={masteryPanelKind} onRetry={masteryState.onRetry} />
          ) : mastery.status === "success" && mastery.data ? (
            <ListGroup testID="gradebook-mastery">
              {mastery.data.bySubject.map((subject) => (
                <ListGroupRow
                  key={subject.subject}
                  title={SUBJECT_NAME[subject.subject] ? t(SUBJECT_NAME[subject.subject]!) : subject.subject}
                  meta={LEVEL_LABEL[subject.level] ? t(LEVEL_LABEL[subject.level]!) : subject.level}
                  trailing={<StatusPill label={`${subject.pct}%`} tone={masteryTone(subject.pct)} />}
                />
              ))}
            </ListGroup>
          ) : null}
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{t("recentWork")}</Text>
          {runsPanelKind ? (
            <ParentResultPanel kind={runsPanelKind} onRetry={runsState.onRetry} />
          ) : (
            <ListGroup testID="gradebook-recent-work">
              {recent.map((run) => (
                <ListGroupRow
                  key={run.id}
                  title={run.title}
                  meta={whenLabel(t, run.completedAt ?? run.startedAt)}
                  trailing={
                    <StatusPill
                      label={t(STATUS_LABEL[run.status] ?? "statusUnknown")}
                      tone={runTone(run.status)}
                    />
                  }
                />
              ))}
            </ListGroup>
          )}
        </View>
      </View>
    </ParentPage>
  );
}

const styles = StyleSheet.create({
  columns: { gap: SPACE.md },
  wideColumns: { flexDirection: "row", alignItems: "flex-start" },
  section: { flex: 1, minWidth: 0, gap: SPACE.sm },
  sectionTitle: { color: C.ink, fontFamily: FONT.headingMd, fontSize: 18 },
});
