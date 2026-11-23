import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { C, FONT, RADIUS, TARGET, colorWithAlpha } from "@mobile/theme";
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
import { denialUpgradePrompt, sagaOutcome, type InviteUpgradePrompt } from "@/lib/invites/send-outcome";
import { useApp } from "@mobile/AppContext";
import { resolveDeepRoute } from "@mobile/routeParity";
import { journeyRoleFor } from "@/lib/journey/roles";
import { RoleBadge } from "@mobile/components/journey/JourneyChips";
import { parseDueDateInput } from "@mobile/lib/readinessDisplay";
import { MobileButton } from "@mobile/components/mobile-foundation";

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
 *   - HTTP 207 partial keeps the form values. A requirement-leg failure shows
 *     the honest retry copy (re-sending completes the saga idempotently); an
 *     invitation-leg plan/policy refusal shows the team.hub denial copy —
 *     nothing was created, so it is never called a half-finished invite. A
 *     role the plan doesn't include (e.g. a teacher on Free) is instead an
 *     upgrade prompt routing to Billing — never an error.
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
  | { kind: "error"; text: string }
  | { kind: "upgrade"; prompt: InviteUpgradePrompt; role: string };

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
  const thub = useTranslations("team.hub");
  const tseats = useTranslations("team.seats");
  const { navigate, setScreen } = useApp();

  // Web /parent/billing/upgrade?learnerId&plan parity: Billing's
  // useRouteIntent preselects the learner and the plan that adds the role.
  const goUpgrade = (plan: string) => {
    const resolved = resolveDeepRoute("parent", ["billing", "upgrade"], {
      query: { learnerId, plan },
      source: "internal_link",
    });
    if (resolved?.status === "match") navigate(resolved.intent.screen, { intent: resolved.intent });
    else setScreen("billing");
  };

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
    const outcome = sagaOutcome(
      await api.inviteBaselineContributor(
        learnerId,
        buildSagaPayload({
          role: form.role,
          email,
          required: form.required,
          dueAt: due.iso,
          discipline: form.discipline,
          relationship: form.relationship,
        }),
      ),
    );
    if (outcome.kind !== "complete") {
      // The form KEEPS its values: a true partial completes idempotently on
      // retry; a denial needs a different role or plan first.
      const prompt = outcome.kind === "denied" ? denialUpgradePrompt(outcome.denialKey, form.role, outcome.recommendedPlanId) : null;
      if (prompt) {
        setInvite({ kind: "upgrade", prompt, role: form.role });
        return;
      }
      const text =
        outcome.kind === "denied" ? thub(outcome.denialKey) : outcome.kind === "partial" ? t("invitePartial") : t("inviteFailed");
      setInvite({ kind: "error", text });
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
                <Icon name={ROLE_ICONS[r] ?? "learners"} size={17} color={on ? C.actionBg : C.slateMuted} />
              </View>
              <Text style={[s.roleLabel, on && { color: C.actionBg }]}>{r === "parent" ? t("roleParent") : tr(r)}</Text>
              {/* Same six-role identity system as web: a guardian card is
                  visibly ⬤ Guardian, never a caregiver wash. */}
              {journeyRoleFor(r) ? <RoleBadge role={journeyRoleFor(r)!} /> : null}
              {on ? <Icon name="check" size={20} color={C.actionBg} strokeWidth={1.75} /> : null}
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
        <MobileButton
          label={sending ? t("sending") : t("sendInvite")}
          icon="mail"
          loading={sending}
          disabled={form.email.trim().length === 0}
          onPress={() => void sendInvite()}
        />
      </View>

      {invite.kind === "sent" ? (
        <View style={s.sentRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={20} color={C.successInk} strokeWidth={1.75} />
          <Text style={s.sentText}>{invite.text}</Text>
        </View>
      ) : null}
      {invite.kind === "error" ? (
        <Text style={s.error} accessibilityLiveRegion="polite">{invite.text}</Text>
      ) : null}
      {invite.kind === "upgrade" ? (
        <View style={s.upgrade} testID="onboarding-contributors-upgrade" accessibilityLiveRegion="polite">
          <Text style={s.upgradeText}>{tseats(invite.prompt.messageKey, { role: tr(invite.role).toLowerCase() })}</Text>
          <MobileButton
            testID="onboarding-contributors-upgrade-cta"
            label={tseats("upgrade.cta")}
            variant="outline"
            onPress={() => goUpgrade(invite.prompt.plan)}
          />
        </View>
      ) : null}

      {/* Continue / skip — the system minimum: "just you" is always enough. */}
      <View style={{ marginTop: 18 }}>
        <MobileButton label={t("continue")} onPress={continueNow} />
      </View>
      <Pressable onPress={sending ? undefined : onContinue} accessibilityRole="button" style={s.skipBtn}>
        <Text style={s.skipText}>{t("skip")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  justYou: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.row, padding: 13, marginTop: 8 },
  justYouTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.successInk },
  justYouBody: { fontSize: 14, color: C.slateInk2, fontFamily: FONT.adult, marginTop: 2, lineHeight: 18 },
  cardHead: { fontFamily: FONT.heading, fontSize: 17, color: C.slateInk, marginTop: 20 },
  label: { fontFamily: FONT.adultBold, fontSize: 14, color: C.slateInk2, marginTop: 15, marginBottom: 9 },
  parentAccess: { fontFamily: FONT.adultBold, fontSize: 14, color: C.actionBg, marginTop: 12 },
  parentDistinct: { fontSize: 14, color: C.slateMuted, marginTop: 4, lineHeight: 18, fontFamily: FONT.adultRegular },
  parentConsequence: { marginTop: 8, backgroundColor: C.warmSoftBg, borderRadius: RADIUS.chip, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontFamily: FONT.adultBold, color: C.actionBg, lineHeight: 17 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.chip, paddingHorizontal: 13, paddingVertical: 9, minHeight: TARGET.min, justifyContent: "center" },
  chipOn: { borderColor: C.actionBg, backgroundColor: C.warmSoftBg },
  chipText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.slateInk2 },
  chipTextOn: { color: C.actionBg },
  role: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, padding: 12, minHeight: TARGET.min },
  roleOn: { borderColor: C.actionBg, backgroundColor: C.warmSoftBg },
  roleIcon: { width: 34, height: 34, borderRadius: RADIUS.chip, backgroundColor: C.slateBorderSoft, alignItems: "center", justifyContent: "center" },
  roleLabel: { flex: 1, fontFamily: FONT.adultBold, fontSize: 16, color: C.slateInk },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.row, paddingHorizontal: 14, height: 48, fontSize: 16, color: C.slateInk, fontFamily: FONT.adult },
  requiredRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 15, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, padding: 12, minHeight: TARGET.min },
  requiredLabel: { fontFamily: FONT.adultBold, fontSize: 14, color: C.slateInk },
  requiredNote: { fontSize: 14, color: C.slateMuted, marginTop: 2, lineHeight: 16 },
  switchTrack: { width: 44, height: 24, borderRadius: 12, backgroundColor: C.slateBorder, padding: 2, justifyContent: "center" },
  switchTrackOn: { backgroundColor: C.actionBg },
  switchThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.card, alignSelf: "flex-start" },
  switchThumbOn: { alignSelf: "flex-end" },
  fieldError: { marginTop: 6, fontSize: 12, fontFamily: FONT.adultBold, color: C.dangerInk },
  sentRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.row, paddingHorizontal: 13, paddingVertical: 10 },
  sentText: { flex: 1, color: C.successInk, fontFamily: FONT.adultBold, fontSize: 14 },
  error: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 13, marginTop: 12 },
  upgrade: { gap: 10, marginTop: 12, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: colorWithAlpha(C.actionBg, 0.25), borderRadius: RADIUS.row, paddingHorizontal: 13, paddingVertical: 12 },
  upgradeText: { color: C.slateInk, fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 19 },
  skipBtn: { alignItems: "center", padding: 14, minHeight: TARGET.min, justifyContent: "center" },
  skipText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.slateMuted },
});
