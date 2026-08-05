import * as React from "react";
import { View, Text, Pressable, StyleSheet, Linking } from "react-native";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { getTeacherSyncCourses, type TeacherSyncCourse } from "@/lib/api/classroom-sync";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";

/**
 * Teacher Classroom Sync (ADR 0044, web /teacher/classroom-sync parity —
 * T1/T8). Phone scope: the course cards with pending-review counts and the
 * source links. The split-pane alignment inbox (bulk review, edit mapping)
 * is the desktop surface; both read the same tenant-scoped endpoints.
 */
export function TeacherClassroomSync({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("teacher.classroomSync");
  const courses = useData<TeacherSyncCourse[]>(() => getTeacherSyncCourses(), [], []);

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>

      <DataState<TeacherSyncCourse[]> r={courses} isEmpty={(d) => d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((course) => (
              <View key={course.id} style={[s.card, shadow(2)]}>
                <View style={s.cardHead}>
                  <View style={s.providerDot}>
                    <Text style={s.providerDotText}>
                      {(course.provider === "google_classroom" ? "G" : course.provider.charAt(0)).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={s.courseName}>{course.name}</Text>
                    <Text numberOfLines={1} style={s.courseSub}>
                      {course.aivoClassName ? t("mappedTo", { name: course.aivoClassName }) : t("notMapped")}
                    </Text>
                  </View>
                  {course.pendingReview > 0 ? (
                    <Text style={s.pending}>{t("pendingCount", { count: course.pendingReview })}</Text>
                  ) : (
                    <Text style={s.done}>✓</Text>
                  )}
                </View>
                {course.alternateUrl ? (
                  <Pressable
                    onPress={() => course.alternateUrl && Linking.openURL(course.alternateUrl)}
                    accessibilityRole="link"
                    accessibilityLabel={t("openAtSource")}
                    style={{ minHeight: TARGET.min, justifyContent: "center" }}
                  >
                    <Text style={s.link}>{t("openAtSource")} ↗</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <Text style={s.note}>{t("reviewOnWeb")}</Text>
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontFamily: FONT.adultRegular, fontSize: 13, color: C.muted, marginBottom: 12 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  providerDot: {
    width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.border,
    alignItems: "center", justifyContent: "center",
  },
  providerDotText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.muted },
  courseName: { fontFamily: FONT.adultBold, fontSize: 15, color: C.ink },
  courseSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 1 },
  pending: {
    fontFamily: FONT.adultBold, fontSize: 11.5, color: C.warnInk, backgroundColor: C.warnWash,
    borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, overflow: "hidden",
  },
  done: { fontFamily: FONT.adultBold, fontSize: 13, color: C.successInkGreen },
  link: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.primary, marginTop: 8 },
  note: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, textAlign: "center", marginTop: 10 },
});
