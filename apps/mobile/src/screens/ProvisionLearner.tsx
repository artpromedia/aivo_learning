import * as React from "react";
import { View, Text, TextInput, StyleSheet, Pressable } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton, OutlineButton } from "@mobile/components/ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Result = Awaited<ReturnType<typeof api.provisionLearner>>;
type Preview = Awaited<ReturnType<typeof api.previewCurriculum>>;

/**
 * Teacher learner provisioning — the mobile equivalent of the web wizard
 * (`apps/web/.../teacher/learners/provision`). Calls the SAME shared
 * `api.provisionLearner` (identity-svc create-learner, admin actor), so the
 * learner is seat-enforced, curriculum-resolved, joined to the teacher's
 * caseload + classroom server-side, and the guardian is invited into the parent
 * assessment. Replaces the legacy `enrollLearner` quick-add for parity with web.
 */
export function ProvisionLearner() {
  const { setScreen } = useApp();
  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [guardianEmail, setGuardianEmail] = React.useState("");
  const [guardianName, setGuardianName] = React.useState("");
  const [zipCode, setZipCode] = React.useState("");
  const [country, setCountry] = React.useState("US");
  const [region, setRegion] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<Extract<Result, { status: "success" }>["data"] | null>(null);

  // Live curriculum preview — same resolver create-learner runs (debounced).
  const [preview, setPreview] = React.useState<Extract<Preview, { status: "success" }>["data"] | null>(null);
  React.useEffect(() => {
    const zip = zipCode.trim();
    const ctry = country.trim();
    if (!zip && !ctry) { setPreview(null); return; }
    let cancelled = false;
    const id = setTimeout(async () => {
      const res = await api.previewCurriculum({ zipCode: zip || undefined, country: ctry || undefined });
      if (!cancelled) setPreview(res.status === "success" ? res.data ?? null : null);
    }, 400);
    return () => { cancelled = true; clearTimeout(id); };
  }, [zipCode, country]);

  const guardianValid = EMAIL_RE.test(guardianEmail.trim());
  const canSubmit = name.trim().length > 0 && guardianValid && !busy;

  const submit = async () => {
    if (!canSubmit) {
      setError(!name.trim() ? "Enter the learner's name." : "Enter a valid guardian email.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await api.provisionLearner({
      name: name.trim(),
      gradeLevel: grade.trim() || undefined,
      guardianEmail: guardianEmail.trim().toLowerCase(),
      guardianName: guardianName.trim() || undefined,
      zipCode: zipCode.trim() || undefined,
      country: country.trim() || undefined,
      region: region.trim() || undefined,
    });
    setBusy(false);
    if (res.status === "success" && res.data) setResult(res.data);
    else setError(res.status === "error" ? res.error?.message ?? "Couldn't provision the learner." : "Couldn't provision the learner.");
  };

  if (result) {
    const g = result.provisioning?.guardian;
    return (
      <View>
        <BackLink onPress={() => setScreen("students")} />
        <Text style={s.title}>{result.learner.name} is added</Text>
        <Text style={s.sub}>Here's what happened next.</Text>
        <Card>
          <Row k="Curriculum" v={result.learner.curriculumFramework || result.learner.districtName || "Resolved from location"} />
          {g ? (
            <Row
              k="Guardian"
              v={
                g.status === "invited" ? `Invited ${g.email}${g.emailSent ? " (email sent)" : " (email pending)"}`
                : g.status === "linked" ? `Linked to existing account ${g.email}`
                : `Invite could not be sent to ${g.email}`
              }
            />
          ) : null}
          <Row k="Caseload" v="Joined your caseload & class" />
        </Card>
        <View style={{ marginTop: 16, gap: 10 }}>
          <GradientButton label="Add another" icon="students" onPress={() => { setResult(null); setName(""); setGrade(""); setGuardianEmail(""); setGuardianName(""); setZipCode(""); setRegion(""); }} />
          <OutlineButton label="Back to students" onPress={() => setScreen("students")} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <BackLink onPress={() => setScreen("students")} />
      <Text style={s.title}>Add a learner</Text>
      <Text style={s.sub}>Provision a learner and invite their guardian to complete onboarding. The learner joins your caseload automatically.</Text>

      <Card>
        <Field label="Learner name" required value={name} onChangeText={setName} placeholder="Jordan Rivera" editable={!busy} />
        <Field label="Grade (optional)" value={grade} onChangeText={setGrade} placeholder="Grade 3" editable={!busy} />
      </Card>

      <Text style={s.section}>Guardian</Text>
      <Card>
        <Field label="Guardian email" required value={guardianEmail} onChangeText={setGuardianEmail} placeholder="guardian@email.com" editable={!busy} email />
        {guardianEmail.length > 0 && !guardianValid ? <Text style={s.fieldErr}>Enter a valid email address.</Text> : null}
        <Field label="Guardian name (optional)" value={guardianName} onChangeText={setGuardianName} placeholder="Optional" editable={!busy} />
        <Text style={s.hint}>They'll get an invite to complete the parent assessment and help their child get started.</Text>
      </Card>

      <Text style={s.section}>Location</Text>
      <Card>
        <Field label="ZIP / postal code" value={zipCode} onChangeText={setZipCode} placeholder="e.g. 94016" editable={!busy} />
        <Field label="Country" value={country} onChangeText={setCountry} placeholder="US" editable={!busy} />
        <Field label="State / region (optional)" value={region} onChangeText={setRegion} placeholder="Optional" editable={!busy} />
        {preview ? (
          <View style={s.preview}>
            <Text style={s.previewLabel}>Curriculum preview</Text>
            <Text style={s.previewValue}>{preview.curriculumFramework || preview.districtName || "Country default"}</Text>
          </View>
        ) : null}
        <Text style={s.hint}>We'll match a curriculum from this location when the learner is created.</Text>
      </Card>

      {error ? <View style={s.errBox}><Text style={s.errText}>{error}</Text></View> : null}

      <View style={{ marginTop: 16 }}>
        <GradientButton label={busy ? "Provisioning…" : "Provision learner"} icon="students" onPress={submit} />
      </View>
    </View>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ alignSelf: "flex-start", marginBottom: 6 }}>
      <Text style={s.back}>‹ Students</Text>
    </Pressable>
  );
}

