import * as React from "react";
import { View, Text, Pressable, Modal, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, TUTOR_COLOR } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState, PermissionDenied } from "@mobile/components/StateKit";
import { HeadingText } from "@mobile/components/ui";

export function Stages({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.stages");
  const tc = useTranslations("mobile.actions");
  const r = useData<Tutor[]>(() => api.listTutorsForLearner("ava"), [], []);
  const [locked, setLocked] = React.useState<Tutor | null>(null);
  const cols = tablet ? 3 : 2;

  return (
    <View>
      <HeadingText style={{ fontSize: tablet ? 28 : 24, marginBottom: 3 }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: 14, color: C.muted, marginBottom: 16 }}>{t("sub")}</Text>

      <DataState<Tutor[]> r={r}>
        {(tutors) => (
          <View style={s.grid}>
            {tutors.map((tu) => {
              const color = TUTOR_COLOR[tu.id] || C.primary;
              return (
                <Pressable
                  key={tu.id}
                  onPress={() => (tu.unlocked ? setScreen("tutor") : setLocked(tu))}
                  accessibilityRole="button"
                  style={[s.card, { width: `${100 / cols - 3}%` }, !tu.unlocked && { opacity: 0.55 }]}
                >
                  <LinearGradient colors={[color, color + "CC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}>
                    <Text style={{ fontSize: 22 }}>{tu.emoji}</Text>
                    {!tu.unlocked ? <Text style={{ fontSize: 13 }}>🔒</Text> : tablet ? (
                      <View style={s.surface}><Text style={s.surfaceText}>{tu.surface.replace(/_/g, " ")}</Text></View>
                    ) : null}
                  </LinearGradient>
                  <View style={{ padding: 11 }}>
                    <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 14, color: C.ink }}>{tu.name}</Text>
                    <Text style={{ fontSize: 11.5, color: C.muted }}>{tu.subject}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

      <Modal visible={!!locked} transparent animationType="fade" onRequestClose={() => setLocked(null)}>
        <Pressable style={s.scrim} onPress={() => setLocked(null)}>
          <Pressable style={s.lockedSheet} onPress={() => {}}>
            <PermissionDenied title={t("locked.title")} body={t("locked.body")} />
            <Pressable onPress={() => setLocked(null)} style={s.lockedClose}>
              <Text style={{ fontWeight: "800", color: C.primary }}>{tc("close")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  card: { backgroundColor: "#fff", borderRadius: 16, overflow: "hidden", flexGrow: 1 },
  banner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 12 },
  surface: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: 9999, paddingHorizontal: 9, paddingVertical: 3 },
  surfaceText: { fontSize: 10.5, fontWeight: "800", color: "#fff", textTransform: "capitalize" },
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  lockedSheet: { backgroundColor: "#fff", borderRadius: 22, padding: 12, width: "100%", maxWidth: 360 },
  lockedClose: { alignItems: "center", padding: 14 },
});
