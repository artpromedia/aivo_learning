import * as React from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet, Linking } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { previewInvite, requestNewInvite, type InvitePreview, type InviteReason } from "@mobile/auth";
import { maskEmail, inviteHoldDisposition, UNAVAILABLE_TITLE, UNAVAILABLE_BODY } from "@mobile/inviteGateModel";
import { clearPendingInviteToken } from "@mobile/pendingLink";
import { apiUrl } from "@/lib/api/wire/base";

export { maskEmail } from "@mobile/inviteGateModel";

type GateState =
  | { k: "probing" }
  | { k: "identity"; invite: InvitePreview }
  | { k: "signin"; maskedEmail: string | null }
  | { k: "unavailable"; reason: InviteReason; retryAfterSec?: number };

/**
 * Pre-auth invitation gate (DDR-0001). One surface for every well-formed token:
 *  • identity token   → the set-password Welcome screen (rendered by the caller)
 *  • collaboration    → sign-in required; the token stays held (P2) and is applied once
 *  • anything else    → the named unavailable state, with a real way forward
 * Nothing about a learner, school, district or family is disclosed here.
 */
export function InviteGate({
  token,
  onIdentityInvite,
  onSignIn,
  onBack,
}: {
  token: string;
  onIdentityInvite: (invite: InvitePreview) => void;
  onSignIn: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("mobile.pages.inviteGate");
  const [state, setState] = React.useState<GateState>({ k: "probing" });
  const [requested, setRequested] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");

  const probe = React.useCallback(async () => {
    setState({ k: "probing" });
    const r = await previewInvite(token);
    if (r.ok) {
      setState({ k: "identity", invite: r.invite });
      onIdentityInvite(r.invite);
      return;
    }
    // A terminal token (malformed/unknown/expired/consumed/revoked) must not
    // reappear as a gate on the next launch: settle the PERSISTED hold the
    // moment the outcome is named. The in-memory token stays for THIS gate
    // only — request-new still needs it — and dismissal drops that too.
    // Transient outcomes (offline/server error/rate limit) keep the hold so a
    // relaunch can retry. Never a global wipe: exactly one record.
    if (inviteHoldDisposition(r.reason) === "clear_hold") void clearPendingInviteToken();
    if (r.reason === "collaboration") {
      setState({ k: "signin", maskedEmail: null });
      return;
    }
    setState({ k: "unavailable", reason: r.reason, retryAfterSec: r.retryAfterSec });
  }, [token, onIdentityInvite]);

  React.useEffect(() => { void probe(); }, [probe]);

  // Request-new is a real server mutation: it notifies the inviter and rotates
  // the token server-side. A failure says so — it never pretends to have sent
  // anything.
  const requestNew = async () => {
    if (requested === "sending") return;
    setRequested("sending");
    const ok = await requestNewInvite(token);
    setRequested(ok ? "sent" : "failed");
  };

  return (
    <View style={s.wrap} testID="auth-invite-gate">
      <View style={s.chrome}>
        <Icon name="lock" size={13} color={C.slateMuted} />
        <Text style={s.chromeText}>{t("secure")}</Text>
      </View>

      <View style={s.card}>
        {state.k === "probing" ? (
          <View style={s.center} testID="auth-invite-gate-probing" accessibilityRole="summary" accessibilityLiveRegion="polite">
            <ActivityIndicator color={C.primary} />
            <Text style={s.body}>{t("probing")}</Text>
            {/* Doc 04: the ONE universal back action exists in EVERY branch —
                the probe may hang, and the learner must never be trapped
                behind it. Same id, same dismissal semantics, always last. */}
            <Pressable onPress={onBack} accessibilityRole="button" testID="auth-invite-back-to-sign-in" style={s.ghost}>
              <Text style={s.ghostText}>{t("returnToSignIn")}</Text>
            </Pressable>
          </View>
        ) : state.k === "identity" ? (
          // The caller swaps in WelcomeAccept on this callback; this is the one-frame
          // bridge, kept honest rather than blank.
          <View style={s.center}>
            <ActivityIndicator color={C.primary} />
            <Text style={s.body}>{t("openingInvitation")}</Text>
          </View>
        ) : state.k === "signin" ? (
          <View testID="auth-invite-gate-signin">
            <View style={s.bubble}><Icon name="mail" size={22} color={C.primary} /></View>
            <Text style={s.title} accessibilityRole="header">{t("signInTitle")}</Text>
            <Text style={s.body}>
              {state.maskedEmail ? t("signInBodyAddressed", { maskedEmail: state.maskedEmail }) : t("signInBody")}
            </Text>
            <Pressable onPress={onSignIn} accessibilityRole="button" testID="auth-invite-gate-signin-cta" style={[s.cta, shadowPurple(10)]}>
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{t("signInCta")}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={onBack} accessibilityRole="button" testID="auth-invite-back-to-sign-in" style={s.ghost}>
              <Text style={s.ghostText}>{t("returnToSignIn")}</Text>
            </Pressable>
            <View style={s.note}>
              <Icon name="shield" size={13} color={C.slateMuted} />
              <Text style={s.noteText}>{t("safetyNote")}</Text>
            </View>
          </View>
        ) : (
          <View testID={`auth-invite-unavailable-${state.reason}`}>
            <View style={[s.bubble, state.reason === "revoked" && { backgroundColor: C.dangerWashWarm }]}>
              <Icon name={state.reason === "offline" ? "refresh" : "sessions"} size={22}
                    color={state.reason === "revoked" ? C.dangerInk : C.primary} />
            </View>
            <Text style={s.title} accessibilityRole="header">{t(UNAVAILABLE_TITLE[state.reason])}</Text>
            <Text style={s.body}>{t(UNAVAILABLE_BODY[state.reason])}</Text>
            {state.retryAfterSec ? (
              <Text style={s.detail}>{t("retryAfter", { seconds: state.retryAfterSec })}</Text>
            ) : null}

            {state.reason === "offline" || state.reason === "server_error" || state.reason === "rate_limited" ? (
              <Pressable onPress={() => void probe()} accessibilityRole="button" testID="auth-invite-gate-retry" style={[s.cta, shadowPurple(10)]}>
                <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                  <Text style={s.ctaText}>{t("tryAgain")}</Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <Pressable onPress={() => void requestNew()} disabled={requested === "sending" || requested === "sent"}
                         accessibilityRole="button" testID="auth-invite-gate-request-new"
                         style={[s.cta, shadowPurple(10), (requested === "sending" || requested === "sent") && { opacity: 0.7 }]}>
                <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                  <Text style={s.ctaText}>
                    {requested === "sending" ? t("requesting") : requested === "sent" ? t("requestSent") : t("requestNew")}
                  </Text>
                </LinearGradient>
              </Pressable>
            )}
            {requested === "failed" ? (
              <Text style={s.error} accessibilityLiveRegion="assertive">{t("requestFailed")}</Text>
            ) : null}

            <Pressable onPress={onBack} accessibilityRole="button" testID="auth-invite-back-to-sign-in" style={s.ghost}>
              <Text style={s.ghostText}>{t("returnToSignIn")}</Text>
            </Pressable>
            <Pressable onPress={() => void Linking.openURL(apiUrl("/help/invitations")).catch(() => {})}
                       accessibilityRole="link" style={s.ghost}>
              <Text style={s.linkText}>{t("needHelp")}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", padding: 18 },
  chrome: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12, alignSelf: "flex-end" },
  chromeText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 22, ...shadow(10) },
  center: { alignItems: "center", paddingVertical: 26, gap: 10 },
  bubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primaryWash3, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 10 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.slateInk, textAlign: "center" },
  body: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  detail: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.slateMutedLight, textAlign: "center", marginTop: 8 },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  ghost: { alignItems: "center", paddingVertical: 13, minHeight: 44, justifyContent: "center" },
  ghostText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  linkText: { fontWeight: "800", fontSize: 13.5, color: C.primary },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13, textAlign: "center", marginTop: 10 },
  note: { flexDirection: "row", gap: 9, marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  noteText: { flex: 1, fontSize: 12, color: C.slateMuted, lineHeight: 17 },
});
