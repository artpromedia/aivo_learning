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

export function TeacherIep() {
  const { currentUser, setDetail, setScreen } = useApp();
  const tenantId = currentUser?.tenantId ?? "family";
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(tenantId), [tenantId], []);

  const open = (student: RosterStudent) => {
    setDetail({ kind: "learner", id: student.id, title: student.name });
    setScreen("learner-detail");
  };

  return (
    <View>
      <Text style={s.title}>IEP caseload</Text>
      <Text style={s.sub}>Open an enrolled learner's IEP profile or import flow from the shared family service roster.</Text>
      <DataState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 12 }}>
            {list.map((student) => (
              <Pressable key={student.id} onPress={() => open(student)} accessibilityRole="button">
                <Card>
                  <View style={s.row}>
                    <Avatar text={student.initials} bg={student.avatarColor} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>{student.name}</Text>
                      <Text style={s.meta} numberOfLines={1}>{student.focus}</Text>
                    </View>
                    <Tag label={student.hasIep ? "Open IEP" : "Import IEP"} tone={student.hasIep ? "info" : "warn"} />
                    <Icon name="chevron" size={16} color={C.slateMutedLight} />
                  </View>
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
});
