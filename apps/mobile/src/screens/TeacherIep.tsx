import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState, EmptyState } from "@mobile/components/StateKit";
import { Avatar, Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/**
 * Teacher IEP caseload — fully native entry into the Living-IEP vertical.
 * Students WITH an IEP open the native Living-IEP hub (IepLiving); students
 * WITHOUT one get real, on-device actions: author a draft from scratch
 * (IepCreate wizard) or import an existing document (IepImport review flow).
 * The old deferral notice that pointed teachers at the website is gone —
 * both flows run against the same /api/iep/* backend the web app uses.
 */
export function TeacherIep() {
  const t = useTranslations("iep");
  const { setDetail, setScreen } = useApp();
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  // Which no-IEP student's author/import action row is expanded, if any.
  const [actionsFor, setActionsFor] = React.useState<string | null>(null);

  const goTo = (student: RosterStudent | null, screen: "iep-living" | "iep-create" | "iep-import") => {
    setDetail(student ? { kind: "learner", id: student.id, title: student.name } : null);
    setScreen(screen);
  };

  const open = (student: RosterStudent) => {
    if (student.hasIep) {
      goTo(student, "iep-living");
      return;
    }
    // No IEP yet → expand the real native actions (a second tap collapses).
    setActionsFor((cur) => (cur === student.id ? null : student.id));
  };

  return (
    <View testID="iep-root">
      <Text style={s.title}>{t("caseload.title")}</Text>
      <Text style={s.sub}>{t("caseload.subtitle")}</Text>
      <View style={{ marginBottom: 14, gap: 8 }}>
        <GradientButton testID="iep-create" label={t("create.cta")} icon="iep" onPress={() => goTo(null, "iep-create")} />
        {/* Classroom implementation inbox (design handoff 2026-09, Surface F):
            active-version duties, acknowledgments and observations over the
            canonical teacher projection; the same link the web caseload shows. */}
        <OutlineButton label={t("caseload.implementationCta")} onPress={() => setScreen("implementation")} />
      </View>
      {/* isEmpty is handled inside children so the empty state carries the
          localized caseload copy instead of the generic one. */}
      <DataState<RosterStudent[]> r={students} isEmpty={() => false}>
        {(list) =>
          !list || list.length === 0 ? (
            <EmptyState title={t("caseload.empty")} />
          ) : (
            <View style={{ gap: 12 }}>
              {list.map((student) => (
                <Pressable
                  key={student.id}
                  onPress={() => open(student)}
                  accessibilityRole="button"
                  accessibilityLabel={student.hasIep ? `${t("caseload.openIep")} · ${student.name}` : `${student.name} · ${t("caseload.noIep")}`}
                >
                  <Card>
                    <View style={s.row}>
                      <Avatar text={student.initials} bg={student.avatarColor} size={44} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.name} numberOfLines={1}>{student.name}</Text>
                        <Text style={s.meta} numberOfLines={1}>{student.focus}</Text>
                      </View>
                      <Tag label={student.hasIep ? t("caseload.openIep") : t("caseload.noIep")} tone={student.hasIep ? "info" : "warn"} />
                      <Icon name="chevron" size={16} color={C.slateMutedLight} />
                    </View>
                    {!student.hasIep && actionsFor === student.id ? (
                      <View style={s.actionsWrap} accessibilityLiveRegion="polite">
                        <Pressable
                          onPress={() => goTo(student, "iep-create")}
                          accessibilityRole="button"
                          accessibilityLabel={`${t("create.authorCta")} · ${student.name}`}
                          style={s.actionBtn}
                        >
                          <Icon name="iep" size={15} color={C.primary} />
                          <Text style={s.actionText}>{t("create.authorCta")}</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => goTo(student, "iep-import")}
                          accessibilityRole="button"
                          accessibilityLabel={`${t("caseload.importIep")} · ${student.name}`}
                          style={s.actionBtn}
                        >
                          <Icon name="notes" size={15} color={C.primary} />
                          <Text style={s.actionText}>{t("caseload.importIep")}</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </Card>
                </Pressable>
              ))}
            </View>
          )
        }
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
  actionsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.primaryWash2, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9 },
  actionText: { color: C.primary, fontWeight: "800", fontSize: 12.5 },
});
