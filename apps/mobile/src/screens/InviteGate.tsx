import { ACCESS, AccessSurface, access } from "@mobile/components/auth/accessStyles";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet, Linking } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { previewInvite, requestNewInvite, type InvitePreview, type InviteReason } from "@mobile/auth";
import { inviteHoldDisposition, UNAVAILABLE_TITLE, UNAVAILABLE_BODY } from "@mobile/inviteGateModel";
import { clearPendingInviteToken } from "@mobile/pendingLink";
import { apiUrl } from "@/lib/api/wire/base";

export { maskEmail } from "@mobile/inviteGateModel";

type GateState =
  | { k: "probing" }
  | { k: "identity"; invite: InvitePreview }
  | { k: "signin"; recognized: boolean }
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
  const tJourney = useTranslations("adultJourneys.transport");
  const [state, setState] = React.useState<GateState>({ k: "probing" });
  const [requested, setRequested] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");

  // A second link can arrive while the first one is still being checked.
  // Invalidate previous responses before they can clear the new secure hold
  // or advance the new token with the old recipient's identity.
  const currentProbe = React.useRef<symbol | null>(null);
  const identityHandler = React.useRef(onIdentityInvite);
  React.useLayoutEffect(() => { identityHandler.current = onIdentityInvite; }, [onIdentityInvite]);

  const probe = React.useCallback(async () => {
    const attempt = Symbol();
    currentProbe.current = attempt;
    setState({ k: "probing" });
    const r = await previewInvite(token);
    if (attempt !== currentProbe.current) return;
    if (r.ok) {
      setState({ k: "identity", invite: r.invite });
      identityHandler.current(r.invite);
      return;
    }
    // A terminal token (malformed/expired/consumed/revoked) must not
    // reappear as a gate on the next launch: settle the PERSISTED hold the
    // moment the outcome is named. The in-memory token stays for THIS gate
    // only — request-new still needs it — and dismissal drops that too.
    // Transient outcomes (offline/server error/rate limit) keep the hold so a
    // relaunch can retry. Never a global wipe: exactly one record.
    // Family workspace invitations are visible only to their signed-in recipient.
    // The public identity service can return the same 404 for those and an unknown link.
    if (r.reason === "collaboration" || (r.reason === "unknown" && r.status === 404) ||
        (r.reason === "invalid" && r.status === 400)) {
      setState({ k: "signin", recognized: r.reason === "collaboration" });
      return;
    }
    if (inviteHoldDisposition(r.reason) === "clear_hold") void clearPendingInviteToken();
    setState({ k: "unavailable", reason: r.reason, retryAfterSec: r.retryAfterSec });
  }, [token]);

  React.useLayoutEffect(() => {
    setRequested("idle");
    void probe();
    return () => { currentProbe.current = null; };
  }, [probe]);

  // Request-new is a real server mutation: it notifies the inviter and rotates
  // the token server-side. A failure says so — it never pretends to have sent
  // anything.
  const requestNew = async () => {
    if (requested === "sending") return;
    const attempt = currentProbe.current;
    setRequested("sending");
    const ok = await requestNewInvite(token);
    if (attempt !== currentProbe.current) return;
    setRequested(ok ? "sent" : "failed");
  };

  return (
    <MobileThemeProvider tone="adult">
    <AccessSurface.Provider value>
    <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" bottomOffset={24} contentContainerStyle={access.scroll} testID="auth-invite-gate">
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
            <Text style={s.body} accessibilityLiveRegion="polite">{t("openingInvitation")}</Text>
          </View>
        ) : state.k === "signin" ? (
          <View testID="auth-invite-gate-signin">
            <View style={s.bubble}><Icon name="mail" size={22} color={C.primary} /></View>
            <Text style={s.title} accessibilityRole="header">
              {state.recognized ? t("signInTitle") : tJourney("signInToCheck")}
            </Text>
            {state.recognized && <Text style={s.body}>{t("signInBody")}</Text>}
            <View style={s.cta}><MobileButton label={t("signInCta")} onPress={onSignIn} testID="auth-invite-gate-signin-cta" /></View>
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
              <View style={s.cta}><MobileButton label={t("tryAgain")} onPress={() => void probe()} testID="auth-invite-gate-retry" /></View>
            ) : (
              <View style={s.cta}>
                <MobileButton
                  label={requested === "sending" ? t("requesting") : requested === "sent" ? t("requestSent") : t("requestNew")}
                  onPress={() => void requestNew()}
                  disabled={requested === "sending" || requested === "sent"}
                  loading={requested === "sending"}
                  testID="auth-invite-gate-request-new"
                />
              </View>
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
    </KeyboardAwareScrollView>
    </AccessSurface.Provider>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  chrome: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12, alignSelf: "flex-end" },
  chromeText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  card: access.card,
  center: { alignItems: "center", paddingVertical: 26, gap: 10 },
  bubble: { width: 56, height: 56, borderRadius: 12, backgroundColor: C.primaryWash3, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 10 },
  title: access.title,
  body: { ...access.body, textAlign: "center", marginTop: 8 },
  detail: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.slateMutedLight, textAlign: "center", marginTop: 8 },
  cta: { marginTop: 20 },
  ghost: { alignItems: "center", paddingVertical: 13, minHeight: ACCESS.adultTarget, justifyContent: "center" },
  ghostText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  linkText: { fontWeight: "800", fontSize: 14, color: C.primary },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 14, textAlign: "center", marginTop: 10 },
  note: { flexDirection: "row", gap: 9, marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  noteText: { flex: 1, fontSize: 14, color: C.slateMuted, lineHeight: 20 },
});
