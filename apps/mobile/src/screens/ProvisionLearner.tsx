import * as React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { MobileButton, MobileCard, MobileField } from "@mobile/components/mobile-foundation";
import { ScreenTitle } from "@mobile/components/mobile-staff-caregiver";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { DirArrow } from "@mobile/components/DirArrow";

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
  const [country, setCountry] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<NonNullable<Result["data"]> | null>(null);
  const hasDraft = !result && [name, grade, guardianEmail, guardianName, zipCode, country, region].some((v) => v.trim().length > 0);
  useUnsavedChanges("provision-learner", hasDraft && !busy, t("unsavedDraft"));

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
        <ScreenTitle title={t("addedTitle", { name: result.learner.name })} subtitle={t("addedSub")} />
        <MobileCard>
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
        </MobileCard>
        <View style={{ marginTop: SPACE.md, gap: SPACE.sm }}>
          <MobileButton label={t("addAnother")} icon="students" onPress={() => { setResult(null); setName(""); setGrade(""); setGuardianEmail(""); setGuardianName(""); setZipCode(""); setRegion(""); }} />
          <MobileButton label={t("backToStudents")} variant="outline" onPress={() => setScreen("students")} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <BackLink onPress={() => setScreen("students")} />
      <ScreenTitle title={t("title")} subtitle={t("sub")} />

      <MobileCard>
        <Field testID="provision-learner-name" label={t("learnerName")} required initialValue={name} onChangeText={setName} placeholder={t("learnerNamePlaceholder")} editable={!busy} />
        <Field label={t("gradeOptional")} initialValue={grade} onChangeText={setGrade} placeholder={t("gradePlaceholder")} editable={!busy} />
      </MobileCard>

      <Text style={s.section}>{t("guardian")}</Text>
      <MobileCard>
        <Field testID="provision-learner-guardian-email" label={t("guardianEmail")} required initialValue={guardianEmail} onChangeText={setGuardianEmail} placeholder={t("guardianEmailPlaceholder")} editable={!busy} email />
        {guardianEmail.length > 0 && !guardianValid ? <Text style={s.fieldErr}>{t("invalidEmail")}</Text> : null}
        <Field label={t("guardianNameOptional")} initialValue={guardianName} onChangeText={setGuardianName} placeholder={t("optionalPlaceholder")} editable={!busy} />
        <Text style={s.hint}>{t("guardianHint")}</Text>
      </MobileCard>

      <Text style={s.section}>{t("locationSection")}</Text>
      <MobileCard>
        <Field label={t("zipLabel")} initialValue={zipCode} onChangeText={setZipCode} placeholder={t("zipPlaceholder")} editable={!busy} />
        <Field label={t("countryLabel")} initialValue={country} onChangeText={setCountry} placeholder="US" editable={!busy} />
        <Field label={t("regionLabel")} initialValue={region} onChangeText={setRegion} placeholder={t("optionalPlaceholder")} editable={!busy} />
        {preview ? (
          <View style={s.preview}>
            <Text style={s.previewLabel}>{t("curriculumPreview")}</Text>
            <Text style={s.previewValue}>{preview.curriculumFramework || preview.districtName || t("countryDefault")}</Text>
          </View>
        ) : null}
        <Text style={s.hint}>{t("locationHint")}</Text>
      </MobileCard>

      {error ? <View style={s.errBox}><Text style={s.errText}>{error}</Text></View> : null}

      <View style={{ marginTop: SPACE.md }}>
        <MobileButton testID="provision-learner-submit" label={busy ? t("provisioning") : t("provisionLearner")} icon="students" loading={busy} disabled={!canSubmit} onPress={submit} />
      </View>
    </View>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  const t = useTranslations("mobile.pages.provisionLearner");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ alignSelf: "flex-start", minHeight: TARGET.min, justifyContent: "center", marginBottom: SPACE.xs }}>
      <Text style={s.back}><DirArrow dir="back" variant="chevron" />{" "}{t("students")}</Text>
    </Pressable>
  );
}

function Field({
  label, initialValue, onChangeText, placeholder, editable, required, email, testID,
}: {
  label: string; initialValue: string; onChangeText: (t: string) => void; placeholder?: string;
  editable?: boolean; required?: boolean; email?: boolean; testID?: string;
}) {
  // Restore state on remount without re-sending edits to the native input.
  const [initialText] = React.useState(initialValue);
  return (
    <View style={{ marginBottom: SPACE.sm }}>
      <MobileField
        testID={testID}
        label={required ? `${label} *` : label}
        accessibilityLabel={label}
        defaultValue={initialText}
        onChangeText={onChangeText}
        editable={editable}
        placeholder={placeholder}
        autoCapitalize={email ? "none" : "sentences"}
        keyboardType={email ? "email-address" : "default"}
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
  back: { fontWeight: "800", fontSize: 14, color: C.muted },
  section: { fontWeight: "800", fontSize: 16, color: C.ink2, marginTop: SPACE.md, marginBottom: SPACE.sm },
  fieldErr: { color: C.dangerInkRose, fontWeight: "700", fontSize: 14, marginTop: -SPACE.sm, marginBottom: SPACE.sm },
  hint: { fontSize: 14, color: C.muted, marginTop: SPACE.xs },
  preview: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, marginBottom: SPACE.sm },
  previewLabel: { fontWeight: "800", fontSize: 12, color: C.muted, letterSpacing: 0.4 },
  previewValue: { fontWeight: "800", fontSize: 16, color: C.ink, marginTop: SPACE.xs },
  errBox: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorderSoft, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, marginTop: SPACE.md },
  errText: { color: C.dangerInkBrick, fontWeight: "800", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: SPACE.sm, paddingVertical: SPACE.xs },
  rowK: { fontWeight: "800", fontSize: 14, color: C.muted },
  rowV: { fontWeight: "700", fontSize: 14, color: C.ink, flexShrink: 1, textAlign: "right" },
});
