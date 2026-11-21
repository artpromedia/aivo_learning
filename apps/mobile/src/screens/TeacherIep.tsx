import * as React from "react";
import { View, Pressable } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
import { BodyText, MetaText, ResultState, ScreenTitle, StatusBadge } from "@mobile/components/mobile-staff-caregiver";

/**
 * Teacher IEP caseload — fully native entry into the Living-IEP vertical.
 * Students WITH an IEP open the native read-only hub (IepLivingCanonical); students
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
      <ScreenTitle title={t("caseload.title")} subtitle={t("caseload.subtitle")} />
      <View style={{ marginBottom: SPACE.md, gap: SPACE.sm }}>
        <MobileButton testID="iep-create" label={t("create.cta")} icon="iep" onPress={() => goTo(null, "iep-create")} />
        {/* Classroom implementation inbox (design handoff 2026-09, Surface F):
            active-version duties, acknowledgments and observations over the
            canonical teacher projection; the same link the web caseload shows. */}
        <MobileButton variant="outline" label={t("caseload.implementationCta")} onPress={() => setScreen("implementation")} />
      </View>
      <ResultState
        r={students}
        isEmpty={(list) => list.length === 0}
        empty={{ title: t("caseload.empty") }}
        testID="iep-roster-state"
      >
        {(list) => (
          <View style={{ gap: SPACE.md }}>
            {list.map((student) => (
              <Pressable
                key={student.id}
                onPress={() => open(student)}
                accessibilityRole="button"
                accessibilityLabel={student.hasIep ? `${t("caseload.openIep")} · ${student.name}` : `${student.name} · ${t("caseload.noIep")}`}
              >
                <MobileCard>
                  <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                    <View style={{
                      alignItems: "center",
                      backgroundColor: C.primaryWash2,
                      borderRadius: RADIUS.card,
                      height: TARGET.min,
                      justifyContent: "center",
                      width: TARGET.min,
                    }}>
                      <BodyText style={{ fontFamily: FONT.bodyBold }}>{student.initials}</BodyText>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <BodyText numberOfLines={2}>{student.name}</BodyText>
                      <MetaText numberOfLines={2}>{student.focus}</MetaText>
                    </View>
                    <StatusBadge label={student.hasIep ? t("caseload.openIep") : t("caseload.noIep")} tone={student.hasIep ? "info" : "warn"} />
                    <Icon name="chevron" size={16} color={C.muted} />
                  </View>
                  {!student.hasIep && actionsFor === student.id ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginTop: SPACE.md }} accessibilityLiveRegion="polite">
                      <Pressable
                        onPress={() => goTo(student, "iep-create")}
                        accessibilityRole="button"
                        accessibilityLabel={`${t("create.authorCta")} · ${student.name}`}
                        style={{
                          alignItems: "center",
                          borderColor: C.border,
                          borderRadius: RADIUS.action,
                          borderWidth: 1,
                          flexDirection: "row",
                          gap: SPACE.xs,
                          minHeight: TARGET.min,
                          paddingHorizontal: SPACE.md,
                        }}
                      >
                        <Icon name="iep" size={15} color={C.primary} />
                        <Text style={{ color: C.primary, fontFamily: FONT.bodyBold, fontSize: 14 }}>{t("create.authorCta")}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => goTo(student, "iep-import")}
                        accessibilityRole="button"
                        accessibilityLabel={`${t("caseload.importIep")} · ${student.name}`}
                        style={{
                          alignItems: "center",
                          borderColor: C.border,
                          borderRadius: RADIUS.action,
                          borderWidth: 1,
                          flexDirection: "row",
                          gap: SPACE.xs,
                          minHeight: TARGET.min,
                          paddingHorizontal: SPACE.md,
                        }}
                      >
                        <Icon name="notes" size={15} color={C.primary} />
                        <Text style={{ color: C.primary, fontFamily: FONT.bodyBold, fontSize: 14 }}>{t("caseload.importIep")}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </MobileCard>
              </Pressable>
            ))}
          </View>
        )}
      </ResultState>
    </View>
  );
}
