/**
 * D05 "Assigned to you" + stage progress/banner (§15/§16) — mobile parity
 * with web components/learner/assignments/AssignedToYou.tsx and
 * lesson-shell/AssignmentProgress|AssignmentChangedBanner. Cards deep-link
 * the stage intent with assignmentId + the version shown; prepare stays the
 * authority (409 → restart on currentVersion / withdrawn note).
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useData } from "@mobile/useData";
import { listLearnerAssignments, type LearnerAssignment } from "@/lib/api/lesson-shell";
import { formatDate } from "../i18n-format";
import { C as TC } from "@mobile/theme";

const C = { ink: TC.warmInk, soft: TC.warmInkSoft, cardBg: TC.slateBg, acc: TC.indigoMid, accSoft: TC.indigoWash, amber: TC.warnInk, amberBg: TC.warnWashAmber };

export function assignmentTutorSlug(a: LearnerAssignment): string {
  const snap = a.objectiveSnapshot as { tutorSlug?: string } | null;
  return typeof snap?.tutorSlug === "string" && snap.tutorSlug ? snap.tutorSlug : "nova";
}

export function AssignedToYou({
  learnerId,
  locale,
  t,
  onStart,
}: {
  learnerId: string;
  locale: string;
  t: (k: string, vars?: Record<string, string | number>) => string;
  onStart: (assignment: LearnerAssignment, tutorSlug: string) => void;
}) {
  const list = useData<LearnerAssignment[]>(() => listLearnerAssignments(learnerId), [learnerId], []);
  const items = (list.data ?? []).filter((a) => a.status === "active" || a.status === "withdrawn");
  if (items.length === 0) return null;
  return (
    <View style={s.section} accessibilityLabel={t("learner.assignments.section")}>
      <Text style={s.h2}>{t("learner.assignments.section")}</Text>
      {items.map((a) => {
        const withdrawn = a.status === "withdrawn";
        const due = a.dueAt ? formatDate(locale, a.dueAt) : null;
        const teacher = a.teacher?.displayName;
        return (
          <View key={a.id} style={s.card} testID={`assignment-card-${a.id}`}>
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={1}>
                {teacher ? t("learner.assignments.fromTeacher", { teacher }) : t("learner.assignments.fromSchool")}
              </Text>
              <Text style={s.sub} numberOfLines={1}>{a.title} · {a.subject}</Text>
              <Text style={s.meta}>
                {withdrawn ? t("learner.assignments.withdrawn")
                  : due ? t("learner.assignments.due", { date: due })
                  : t("learner.assignments.noDue")}
              </Text>
            </View>
            {withdrawn ? (
              <View style={s.pillOff} accessibilityState={{ disabled: true }}>
                <Text style={s.pillOffTxt}>{t("learner.assignments.nothingDue")}</Text>
              </View>
            ) : (
              <Pressable
                style={s.pill}
                accessibilityRole="button"
                testID={`assignment-start-${a.id}`}
                onPress={() => onStart(a, assignmentTutorSlug(a))}
              >
                <Text style={s.pillTxt}>{t("learner.assignments.start")}</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function AssignmentProgress({
  progress,
  t,
}: {
  progress: {
    warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null;
    assignment: { answered: number; total: number } | null;
  } | null;
  t: (k: string, vars?: Record<string, string | number>) => string;
}) {
  if (!progress || (!progress.warmup && !progress.assignment)) return null;
  return (
    <View style={s.progress} testID="assignment-progress">
      {progress.warmup ? (
        <Text style={s.meta} testID="assignment-progress-warmup">
          {t("learner.lesson.entryWarmup", { skill: progress.warmup.skill })}
        </Text>
      ) : null}
      {progress.assignment ? (
        <Text style={s.meta} testID="assignment-progress-count">
          {t("learner.lesson.entryAssignmentCount", {
            answered: progress.assignment.answered,
            total: progress.assignment.total,
          })}
        </Text>
      ) : null}
    </View>
  );
}

export function AssignmentChangedBanner({
  error,
  t,
  onRestart,
}: {
  error: { code: string; currentVersion?: number };
  t: (k: string, vars?: Record<string, string | number>) => string;
  onRestart?: () => void;
}) {
  const changed = error.code === "assignment_changed";
  return (
    <View style={s.banner} accessibilityRole="alert" testID="assignment-changed-banner">
      <Text style={s.bannerTitle}>
        {changed ? t("learner.lesson.entryChangedTitle") : t("learner.lesson.entryWithdrawnTitle")}
      </Text>
      <Text style={s.bannerBody}>
        {changed ? t("learner.lesson.entryChangedBody") : t("learner.lesson.entryWithdrawnBody")}
      </Text>
      {changed && error.currentVersion != null && onRestart ? (
        <Pressable style={s.bannerBtn} accessibilityRole="button" testID="assignment-changed-restart" onPress={onRestart}>
          <Text style={s.pillTxt}>{t("learner.lesson.entryChangedRestart")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  section: { marginTop: 12, borderRadius: 18, borderWidth: 2, borderColor: TC.indigoBorder, backgroundColor: C.accSoft, padding: 14 },
  h2: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, color: C.acc, marginBottom: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, borderColor: TC.indigoBorder, backgroundColor: C.cardBg, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 },
  title: { fontSize: 14, fontWeight: "800", color: C.ink },
  sub: { fontSize: 13, fontWeight: "700", color: C.soft },
  meta: { fontSize: 12, fontWeight: "700", color: C.soft },
  pill: { borderRadius: 999, backgroundColor: C.acc, paddingHorizontal: 16, paddingVertical: 9 },
  pillTxt: { color: TC.white, fontWeight: "800", fontSize: 13 },
  pillOff: { borderRadius: 999, backgroundColor: TC.slateLine, paddingHorizontal: 12, paddingVertical: 7 },
  pillOffTxt: { color: C.soft, fontWeight: "800", fontSize: 12 },
  progress: { flexDirection: "column", gap: 2, paddingHorizontal: 16, paddingTop: 4 },
  banner: { borderRadius: 14, borderWidth: 2, borderColor: TC.warnBorderBright, backgroundColor: C.amberBg, padding: 14, margin: 16 },
  bannerTitle: { fontSize: 14, fontWeight: "800", color: C.amber },
  bannerBody: { fontSize: 13, fontWeight: "700", color: C.amber, marginTop: 4 },
  bannerBtn: { marginTop: 8, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.amber, paddingHorizontal: 16, paddingVertical: 8 },
});
