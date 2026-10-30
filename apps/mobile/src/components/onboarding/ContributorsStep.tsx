import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { api } from "@mobile/shared";
import {
  CONTRIBUTOR_ROLES,
  PARENT_RELATIONSHIPS,
  THERAPIST_DISCIPLINES,
  buildSagaPayload,
  emptyInviteForm,
  isValidInviteEmail,
  type ContributorInviteForm,
} from "@/lib/onboarding/contributor-step";
import { journeyRoleFor } from "@/lib/journey/roles";
import { RoleBadge } from "@mobile/components/journey/JourneyChips";
import { parseDueDateInput } from "@mobile/lib/readinessDisplay";
import { GradientButton } from "@mobile/components/ui";

/**
 * Onboarding "Who should contribute?" station (web contributors-step parity,
 * board 1c). Policy invariants — the SAME shared, unit-tested form model
 * (@/lib/onboarding/contributor-step) the web page uses:
 *   - Default is NOTHING extra required ("just you is enough"): the form
 *     starts from emptyInviteForm(), whose `required` is FALSE (web parity —
 *     deliberately NOT the CareTeam screen's required-by-default). The one
 *     role-card exception is the guardian ("parent"), whose own parent
 *     assessment is pre-toggled to required by the shared contract.
 *   - Continue is always policy-valid with zero invites — skipping is
 *     identical to selecting nothing. It only blocks while a half-typed email
 *     would be silently dropped.
 *   - Every invite goes through the invite+require saga
 *     (api.inviteBaselineContributor → POST .../baseline-contributors) via
 *     buildSagaPayload, which sends `discipline` only for therapists.
 *   - HTTP 207 partial (res.data.partial) keeps the form values and shows the
 *     honest retry copy — re-sending completes the saga idempotently
 *     (same pattern as CareTeam).
 */

const ROLE_ICONS: Record<string, string> = { parent: "learners", teacher: "students", caregiver: "shield", therapist: "brain" };

/** Guardian relationship sub-type → message key (snake_case never interpolates into catalog keys). */
const RELATIONSHIP_KEY: Record<string, string> = {
  parent: "relationshipParent",
  legal_guardian: "relationshipLegalGuardian",
  step_parent: "relationshipStepParent",
  grandparent: "relationshipGrandparent",
};

type SendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; text: string }
  | { kind: "error"; text: string };

