import * as React from "react";
import { View, Text, TextInput, StyleSheet, Pressable } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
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
  const t = useTranslations("mobile.pages.provisionLearner");
  const errorText = useErrorText();
  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [guardianEmail, setGuardianEmail] = React.useState("");
  const [guardianName, setGuardianName] = React.useState("");
  const [zipCode, setZipCode] = React.useState("");
  const [country, setCountry] = React.useState("US");
  const [region, setRegion] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<NonNullable<Result["data"]> | null>(null);

  // Live curriculum preview — same resolver create-learner runs (debounced).
  const [preview, setPreview] = React.useState<NonNullable<Preview["data"]> | null>(null);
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
      setError(!name.trim() ? t("enterName") : t("enterGuardianEmail"));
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
    else setError(res.status === "error" ? errorText(res.error, t("provisionFailed")) : t("provisionFailed"));
  };

  if (result) {
    const g = result.provisioning?.guardian;
    return (
      <View>
        <BackLink onPress={() => setScreen("students")} />
        <Text style={s.title}>{t("addedTitle", { name: result.learner.name })}</Text>
        <Text style={s.sub}>{t("addedSub")}</Text>
        <Card>
          <Row k={t("curriculum")} v={result.learner.curriculumFramework || result.learner.districtName || t("resolvedFromLocation")} />
          {g ? (
            <Row
              k={t("guardian")}
              v={
                g.status === "invited" ? (g.emailSent ? t("guardianInvitedSent", { email: g.email ?? "" }) : t("guardianInvitedPending", { email: g.email ?? "" }))
                : g.status === "linked" ? t("guardianLinked", { email: g.email ?? "" })
                : t("guardianFailed", { email: g.email ?? "" })
              }
            />
          ) : null}
          <Row k={t("caseload")} v={t("joinedCaseload")} />
        </Card>
        <View style={{ marginTop: 16, gap: 10 }}>
          <GradientButton label={t("addAnother")} icon="students" onPress={() => { setResult(null); setName(""); setGrade(""); setGuardianEmail(""); setGuardianName(""); setZipCode(""); setRegion(""); }} />
          <OutlineButton label={t("backToStudents")} onPress={() => setScreen("students")} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <BackLink onPress={() => setScreen("students")} />
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      <Card>
        <Field label={t("learnerName")} required value={name} onChangeText={setName} placeholder={t("learnerNamePlaceholder")} editable={!busy} />
        <Field label={t("gradeOptional")} value={grade} onChangeText={setGrade} placeholder={t("gradePlaceholder")} editable={!busy} />
      </Card>

      <Text style={s.section}>{t("guardian")}</Text>
      <Card>
        <Field label={t("guardianEmail")} required value={guardianEmail} onChangeText={setGuardianEmail} placeholder={t("guardianEmailPlaceholder")} editable={!busy} email />
        {guardianEmail.length > 0 && !guardianValid ? <Text style={s.fieldErr}>{t("invalidEmail")}</Text> : null}
        <Field label={t("guardianNameOptional")} value={guardianName} onChangeText={setGuardianName} placeholder={t("optionalPlaceholder")} editable={!busy} />
        <Text style={s.hint}>{t("guardianHint")}</Text>
      </Card>

      <Text style={s.section}>{t("locationSection")}</Text>
      <Card>
        <Field label={t("zipLabel")} value={zipCode} onChangeText={setZipCode} placeholder={t("zipPlaceholder")} editable={!busy} />
        <Field label={t("countryLabel")} value={country} onChangeText={setCountry} placeholder="US" editable={!busy} />
        <Field label={t("regionLabel")} value={region} onChangeText={setRegion} placeholder={t("optionalPlaceholder")} editable={!busy} />
        {preview ? (
          <View style={s.preview}>
            <Text style={s.previewLabel}>{t("curriculumPreview")}</Text>
            <Text style={s.previewValue}>{preview.curriculumFramework || preview.districtName || t("countryDefault")}</Text>
          </View>
        ) : null}
        <Text style={s.hint}>{t("locationHint")}</Text>
      </Card>

      {error ? <View style={s.errBox}><Text style={s.errText}>{error}</Text></View> : null}

      <View style={{ marginTop: 16 }}>
        <GradientButton label={busy ? t("provisioning") : t("provisionLearner")} icon="students" onPress={submit} />
      </View>
    </View>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  const t = useTranslations("mobile.pages.provisionLearner");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ alignSelf: "flex-start", marginBottom: 6 }}>
      <Text style={s.back}>‹ {t("students")}</Text>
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
      <Text style={s.label}>{label}{required ? <Text style={{ color: C.dangerInkRose }}> *</Text> : null}</Text>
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
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 46, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  fieldErr: { color: C.dangerInkRose, fontWeight: "700", fontSize: 12.5, marginTop: -6, marginBottom: 8 },
  hint: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  preview: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 },
  previewLabel: { fontWeight: "800", fontSize: 11.5, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  previewValue: { fontWeight: "800", fontSize: 14.5, color: C.ink, marginTop: 2 },
  errBox: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorderSoft, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: C.dangerInkBrick, fontWeight: "800", fontSize: 13.5 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingVertical: 7 },
  rowK: { fontWeight: "800", fontSize: 12.5, color: C.muted },
  rowV: { fontWeight: "700", fontSize: 13.5, color: C.ink, flexShrink: 1, textAlign: "right" },
});
