import * as React from "react";
import { View, Text, Pressable, Image, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { PendingInvite } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLearnerNames } from "@mobile/useLearnerNames";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { displayName } from "@mobile/presentation";
import { maskEmail } from "@mobile/screens/InviteGate";
import { statusFromResultEnvelope } from "@mobile/recoveryFor";
import { AivoWordmark } from "@mobile/components/AivoWordmark";
import {
  acceptInvitation,
  declineInvitation,
  resolveInvitationByToken,
} from "@/lib/api/wire/access";
import {
  acceptFailureState,
  classifyResolvedInvitation,
  pendingInviteFromResolved,
} from "@mobile/inviteResolution";

const CLOUD = require("@assets/cloud-coach.png");

const ROLE_LABEL: Record<PendingInvite["role"], string> = {
  parent: "roleParent",
  teacher: "roleTeacher",
  caregiver: "roleCaregiver",
  therapist: "roleTherapist",
};

const ROLE_PERMS: Record<PendingInvite["role"], string[]> = {
  parent: ["permParentAssessment", "permParentApprovals", "permMessages"],
  teacher: ["permTeacherProgress", "permTeacherIep", "permMessages"],
  therapist: ["permTherapistGoals", "permTherapistEvidence", "permMessages"],
  caregiver: ["permCaregiverProgress", "permCaregiverCalendar", "permMessages"],
};

/** Accept denials that need a specific recovery (mobile.pages.inviteGate.*). */
const ACCEPT_DENIAL_BODY = {
  verification_required: "verificationBody",
  wrong_account: "wrongAccountBody",
  reauth_required: "reauthBody",
  seat_limit: "seatLimitBody",
} as const;

/**
 * Care-team invitation acceptance (AcceptInvite.dc.html). Accepting signs in as the
 * invited role and hands off to the shared assessment for the child, so the
 * teacher / caregiver / therapist provides the SAME instrument the parent did.
 *
 * Real Track-2 flow: family-svc returns the PENDING invitations addressed to the
 * signed-in user's verified email via /api/family/collaboration/pending-invites.
 * Accept and Decline are both real, audited server mutations, scoped to exactly
 * one invitation: the deep link's single-use `token` when present, otherwise the
 * (role, learner) of the invitation shown on screen — never "all pending".
 */
