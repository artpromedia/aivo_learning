import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent } from "@mobile/shared";
import type { LearnerObservation as Observation } from "@/lib/api";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, GradientButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";

/**
 * Therapist session/support notes (§5.5). Wired to the shared
 * api.listObservations / api.createObservation (family-svc caregiver_observations,
 * role-tagged). Access is enforced server-side by verifyLearnerAccess — a
 * therapist only sees/writes notes for assigned learners. Picks the active
 * learner from the therapist's caseload.
 */
export function TherapistNotes() {
  const t = useTranslations("mobile.pages.therapistNotes");
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(""), [], []);
  const list = caseload.data ?? [];
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const learnerId = activeId ?? list[0]?.id ?? "";
  const learnerName = list.find((l) => l.id === learnerId)?.name ?? t("thisLearner");

  const notes = useData<Observation[]>(() => api.listObservations(learnerId), [learnerId], []);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);

  const save = async () => {
    const body = text.trim();
    if (busy || !body || !learnerId) {
      if (!body) setBanner(t("writeNoteFirst"));
      return;
    }
    setBusy(true);
    const r = await api.createObservation({ learnerId, notes: body, category: "Therapy" });
    setBusy(false);
    if (r.status === "success") {
      setText("");
      setBanner(t("noteSaved"));
      notes.reload();
    } else {
      setBanner(r.error?.message ?? t("saveFailed"));
    }
  };

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      {list.length > 1 ? (
        <View style={s.switchRow}>
          {list.map((l) => {
            const active = l.id === learnerId;
            return (
              <Pressable key={l.id} onPress={() => setActiveId(l.id)} style={[s.chip, active && s.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Text style={[s.chipText, active && s.chipTextActive]}>{l.name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

      <Card>
        <Text style={s.cardHead}>{t("newNoteFor", { name: learnerName })}</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          editable={!busy && !!learnerId}
          placeholder={t("placeholder")}
          placeholderTextColor={C.muted}
          accessibilityLabel={t("newSessionNoteFor", { name: learnerName })}
          // Contract id: iOS folds the label and placeholder into ONE
          // accessibility string, so the placeholder copy is not tappable there.
          testID="therapist-note-input"
          multiline
          style={s.input}
        />
        <View style={{ marginTop: 12 }}>
          <GradientButton label={busy ? t("saving") : t("saveNote")} icon="notes" onPress={save} />
        </View>
      </Card>

      <Text style={s.section}>{t("recentNotes")}</Text>
      <DataState<Observation[]> r={notes} isEmpty={(d) => !d || d.length === 0}>
        {(items) => (
          <View style={{ gap: 10 }}>
            {items.map((o) => (
              <Card key={o.id}>
                <View style={s.noteHead}>
                  <Text style={s.noteCat}>{o.category || t("defaultCategory")}</Text>
                  {o.date ? <Text style={s.noteDate}>{new Date(o.date).toLocaleDateString()}</Text> : null}
                </View>
                <Text style={s.noteBody}>{o.notes}</Text>
                {o.contributorRole ? <Text style={s.noteBy}>{t("by", { role: String(o.contributorRole).toLowerCase() })}</Text> : null}
              </Card>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  chipText: { fontWeight: "800", fontSize: 13, color: C.muted },
  chipTextActive: { color: C.primary },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  cardHead: { fontWeight: "800", fontSize: 14, color: C.ink2, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 96, fontSize: 14.5, color: C.ink, fontWeight: "600", textAlignVertical: "top" },
  section: { fontSize: 11, fontWeight: "800", color: C.muted, letterSpacing: 0.8, marginTop: 18, marginBottom: 10 },
  noteHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 5 },
  noteCat: { fontWeight: "800", fontSize: 12.5, color: C.primary },
  noteDate: { fontSize: 12, color: C.muted },
  noteBody: { fontSize: 14, color: C.ink2, fontWeight: "600", lineHeight: 20 },
  noteBy: { fontSize: 11.5, color: C.muted, marginTop: 6 },
});
