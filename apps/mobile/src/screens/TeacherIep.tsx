import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Avatar, Card, Tag } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/**
 * Teacher IEP caseload. Students WITH an IEP deep-link into the read-only
 * learner detail. Students WITHOUT one used to show an "Import IEP" tag whose
 * tap landed on the same read-only screen — a promise mobile cannot keep
 * (IEP import/authoring is web-only). The tag is now the non-actionable
 * "No IEP yet" and tapping the row toggles an inline notice pointing at the
 * web flow instead of dead-ending in learner detail.
 */
export function TeacherIep() {
  const { setDetail, setScreen } = useApp();
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  // Which no-IEP student's "author it on the web" notice is expanded, if any.
  const [noticeFor, setNoticeFor] = React.useState<string | null>(null);

  const open = (student: RosterStudent) => {
    if (student.hasIep) {
      setDetail({ kind: "learner", id: student.id, title: student.name });
      setScreen("learner-detail");
      return;
    }
    // Honest affordance: no IEP → nothing to open. Explain where the flow
    // actually lives (toggle, so a second tap dismisses).
    setNoticeFor((cur) => (cur === student.id ? null : student.id));
  };

  return (
    <View>
      <Text style={s.title}>IEP caseload</Text>
      <Text style={s.sub}>Open an enrolled learner's IEP profile. Importing or authoring a new IEP happens on the web.</Text>
      <DataState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 12 }}>
            {list.map((student) => (
              <Pressable
                key={student.id}
                onPress={() => open(student)}
                accessibilityRole="button"
                accessibilityLabel={student.hasIep ? `Open ${student.name}'s IEP` : `How to add an IEP for ${student.name}`}
              >
                <Card>
                  <View style={s.row}>
                    <Avatar text={student.initials} bg={student.avatarColor} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>{student.name}</Text>
                      <Text style={s.meta} numberOfLines={1}>{student.focus}</Text>
                    </View>
                    <Tag label={student.hasIep ? "Open IEP" : "No IEP yet"} tone={student.hasIep ? "info" : "warn"} />
                    <Icon name="chevron" size={16} color={C.slateMutedLight} />
                  </View>
                  {!student.hasIep && noticeFor === student.id ? (
                    <View style={s.notice} accessibilityLiveRegion="polite">
                      <Text style={s.noticeText}>
                        {`IEP import and authoring happen on the web. Open aivolearning.com on a computer to import or author ${student.name}'s IEP — it will show up here once it exists.`}
                      </Text>
                    </View>
                  ) : null}
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  // Amber notice matching the "warn" Tag tone (see components/ui TONE.warn).
  notice: { backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FDE68A", borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  noticeText: { color: "#B45309", fontWeight: "700", fontSize: 12.5, lineHeight: 18 },
});
