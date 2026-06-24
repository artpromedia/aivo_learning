import * as React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, RosterStudent } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { Card, GradientButton } from "@mobile/components/ui";

/** Teacher home / class roster — REAL: getTeacherKpis + listStudentsForTeacher → LearnerDetail.
 *  On the roster (students) view, "Add student" enrolls a learner + invites the parent
 *  (Track 1) via api.enrollLearner, mirroring the web Students page. */
export function TeacherHome() {
  const { screen, setScreen, setDetail } = useApp();
  // The signed-in teacher is resolved from the Bearer token server-side; no id is passed.
  const kpis = useData<Kpi[]>(() => api.getTeacherKpis(), [], []);
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  const rosterView = screen === "students";
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  return (
    <View>
      <Text style={s.title}>{rosterView ? "My class" : "Welcome back"}</Text>
      <Text style={s.sub}>Your students' progress at a glance.</Text>
      {rosterView ? <AddStudent onAdded={() => students.reload()} /> : null}
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

/** Inline "Add student" form — Track 1: creates the learner + invites the parent in one step. */
function AddStudent({ onAdded }: { onAdded: () => void }) {
  const [openForm, setOpenForm] = React.useState(false);
  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [parentEmail, setParentEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);

  const reset = () => { setName(""); setGrade(""); setParentEmail(""); };

  const submit = async () => {
    const email = parentEmail.trim();
    if (busy || !name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setBanner("Enter a student name and a valid parent email.");
      return;
    }
    setBusy(true);
    const r = await api.enrollLearner({ learnerName: name.trim(), gradeLevel: grade.trim() || undefined, parentEmail: email });
    setBusy(false);
    if (r.status === "success") {
      setBanner(`${name.trim()} added — invite sent to ${email}.`);
      reset();
      setOpenForm(false);
      onAdded();
    } else {
      setBanner(r.error?.message ?? "Couldn't add the student — try again.");
    }
  };

  return (
    <View style={{ marginBottom: 14 }}>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}
      {!openForm ? (
        <GradientButton label="Add student" icon="students" onPress={() => { setBanner(null); setOpenForm(true); }} />
      ) : (
        <Card>
          <Text style={s.label}>Student name</Text>
          <TextInput value={name} onChangeText={setName} editable={!busy} placeholder="Robin Vega" placeholderTextColor={C.muted} style={s.input} />
          <Text style={[s.label, { marginTop: 12 }]}>Grade (optional)</Text>
          <TextInput value={grade} onChangeText={setGrade} editable={!busy} placeholder="Grade 3" placeholderTextColor={C.muted} style={s.input} />
          <Text style={[s.label, { marginTop: 12 }]}>Parent email</Text>
          <TextInput value={parentEmail} onChangeText={setParentEmail} editable={!busy} placeholder="parent@email.com" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" style={s.input} />
          <View style={{ marginTop: 14 }}>
            <GradientButton label={busy ? "Adding…" : "Add & invite parent"} icon="students" onPress={submit} />
          </View>
          <Text onPress={() => { setOpenForm(false); reset(); }} style={s.cancel}>Cancel</Text>
        </Card>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 46, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  cancel: { textAlign: "center", fontWeight: "800", fontSize: 13.5, color: C.muted, paddingVertical: 12 },
});