export function ContributorsStep({
  learnerId,
  who,
  onContinue,
}: {
  learnerId: string;
  who: string;
  onContinue: () => void;
}) {
  const t = useTranslations("parent.careTeam.step");
  const tr = useTranslations("team.roles");
  const tct = useTranslations("mobile.pages.careTeam");

  // The one legal starting state: nothing required, nothing pre-toggled.
  const [form, setForm] = React.useState<ContributorInviteForm>(() => emptyInviteForm());
  const [dueInput, setDueInput] = React.useState("");
  const [dueError, setDueError] = React.useState(false);
  const [invite, setInvite] = React.useState<SendState>({ kind: "idle" });
  const sending = invite.kind === "sending";

  const sendInvite = async () => {
    if (sending) return;
    const email = form.email.trim();
    if (!isValidInviteEmail(email)) {
      setInvite({ kind: "error", text: t("emailInvalid") });
      return;
    }
    const due = parseDueDateInput(dueInput);
    if (!due.ok) {
      setDueError(true);
      return;
    }
    setDueError(false);
    setInvite({ kind: "sending" });
    const res = await api.inviteBaselineContributor(
      learnerId,
      buildSagaPayload({
        role: form.role,
        email,
        required: form.required,
        dueAt: due.iso,
        discipline: form.discipline,
        relationship: form.relationship,
      }),
    );
    if (res.status !== "success" || !res.data) {
      setInvite({ kind: "error", text: t("inviteFailed") });
      return;
    }
    if (res.data.partial) {
      // One saga leg failed (HTTP 207) — honest partial state. The form KEEPS
      // its values: a retry with the same content completes idempotently.
      setInvite({ kind: "error", text: t("invitePartial") });
      return;
    }
    setInvite({ kind: "sent", text: form.required ? t("invitedRequired", { email }) : t("invited", { email }) });
    setForm(emptyInviteForm(form.role));
    setDueInput("");
  };

  const continueNow = () => {
    if (sending) return;
    // A half-typed email is never silently dropped (web canContinue parity).
    if (form.email.trim().length > 0) {
      setInvite({ kind: "error", text: t("continueBlocked") });
      return;
    }
    onContinue();
  };

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle", { name: who })}</Text>

      {/* Teaching empty state — the DEFAULT: nothing extra required. */}
      <View style={s.justYou}>
        <Icon name="check" size={16} color={C.teal} strokeWidth={2.6} />
        <View style={{ flex: 1 }}>
          <Text style={s.justYouTitle}>{t("justYouTitle")}</Text>
          <Text style={s.justYouBody}>{t("justYouBody", { name: who })}</Text>
        </View>
      </View>

      {/* Invite someone new */}
      <Text style={s.cardHead}>{t("inviteTitle")}</Text>

      <Text style={s.label}>{t("roleLabel")}</Text>
      <View style={{ gap: 9 }} accessibilityRole="radiogroup">
        {CONTRIBUTOR_ROLES.map((r) => {
          const on = form.role === r;
          return (
            <Pressable
              key={r}
              onPress={() =>
                setForm((f) => ({
                  ...f,
                  role: r,
                  discipline: r === "therapist" ? f.discipline : null,
                  relationship: r === "parent" ? f.relationship : null,
                  // Each role card re-derives its default: only a guardian is
                  // pre-toggled to required (design exception).
                  required: r === "parent",
                }))
              }
              disabled={sending}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on, disabled: sending }}
              style={[s.role, on && s.roleOn]}
            >
              <View style={[s.roleIcon, on && { backgroundColor: C.primaryWash }]}>
                <Icon name={ROLE_ICONS[r] ?? "learners"} size={17} color={on ? C.primary : C.slateMuted} />
              </View>
              <Text style={[s.roleLabel, on && { color: C.primary }]}>{r === "parent" ? t("roleParent") : tr(r)}</Text>
              {/* Same six-role identity system as web: a guardian card is
                  visibly ⬤ Guardian, never a caregiver wash. */}
              {journeyRoleFor(r) ? <RoleBadge role={journeyRoleFor(r)!} /> : null}
              {on ? <Icon name="check" size={16} color={C.primary} strokeWidth={2.6} /> : null}
            </Pressable>
          );
        })}
      </View>

      {/* Guardian-only block: full-access line, the distinct-from-caregiver
          rule, and the relationship sub-type picker (invite metadata). */}
      {form.role === "parent" ? (
        <View>
          <Text style={s.parentAccess}>{t("parentAccess")}</Text>
          <Text style={s.parentDistinct}>{t("parentDistinct")}</Text>
          <Text style={s.label}>{t("relationshipLabel")}</Text>
          <View style={s.wrap}>
            {PARENT_RELATIONSHIPS.map((rel) => {
              const on = form.relationship === rel;
              return (
                <Pressable
                  key={rel}
                  onPress={() => setForm((f) => ({ ...f, relationship: f.relationship === rel ? null : rel }))}
                  disabled={sending}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on, disabled: sending }}
                  style={[s.chip, on && s.chipOn]}
                >
                  <Text style={[s.chipText, on && s.chipTextOn]}>{t(RELATIONSHIP_KEY[rel])}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Therapist-only discipline picker — anchors the requirement. */}
      {form.role === "therapist" ? (
        <View>
          <Text style={s.label}>{t("disciplineLabel")}</Text>
          <View style={s.wrap}>
            {THERAPIST_DISCIPLINES.map((d) => {
              const on = form.discipline === d;
              const labelKey = `discipline${d.charAt(0).toUpperCase()}${d.slice(1)}`;
              return (
                <Pressable
                  key={d}
                  onPress={() => setForm((f) => ({ ...f, discipline: f.discipline === d ? null : d }))}
                  disabled={sending}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on, disabled: sending }}
                  style={[s.chip, on && s.chipOn]}
                >
                  <Text style={[s.chipText, on && s.chipTextOn]}>{t(labelKey)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Text style={s.label}>{t("emailLabel")}</Text>
      <TextInput
        value={form.email}
        onChangeText={(v) => {
          setInvite({ kind: "idle" });
          setForm((f) => ({ ...f, email: v }));
        }}
        editable={!sending}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholderTextColor={C.slateMutedLight}
        style={s.input}
        accessibilityLabel={t("emailLabel")}
      />

      {/* Required toggle — NEVER pre-toggled (starts false via emptyInviteForm). */}
      <Pressable
        onPress={() => setForm((f) => ({ ...f, required: !f.required }))}
        disabled={sending}
        accessibilityRole="switch"
        accessibilityState={{ checked: form.required, disabled: sending }}
        style={s.requiredRow}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.requiredLabel}>{t("requiredToggle")}</Text>
          <Text style={s.requiredNote}>{t("requiredNote", { name: who })}</Text>
        </View>
        <View style={[s.switchTrack, form.required && s.switchTrackOn]}>
          <View style={[s.switchThumb, form.required && s.switchThumbOn]} />
        </View>
      </Pressable>
      {form.role === "parent" && form.required ? (
        <Text style={s.parentConsequence}>{t("parentRequiredConsequence", { name: who })}</Text>
      ) : null}

      {/* Optional due date — plain YYYY-MM-DD, round-trip validated. */}
      <Text style={s.label}>{t("dueLabel")}</Text>
      <TextInput
        value={dueInput}
        onChangeText={(v) => {
          setDueInput(v);
          setDueError(false);
        }}
        editable={!sending}
        autoCapitalize="none"
        placeholder={tct("duePlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        style={[s.input, dueError && { borderColor: C.dangerBorder }]}
        accessibilityLabel={t("dueLabel")}
      />
      {dueError ? (
        <Text style={s.fieldError} accessibilityLiveRegion="polite">{tct("dueInvalid")}</Text>
      ) : null}

      <View style={{ marginTop: 14 }}>
        <GradientButton
          label={sending ? t("sending") : t("sendInvite")}
          icon="mail"
          onPress={sending || form.email.trim().length === 0 ? undefined : () => void sendInvite()}
          style={sending || form.email.trim().length === 0 ? { opacity: 0.55 } : undefined}
        />
      </View>

      {invite.kind === "sent" ? (
        <View style={s.sentRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
          <Text style={s.sentText}>{invite.text}</Text>
        </View>
      ) : null}
      {invite.kind === "error" ? (
        <Text style={s.error} accessibilityLiveRegion="polite">{invite.text}</Text>
      ) : null}

      {/* Continue / skip — the system minimum: "just you" is always enough. */}
      <View style={{ marginTop: 18 }}>
        <GradientButton label={t("continue")} onPress={continueNow} />
      </View>
      <Pressable onPress={sending ? undefined : onContinue} accessibilityRole="button" style={s.skipBtn}>
        <Text style={s.skipText}>{t("skip")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  justYou: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, padding: 13, marginTop: 8 },
  justYouTitle: { fontWeight: "800", fontSize: 14, color: C.teal },
  justYouBody: { fontSize: 12.5, color: C.slateInk2, fontWeight: "600", marginTop: 2, lineHeight: 18 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 17, color: C.slateInk, marginTop: 20 },
  label: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2, marginTop: 15, marginBottom: 9 },
  parentAccess: { fontWeight: "800", fontSize: 12.5, color: C.primary, marginTop: 12 },
  parentDistinct: { fontSize: 12.5, color: C.slateMuted, marginTop: 4, lineHeight: 18, fontFamily: FONT.adultRegular },
  parentConsequence: { marginTop: 8, backgroundColor: C.primaryWash, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: "700", color: C.primary, lineHeight: 17 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 9, minHeight: 40, justifyContent: "center" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontWeight: "800", fontSize: 13, color: C.slateInk2 },
  chipTextOn: { color: C.primary },
  role: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.md, padding: 12, minHeight: TARGET.min },
  roleOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  roleIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.slateBorderSoft, alignItems: "center", justifyContent: "center" },
  roleLabel: { flex: 1, fontWeight: "800", fontSize: 14.5, color: C.slateInk },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 14.5, color: C.slateInk, fontWeight: "600" },
  requiredRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 15, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.md, padding: 12, minHeight: TARGET.min },
  requiredLabel: { fontWeight: "800", fontSize: 13.5, color: C.slateInk },
  requiredNote: { fontSize: 11.5, color: C.slateMuted, marginTop: 2, lineHeight: 16 },
  switchTrack: { width: 44, height: 24, borderRadius: 12, backgroundColor: C.slateBorder, padding: 2, justifyContent: "center" },
  switchTrackOn: { backgroundColor: C.primary },
  switchThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.card, alignSelf: "flex-start" },
  switchThumbOn: { alignSelf: "flex-end" },
  fieldError: { marginTop: 6, fontSize: 12, fontWeight: "700", color: C.dangerInk },
  sentRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 10 },
  sentText: { flex: 1, color: C.teal, fontWeight: "800", fontSize: 12.5 },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 12 },
  skipBtn: { alignItems: "center", padding: 14, minHeight: TARGET.min, justifyContent: "center" },
  skipText: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
});