function Field({
  label, value, onChangeText, placeholder, editable, required, email,
}: {
  label: string; value: string; onChangeText: (t: string) => void; placeholder?: string;
  editable?: boolean; required?: boolean; email?: boolean;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}{required ? <Text style={{ color: "#E11D48" }}> *</Text> : null}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        placeholder={placeholder}
        placeholderTextColor={C.muted}
        autoCapitalize={email ? "none" : "sentences"}
        keyboardType={email ? "email-address" : "default"}
        accessibilityLabel={label}
        style={s.input}
      />
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowK}>{k}</Text>
      <Text style={s.rowV}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  back: { fontWeight: "800", fontSize: 13.5, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  section: { fontWeight: "800", fontSize: 13, color: C.ink2, marginTop: 16, marginBottom: 8 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 46, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  fieldErr: { color: "#E11D48", fontWeight: "700", fontSize: 12.5, marginTop: -6, marginBottom: 8 },
  hint: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  preview: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 },
  previewLabel: { fontWeight: "800", fontSize: 11.5, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  previewValue: { fontWeight: "800", fontSize: 14.5, color: C.ink, marginTop: 2 },
  errBox: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#F6CDCD", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: "#B42318", fontWeight: "800", fontSize: 13.5 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingVertical: 7 },
  rowK: { fontWeight: "800", fontSize: 12.5, color: C.muted },
  rowV: { fontWeight: "700", fontSize: 13.5, color: C.ink, flexShrink: 1, textAlign: "right" },
});