export function AcceptInvite({ token, onAccept, onCancel }: { token?: string; onAccept: (role: PendingInvite["role"], learner: { id: string; name: string }) => void; onCancel: () => void }) {
  const t = useTranslations("mobile.pages.acceptInvite");
  const inviteT = useTranslations("mobile.pages.inviteGate");
  const { currentUser, logout, setPendingInviteToken } = useApp();
  const [resolutionState, setResolutionState] = React.useState<"loading" | "pending" | "consumed" | "expired" | "fallback" | "error">(token ? "loading" : "fallback");
  const [canonicalInvite, setCanonicalInvite] = React.useState<{ invite: PendingInvite; canonicalId: string } | null>(null);
  const legacy = useData<PendingInvite[]>(
    () => (token && resolutionState !== "fallback" ? Promise.resolve({ status: "success" as const, data: [] }) : api.listPendingInvites()),
    [resolutionState, token],
    [],
  );
  const invites =
    resolutionState === "pending" && canonicalInvite
      ? [canonicalInvite.invite]
      : resolutionState === "fallback"
        ? legacy.data ?? []
        : [];
  const loading = resolutionState === "loading" || (resolutionState === "fallback" && legacy.status === "loading");
  const error = resolutionState === "error" || (resolutionState === "fallback" && legacy.status === "error");
  // The learner's real name for the hand-off into the next surface. The invite
  // row carries only an id, and "Learner a1b2c3" is not a child's name — when
  // the profile read has not resolved we hand over a localized stand-in.
  const nameFor = useLearnerNames(invites.map((i) => i.learnerId));
  const [idx, setIdx] = React.useState(0);
  const v = invites[idx];

  React.useEffect(() => { if (idx >= invites.length) setIdx(0); }, [invites.length, idx]);

  // Account mismatch (DDR-0001 handoff §02.4): the invitation on screen was
  // addressed to a different account than the one signed in. Rendered only on
  // REAL data — family-svc disclosing the addressed email — never inferred.
  const mismatchEmail =
    v?.invitedEmail && currentUser?.email && v.invitedEmail.toLowerCase() !== currentUser.email.toLowerCase()
      ? v.invitedEmail
      : null;
  // Keep the token held THROUGH sign-out so the gate reopens this invitation
  // for the correct account. logout() clears the persisted holds; the
  // in-memory re-hold below survives it and re-persists (AppContext wrapper).
  const onSwitchAccount = () => {
    logout();
    if (token) setPendingInviteToken(token);
  };

  const [busy, setBusy] = React.useState<"accept" | "decline" | null>(null);
  const [acceptErr, setAcceptErr] = React.useState<string | null>(null);
  const [consumed, setConsumed] = React.useState(false);
  const [expired, setExpired] = React.useState(false);
  // Invitation-accepted confirmation (doc 04): the server confirmed the join;
  // the moment gets its own state (auth-invite-accepted) with ONE forward
  // action, so acceptance is a fact the learner sees — never a silent
  // navigation. The token/hold is consumed server-side by the accept.
  const [accepted, setAccepted] = React.useState<{ role: PendingInvite["role"]; learner: { id: string; name: string } } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    setCanonicalInvite(null);
    setConsumed(false);
    setExpired(false);
    if (!token) {
      setResolutionState("fallback");
      return () => {
        cancelled = true;
      };
    }
    setResolutionState("loading");
    void resolveInvitationByToken(token)
      .then((resolved) => {
        if (cancelled) return;
        const state = classifyResolvedInvitation(resolved);
        if (state === "pending" && resolved) {
          setCanonicalInvite({
            invite: pendingInviteFromResolved(resolved),
            canonicalId: resolved.invitation.id,
          });
        } else if (state === "consumed") {
          setConsumed(true);
        } else if (state === "expired") {
          setExpired(true);
        }
        setResolutionState(state);
      })
      .catch(() => {
        if (!cancelled) setResolutionState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const onAcceptPress = async () => {
    if (!v || busy) return;
    setBusy("accept");
    setAcceptErr(null);
    if (canonicalInvite) {
      try {
        await acceptInvitation(canonicalInvite.canonicalId, token);
        setBusy(null);
        setAccepted({ role: v.role, learner: { id: v.learnerId, name: displayName({ firstName: nameFor(v.learnerId) }, t("learnerFallback")) } });
      } catch (error) {
        setBusy(null);
        const failure = acceptFailureState(error);
        if (failure === "consumed") {
          setConsumed(true);
        } else if (failure === "expired") {
          setExpired(true);
        } else if (failure in ACCEPT_DENIAL_BODY) {
          setAcceptErr(inviteT(ACCEPT_DENIAL_BODY[failure as keyof typeof ACCEPT_DENIAL_BODY]));
        } else {
          setAcceptErr(t("acceptFailed"));
        }
      }
      return;
    }
    // Inspect the Result — a failed accept (expired invite, family-svc error)
    // must NOT hand the user into the learner flow as if they joined the team.
    const res = await api.acceptInvite(token, { role: v.role, learnerId: v.learnerId });
    setBusy(null);
    if (res.status !== "success" || (res.data?.accepted.length ?? 0) === 0) {
      // A 409 means the single-use invitation was already used — the honest
      // empty state, never the generic error (§02.4).
      if (statusFromResultEnvelope(res) === 409) {
        setConsumed(true);
        return;
      }
      setAcceptErr(t("acceptFailed"));
      return;
    }
    setAccepted({ role: v.role, learner: { id: v.learnerId, name: displayName({ firstName: nameFor(v.learnerId) }, t("learnerFallback")) } });
  };

  // Decline is a real server mutation (family-svc flips the row to DECLINED and
  // notifies the inviting parent) — never a silent local dismissal.
  const onDeclinePress = async () => {
    if (!v || busy) return;
    setBusy("decline");
    setAcceptErr(null);
    if (canonicalInvite) {
      try {
        await declineInvitation(canonicalInvite.canonicalId);
        setBusy(null);
        onCancel();
      } catch {
        setBusy(null);
        setAcceptErr(t("declineFailed"));
      }
      return;
    }
    const res = await api.declineInvite(token, { role: v.role, learnerId: v.learnerId });
    setBusy(null);
    if (res.status !== "success") {
      setAcceptErr(t("declineFailed"));
      return;
    }
    onCancel();
  };

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} testID="auth-invite-accept">
      <View style={s.top}>
        <AivoWordmark />
        <View style={s.secure}><Icon name="lock" size={13} color={C.slateMuted} /><Text style={s.secureText}>{t("secure")}</Text></View>
      </View>

      <View style={s.card}>
        <Image source={CLOUD} style={s.cloud} />
        {accepted ? (
          <View style={{ alignSelf: "stretch", alignItems: "center" }} testID="auth-invite-accepted" accessibilityLiveRegion="assertive">
            <Text style={s.title} accessibilityRole="header">{t("acceptedTitle")}</Text>
            <Text style={s.sub}>{t("acceptedSub", { role: t(ROLE_LABEL[accepted.role]) })}</Text>
            <Pressable
              onPress={() => onAccept(accepted.role, accepted.learner)}
              accessibilityRole="button"
              testID="auth-invite-accepted-continue"
              style={[s.cta, shadowPurple(10)]}
            >
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{t("acceptedCta")}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : loading ? (
          <View style={{ paddingVertical: 24 }}>
            <ActivityIndicator color={C.primary} />
            <Text style={[s.sub, { marginTop: 10 }]}>{t("loading")}</Text>
          </View>
        ) : error ? (
          <>
            <Text style={s.title}>{t("errorTitle")}</Text>
            <Text style={s.sub}>{t("errorSub")}</Text>
            <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>{t("backToSignIn")}</Text></Pressable>
          </>
        ) : expired ? (
          <View style={{ alignSelf: "stretch", alignItems: "center" }} testID="auth-invite-unavailable-expired">
            <Text style={s.title}>{inviteT("expiredTitle")}</Text>
            <Text style={s.sub}>{inviteT("expiredBody")}</Text>
            <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>{t("backToSignIn")}</Text></Pressable>
          </View>
        ) : consumed || !v ? (
          // Consumed single-use token and "nothing pending" share the same
          // honest empty presentation; the id names WHICH it is so a device
          // run classifies the state instead of guessing from copy.
          <View style={{ alignSelf: "stretch", alignItems: "center" }} testID={consumed ? "auth-invite-unavailable-consumed" : "auth-invite-empty"}>
            <Text style={s.title}>{t("emptyTitle")}</Text>
            <Text style={s.sub}>{t("emptySub")}</Text>
            <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>{t("backToSignIn")}</Text></Pressable>
          </View>
        ) : (
          <>
            <View style={s.pill}><Icon name="students" size={13} color={C.teal} /><Text style={s.pillText}>{t("invitedAs", { role: t(ROLE_LABEL[v.role]) })}</Text></View>
            <Text style={s.title}>{t("joinTitle")}</Text>
            <Text style={s.sub}>{t("joinSub")}</Text>

            {/* A guardian invitation states its scope BEFORE any child details. */}
            {v.role === "parent" ? (
              <View style={s.guardianScope} testID="auth-invite-guardian-scope">
                <Text style={s.guardianScopeText}>{t("guardianScope")}</Text>
              </View>
            ) : null}

            {mismatchEmail ? (
              <View style={s.mismatch} accessibilityLiveRegion="polite" testID="auth-invite-mismatch">
                <Text style={s.mismatchTitle}>{t("mismatchTitle")}</Text>
                <Text style={s.mismatchBody}>
                  {t("mismatchBody", { maskedEmail: maskEmail(mismatchEmail) ?? "", currentEmail: currentUser?.email ?? "" })}
                </Text>
                <Pressable onPress={onSwitchAccount} accessibilityRole="button" style={s.mismatchBtn}>
                  <Text style={s.mismatchBtnText}>{t("switchAccount")}</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={s.seeBox}>
              <Text style={s.seeHead}>{t("seeHead")}</Text>
              {ROLE_PERMS[v.role].map((line) => (
                <View key={line} style={s.seeRow}>
                  <Icon name="check" size={15} color={C.teal} strokeWidth={2.6} />
                  <Text style={s.seeText}>{t(line)}</Text>
                </View>
              ))}
            </View>

            <View style={s.emailBox}>
              <View style={s.emailIcon}><Icon name="mail" size={15} color={C.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.email}>{t("invitedAsShort", { role: t(ROLE_LABEL[v.role]) })}</Text>
                <Text style={s.expiry}>{v.invitedAt ? t("invitationSent", { date: new Date(v.invitedAt).toLocaleDateString() }) : t("pendingInvitation")}</Text>
              </View>
            </View>

            {acceptErr && <Text style={s.acceptErr} accessibilityLiveRegion="polite">{acceptErr}</Text>}
            <Pressable onPress={onAcceptPress} disabled={busy !== null} testID="auth-invite-accept-cta" accessibilityRole="button" accessibilityState={{ busy: busy === "accept" }} style={[s.cta, shadowPurple(10), busy && { opacity: 0.7 }]}>
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{busy === "accept" ? t("accepting") : t("acceptCta")}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={onDeclinePress} disabled={busy !== null} testID="auth-invite-decline-cta" accessibilityRole="button" accessibilityState={{ busy: busy === "decline" }} style={s.decline}>
              <Text style={s.declineText}>{busy === "decline" ? t("declining") : t("declineCta")}</Text>
            </Pressable>

            <View style={s.note}>
              <Icon name="shield" size={13} color={C.slateMuted} />
              <Text style={s.noteText}>{t("note")}</Text>
            </View>
          </>
        )}
      </View>

      {invites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          {invites.map((iv, i) => (
            <Pressable key={`${iv.role}-${iv.learnerId}`} onPress={() => setIdx(i)} style={[s.tab, idx === i && s.tabActive]}>
              <Text style={[s.tabText, idx === i && s.tabTextActive]}>{t(ROLE_LABEL[iv.role])}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 30 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  secure: { flexDirection: "row", alignItems: "center", gap: 6 },
  secureText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 22, alignItems: "center", ...shadow(10) },
  cloud: { width: 88, height: 88, resizeMode: "contain", marginBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.tealWash, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12 },
  pillText: { fontWeight: "800", fontSize: 12.5, color: C.teal },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  guardianScope: { alignSelf: "stretch", backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 13, marginTop: 14 },
  guardianScopeText: { fontSize: 12.5, color: C.slateInk2, fontWeight: "700", lineHeight: 18 },
  seeBox: { alignSelf: "stretch", backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 16, marginTop: 18 },
  seeHead: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 11 },
  seeRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  seeText: { fontSize: 14, color: C.slateInk2, fontWeight: "700" },
  emailBox: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 13, marginTop: 12 },
  emailIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  email: { fontWeight: "800", fontSize: 13.5, color: C.slateInk },
  expiry: { fontSize: 12, color: C.slateMuted, marginTop: 1 },
  cta: { alignSelf: "stretch", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  decline: { alignItems: "center", padding: 14 },
  declineText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  acceptErr: { color: C.dangerInk, fontSize: 13, textAlign: "center", marginBottom: 8 },
  mismatch: { alignSelf: "stretch", backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.md, padding: 14, marginTop: 14 },
  mismatchTitle: { fontWeight: "800", fontSize: 13.5, color: C.warnInk },
  mismatchBody: { fontSize: 12.5, color: C.warnInk, marginTop: 4, lineHeight: 18 },
  mismatchBtn: { alignSelf: "flex-start", marginTop: 10, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.md, paddingHorizontal: 12, minHeight: 44, justifyContent: "center" },
  mismatchBtnText: { fontWeight: "800", fontSize: 13, color: C.warnInk },
  note: { flexDirection: "row", gap: 9, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  noteText: { flex: 1, fontSize: 12, color: C.slateMuted, lineHeight: 17 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: "#fff", borderWidth: 1, borderColor: C.slateBorder },
  tabActive: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  tabTextActive: { color: "#fff" },
});
