import { ACCESS, access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { View, Pressable, Image, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, ART } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { resendMfa, type InvitePreview, type MfaMethod } from "@mobile/auth";
import { InviteGate } from "@mobile/screens/InviteGate";
import {
  loadDeviceFamily,
  pairedDeviceFamily,
  loadDeviceFamilyOutcome,
  type DeviceFamily,
  type FamilyMemoryOutcome,
} from "@mobile/familyDevice";
import { PinGate } from "@mobile/screens/PinGate";
import { FocusDeviceSetup } from "@mobile/screens/FocusDeviceSetup";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";
import { initialsFor } from "@mobile/presentation";
import { WelcomeAccept } from "@mobile/screens/WelcomeAccept";
import { MfaVerify, ForgotPassword, ResetPassword, Signup } from "@mobile/screens/AuthScreens";
import { startSsoForEmail } from "@mobile/sso";
import { clerkEnabled, consumeSignInLinkHint, onSignInLinkHint, shouldOpenLegacyDoor, type SignInLinkHint } from "@mobile/authProvider";
import { AccountInvitation } from "./AccountInvitation";
import { AccountEntry } from "./AccountEntry";
import { accountEntryEnabled } from "@mobile/accountEntry";
import { learnerPinErrorCopy } from "@mobile/lib/learnerPinErrorCopy";
import { ClerkAdultAuth } from "@mobile/screens/ClerkAuth";
import { PreAuthLanguageOverlay } from "@mobile/components/LanguageSheet";
import { CloudCoachArt } from "@mobile/components/CloudCoachArt";

/**
 * Every signed-out surface carries the anonymous language control (unified-i18n
 * Wave 7): a floating globe pill that opens the contract-registry picker,
 * applies immediately via the LocaleProvider, persists to SecureStore, and
 * works fully offline — no account request. The overlay floats so no surface's
 * own layout shifts; the PIN gate gets the icon-only variant, dropped below its
 * kid-safe header row.
 */
function withLanguage(node: React.ReactNode, opts?: { iconOnly?: boolean; top?: number }) {
  return (
    <View style={{ flex: 1 }}>
      {node}
      <PreAuthLanguageOverlay iconOnly={opts?.iconOnly} top={opts?.top} />
    </View>
  );
}

const LOGO = require("@assets/aivo-logo-purple.png");

const ADULT_ROLES: { role: Role; label: string; icon: string }[] = [
  { role: "parent", label: "Parent", icon: "learners" },
  { role: "caregiver", label: "Caregiver", icon: "shield" },
  { role: "teacher", label: "Teacher", icon: "students" },
  { role: "therapist", label: "Therapist", icon: "notes" },
];
const KID_PALETTE = [C.primary, C.infoAccentSky, C.teal, ART.fuchsia500, C.amber];
const kidColor = (name: string) => KID_PALETTE[(name.charCodeAt(0) || 0) % KID_PALETTE.length];

/**
 * Sign-in gate. Any superapp user can sign in; once in, the app is gated to that single role
 * (no role switcher). Adult → role grid + email/password; Learner → profile picker. Mobile-adapted
 * from Auth.dc.html.
 */
export function Login({ initialView = "signin", initialPurpose = "signin", initialLearner = false, initialFamily, forceAdultEntry = false }: { initialFamily?: DeviceFamily | null; forceAdultEntry?: boolean; initialLearner?: boolean; initialView?: "signin" | "signup"; initialPurpose?: "signin" | "register" } = {}) {
  const { signInLearner, signIn, verifyMfa, setPendingDeepLink, pendingInviteToken, setPendingInviteToken, pendingResetToken, setPendingResetToken, persistenceCleared, ackPersistenceCleared } = useApp();
  const t = useTranslations("mobile.pages.login");
  const ta = useTranslations("auth");
  const te = useTranslations("mobile.accountEntry");
  const [mode, setMode] = React.useState<"adult" | "learner">(!forceAdultEntry && initialPurpose !== "register" && (initialLearner || (accountEntryEnabled() && initialFamily?.learners.length)) ? "learner" : "adult");
  // ADR 0022 / contract H3: leaving the learner world back to the adult door
  // shows the adult-release guard ("Grown-ups only") — parity with web
  // /learner/exit. Cleared once the user interacts with the adult flow.
  const [adultRelease, setAdultRelease] = React.useState(false);
  const [role, setRole] = React.useState<Role>("parent");
  const [view, setView] = React.useState<"signin" | "pin" | "gate" | "invite-preview" | "welcome" | "mfa" | "forgot" | "reset" | "signup" | "focus-setup">(initialPurpose === "register" && !(accountEntryEnabled() && clerkEnabled()) ? "signup" : clerkEnabled() ? "signin" : initialView);
  const openInvitePreview = React.useCallback(() => setView("invite-preview"), []);
  const [invitePreview, setInvitePreview] = React.useState<InvitePreview | null>(null);
  // Kept for the manual "How to accept an invitation?" helper only — the gate
  // owns every token-driven outcome now (DDR-0001).
  const [inviteNotice, setInviteNotice] = React.useState<string | null>(null);

  // ADR 0022: when the build runs Clerk (mode dual/clerk + publishable key),
  // the ADULT path renders the Clerk flow; the learner picker + PIN world are
  // untouched in every mode. `legacyDoor` is the dual-mode fallback opened by
  // the aivo://signin?method=legacy deep link — never a visible affordance.
  const clerkAdult = clerkEnabled();
  const [legacyDoor, setLegacyDoor] = React.useState(false);
  const [planHint, setPlanHint] = React.useState<string | null>(null);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  // Keyboard focus chain (§4.2): the email field's "next" hands focus here and
  // the password field's "go" submits, so the flow never needs hideKeyboard.
  const passwordRef = React.useRef<TextInput>(null);
  const clearPassword = React.useCallback(() => {
    setPassword("");
    passwordRef.current?.clear();
  }, []);
  const navigateToView = React.useCallback((nextView: typeof view) => {
    if (nextView !== "signin") clearPassword();
    setView(nextView);
  }, [clearPassword]);
  const explicitMode = React.useRef(false);
  const switchMode = (m: "adult" | "learner") => {
    explicitMode.current = true;
    if (m !== mode) clearPassword();
    setAdultRelease(m === "adult" && mode === "learner");
    setMode(m);
  };
  React.useEffect(() => {
    const apply = (hint: SignInLinkHint) => {
      if (hint.plan) setPlanHint(hint.plan);
      if (shouldOpenLegacyDoor(hint)) setLegacyDoor(true);
    };
    const pending = consumeSignInLinkHint();
    if (pending) apply(pending);
    return onSignInLinkHint(apply);
  }, []);

  // A `reset-password` deep link (from the forgot-password email) opens the
  // choose-a-new-password surface with its single-use token.
  React.useEffect(() => {
    if (pendingResetToken) {
      clearPassword();
      setView("reset");
    }
  }, [pendingResetToken, clearPassword]);

  // An `accept-invite` deep link (email/push) lands an unauthenticated visitor
  // here. A pending token always opens the GATE; the gate owns the probe and
  // every outcome (DDR-0001) — it distinguishes identity vs collaboration vs
  // expired/consumed/revoked/unknown instead of collapsing all failures into a
  // banner. It promotes an identity token to the Welcome surface itself; a
  // collaboration token keeps the token held (P2) and asks for sign-in, and the
  // authenticated shell opens the invitation immediately after sign-in.
  // Never a tokenless role entry.
  React.useEffect(() => {
    if (pendingInviteToken) {
      clearPassword();
      setView("gate");
    }
  }, [pendingInviteToken, clearPassword]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const label = t(role);

  // Learner picker — rendered while signed OUT, so it cannot query the server.
  // It offers the family remembered on this device from the last parent
  // sign-in (see familyDevice.ts); each profile still requires the real
  // server-side PIN check. No remembered family → ask a grown-up to sign in.
  const [family, setFamily] = React.useState<DeviceFamily | null>(initialFamily ?? null);
  const [familyLoaded, setFamilyLoaded] = React.useState(initialFamily !== undefined);
  // Diagnostics only — never gates rendering, so a missing marker costs
  // nothing but the explanation.
  const [familyOutcome, setFamilyOutcome] = React.useState<FamilyMemoryOutcome>("none");
  React.useEffect(() => {
    let alive = true;
    if (initialFamily !== undefined) return;
    (accountEntryEnabled() && clerkAdult ? pairedDeviceFamily() : loadDeviceFamily()).then((f) => { if (alive) { setFamily(f); setFamilyLoaded(true); } });
    void loadDeviceFamilyOutcome().then((o) => { if (alive) setFamilyOutcome(o); });
    return () => { alive = false; };
  }, [mode, initialFamily, clerkAdult]);
  React.useEffect(() => {
    if (initialFamily !== undefined || forceAdultEntry || !accountEntryEnabled() || !clerkAdult || initialPurpose === "register" || pendingInviteToken || pendingResetToken || legacyDoor || planHint) return;
    let live = true;
    void pairedDeviceFamily().then(saved => {
      if (live && saved && !explicitMode.current) { setFamily(saved); setMode("learner"); }
    });
    return () => { live = false; };
  }, [initialFamily, forceAdultEntry, clerkAdult, initialPurpose, pendingInviteToken, pendingResetToken, legacyDoor, planHint]);
  const learners = family?.learners ?? [];
  const [selectedLearner, setSelectedLearner] = React.useState<{ id: string; firstName: string } | null>(null);
  const [pinError, setPinError] = React.useState<string | null>(null);
  const onPin = React.useCallback(async (pin: string) => {
    if (!selectedLearner || !family) return;
    setPinError(null);
    const r = await signInLearner(family.parentId, selectedLearner.id, pin);
    if (!r.ok) {
      const copy = learnerPinErrorCopy(r);
      setPinError(te(copy.key, copy.values));
      return false;
    }
    return true;
  }, [selectedLearner, family, signInLearner, te]);

  // Pending MFA challenge from a correct-password sign-in: identity-svc holds
  // back the access token until the code below is verified (fail closed).
  const [mfa, setMfa] = React.useState<{ token: string; method: MfaMethod } | null>(null);

  // Real sign-in: POST email/password → token. The server decides the role (the picker above is
  // only a cosmetic label + the SSO-demo fallback). On success the context flips authRole and this
  // screen unmounts. An `mfaPending` result swaps to the code-entry step instead.
  const onSignIn = React.useCallback(async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const res = await signIn(email.trim(), password);
    if (!res.ok) {
      if (res.mfaPending) {
        setMfa({ token: res.mfaToken, method: res.mfaMethod });
        navigateToView("mfa");
      } else {
        setError(res.message);
      }
      setSubmitting(false);
    }
  }, [email, password, submitting, signIn, navigateToView]);

  // Step 2: verify the code for the pending challenge. Success flips the app
  // context (this screen unmounts); any failure surfaces its honest message.
  const onVerifyMfa = React.useCallback(async (code: string): Promise<string | null> => {
    if (!mfa) return t("mfaExpired");
    const res = await verifyMfa(mfa.token, code);
    return res.ok ? null : res.message;
  }, [mfa, verifyMfa, t]);
  const onResendMfa = React.useCallback(async (): Promise<string | null> => {
    if (!mfa) return t("mfaExpired");
    const res = await resendMfa(mfa.token);
    return res.ok ? null : res.message;
  }, [mfa, t]);

  // School / district SSO: discover the user's IdP from their email-domain via
  // identity-svc and hand the OS browser the SAML/OIDC initiate URL. No local
  // session is created until the IdP redirects back to the configured ACS.
  // startSsoForEmail → POST "/api/auth/discover" → Linking.openURL to /api/sso/saml/:tenant/login
  const onSso = React.useCallback(async () => {
    if (submitting) return;
    setError(null);
    const res = await startSsoForEmail(email.trim());
    if (!res.ok) setError(res.message);
  }, [email, submitting]);

  if (view === "pin" && selectedLearner) return withLanguage(
    <PinGate name={selectedLearner.firstName} learnerId={selectedLearner.id} bg={kidColor(selectedLearner.firstName)} onUnlock={onPin} onAdultHelp={() => { setPendingDeepLink({ segments: ["parent", "settings"], query: { tab: "security", resetPin: selectedLearner.id }, fragment: null, source: "internal_link", receivedAt: new Date().toISOString() }); setSelectedLearner(null); setPinError(null); setView("signin"); switchMode("adult"); }} error={pinError ?? undefined} onExit={() => { setSelectedLearner(null); setPinError(null); setView("signin"); }} />,
    // Reserve the end of the PIN header for the learner-sized language control.
    { iconOnly: true, top: 14 },
  );
  if (view === "gate" && pendingInviteToken && accountEntryEnabled() && clerkAdult) {
    const close = () => { setPendingInviteToken(null); setView("signin"); };
    return withLanguage(<AccountInvitation key={pendingInviteToken} token={pendingInviteToken} onClose={close} onMissingContext={openInvitePreview} onAccepted={(learnerId, grantedRole) => {
      close();
      if (!learnerId || !grantedRole) return;
      const role = grantedRole.toLowerCase();
      const segments = role === "parent" ? ["parent", "learners", learnerId] : role === "teacher" ? ["teacher", "students", learnerId, "adaptive"] : role === "therapist" ? ["therapist", "clients", learnerId, "adaptive"] : role === "caregiver" ? ["caregiver", "access"] : null;
      if (segments) setPendingDeepLink({ segments, query: { learnerId }, fragment: null, source: "email", receivedAt: new Date().toISOString() });
    }} />);
  }
  if ((view === "gate" || view === "invite-preview") && pendingInviteToken) {
    return (
      // auth-signed-out-root stays on the wrapper so the existing E2E "wait
      // for mount before openLink" step keeps working (DDR-0001).
      <View style={{ flex: 1 }} testID="auth-signed-out-root">
        <InviteGate
          token={pendingInviteToken}
          onIdentityInvite={(invite) => { setInvitePreview(invite); setView("welcome"); }}
          onSignIn={() => { switchMode("adult"); setView("signin"); }} // token stays held (P2)
          onBack={() => { setPendingInviteToken(null); setView("signin"); }}
        />
        <PreAuthLanguageOverlay />
      </View>
    );
  }
  if (view === "welcome" && pendingInviteToken) return withLanguage(<WelcomeAccept token={pendingInviteToken} invite={invitePreview} onBack={() => { setPendingInviteToken(null); setView("signin"); }} />);
  if (view === "mfa" && mfa) {
    return withLanguage(
      <MfaVerify
        method={mfa.method}
        onVerify={onVerifyMfa}
        // Resend only exists for emailed codes; authenticator/passkey factors have nothing to resend.
        onResend={mfa.method === "email" ? onResendMfa : undefined}
        onBack={() => { setMfa(null); setView("signin"); }}
      />,
    );
  }
  if (view === "forgot") return withLanguage(<ForgotPassword onBack={() => setView("signin")} />);
  if (view === "reset" && pendingResetToken) {
    return withLanguage(
      <ResetPassword
        token={pendingResetToken}
        onDone={() => { setPendingResetToken(null); setView("signin"); }}
        onBack={() => { setPendingResetToken(null); setView("signin"); }}
      />,
    );
  }
  // Registration sends a verification email (no auto-session, web parity):
  // success returns to sign-in, where the verified parent signs in and then
  // adds their learner through the real (authenticated) onboarding flow.
  if (view === "signup") return withLanguage(<Signup onDone={() => setView("signin")} onBack={() => setView("signin")} />);
  // Pre-login FOCUS device setup (design 1d D01): an adult sets up a learner
  // device WITHOUT signing in here — the pairing code from their own Focus
  // Center plus their confirmation on THEIR device is the authorization
  // (audit F02: the learner never needs the parent's account password).
  if (view === "focus-setup") return withLanguage(<FocusDeviceSetup onDone={() => setView("signin")} />);

  // Clerk adult path (unified start → email/phone/social/password → exchange).
  // The deep-link surfaces above (invite / reset / PIN) keep precedence; the
  // learner toggle inside the Clerk start hands back to the picker below.
  if (mode === "adult" && clerkAdult && !legacyDoor) {
    return (
      // auth-signed-out-root: mode-independent anchor for the signed-out
      // surface (this wrapper and the legacy ScrollView below carry the same
      // id — exactly one renders at a time). E2E waits on it before opening
      // deep links: a VIEW intent that arrives before the JS tree has mounted
      // is dropped by the platform, never delivered to the Linking listener.
      <View style={{ flex: 1 }} testID="auth-signed-out-root">
        {adultRelease ? (
          <View style={s.adultReleaseBanner} accessibilityRole="alert" testID="auth-adult-release">
            <Text style={s.adultReleaseTitle}>{ta("learner.adultOnly")}</Text>
            <Text style={s.adultReleaseBody}>{ta("learner.exitBody")}</Text>
          </View>
        ) : null}
        {accountEntryEnabled() ?
          <AccountEntry plan={planHint} initialSignup={initialPurpose === "register" || initialView === "signup"} onLearner={() => switchMode("learner")} /> :
          <ClerkAdultAuth plan={planHint} onLearner={() => switchMode("learner")} />}
        <PreAuthLanguageOverlay />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
    <KeyboardAwareScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bottomOffset={24} testID="auth-signed-out-root">
      {/* Secure-persistence-cleared (doc 04): the cold launch found unreadable
          saved sign-in state and treated it as signed out. Said ONCE, plainly;
          nothing else was deleted; the account is untouched. */}
      {persistenceCleared ? (
        <PersistenceClearedNote text={t("persistenceCleared")} onGone={ackPersistenceCleared} />
      ) : null}
      <View style={s.card} testID={mode === "adult" ? "auth-legacy-screen" : undefined}>
        <Image source={LOGO} style={s.logo} />

        <View style={s.toggle}>
          {(["adult", "learner"] as const).map((m) => {
            const active = mode === m;
            return (
              <Pressable key={m} onPress={() => { setShowPassword(false); switchMode(m); }} testID={`auth-mode-${m}`} accessibilityRole="tab" accessibilityState={{ selected: active }} style={{ flex: 1 }}>
                {active && m === "adult" ? (
                  <View style={[s.segActive, s.adultSelected]}><Text style={s.adultSelectedText}>{t("adult")}</Text></View>
                ) : active ? (
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.segActive}>
                    <Text style={s.segActiveText}>{m === "adult" ? t("adult") : t("learner")}</Text>
                  </LinearGradient>
                ) : (
                  <View style={s.seg}><Text style={s.segText}>{m === "adult" ? t("adult") : t("learner")}</Text></View>
                )}
              </Pressable>
            );
          })}
        </View>

        {mode === "adult" ? (
          <>
            {adultRelease ? (
              <View style={s.adultReleaseBanner} accessibilityRole="alert" testID="auth-adult-release">
                <Text style={s.adultReleaseTitle}>{ta("learner.adultOnly")}</Text>
                <Text style={s.adultReleaseBody}>{ta("learner.exitBody")}</Text>
              </View>
            ) : null}
            <Text accessibilityRole="header" style={access.title}>{t("welcomeBack")}</Text>
            <Text style={s.subtitle}>{t("adultSubtitle")}</Text>
            {inviteNotice ? (
              <View style={s.inviteNotice} accessibilityLiveRegion="polite">
                <Text style={s.inviteNoticeText}>{inviteNotice}</Text>
              </View>
            ) : null}

            <Text style={s.fieldLabel}>{t("signingInAs")}</Text>
            <View style={s.roleGrid}>
              {ADULT_ROLES.map((r) => {
                const active = role === r.role;
                return (
                  <Pressable key={r.role} onPress={() => setRole(r.role)} testID={`auth-role-${r.role}`} accessibilityRole="radio" accessibilityState={{ selected: active }} accessibilityLabel={t(r.role)} style={{ width: "48%", flexGrow: 1 }}>
                    {active ? (
                      <View style={[s.roleActive, s.adultSelected]}>
                        <View style={s.roleChipActive}><Icon name={r.icon} size={16} color={C.actionFg} /></View>
                        <Text style={s.roleLabelActive}>{t(r.role)}</Text>
                      </View>
                    ) : (
                      <View style={s.role}>
                        <View style={s.roleChip}><Icon name={r.icon} size={16} color={C.actionBg} /></View>
                        <Text style={s.roleLabel}>{t(r.role)}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            <Text style={s.fieldLabel}>{t("email")}</Text>
            <TextInput testID="auth-email-input" autoComplete="username" accessibilityLabel={t("email")} defaultValue="" onChangeText={setEmail} editable={!submitting} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} placeholder={t("emailPlaceholder")} placeholderTextColor={C.muted} clearButtonMode="while-editing" style={s.input} />
            <Text style={s.helper}>{t("emailHelper")}</Text>

            <Text style={[s.fieldLabel, { marginTop: 12 }]}>{t("password")}</Text>
            <TextInput ref={passwordRef} testID="auth-password-input" autoComplete="current-password" accessibilityLabel={t("password")} defaultValue="" onChangeText={setPassword} editable={!submitting} secureTextEntry={!showPassword} autoCorrect={false} autoCapitalize="none" textContentType="password" returnKeyType="go" onSubmitEditing={onSignIn} placeholder={t("passwordPlaceholder")} placeholderTextColor={C.muted} style={s.input} />
            <Pressable accessibilityRole="button" style={s.reveal} onPress={() => setShowPassword(value => !value)}>
              <Text style={s.forgot}>{te(showPassword ? "hide" : "show")}</Text>
            </Pressable>
            <Pressable style={s.reveal} accessibilityRole="button" hitSlop={8} onPress={() => navigateToView("forgot")} testID="auth-legacy-forgot"><Text style={s.forgot}>{t("forgotPassword")}</Text></Pressable>

            {error ? <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
            <Pressable onPress={onSignIn} disabled={submitting} accessibilityRole="button" testID="auth-legacy-submit" style={[s.cta, shadow(2), submitting && { opacity: 0.7 }]}>
              <View style={[s.ctaGrad, s.adultSelected]}>
                <Text style={s.ctaText}>{submitting ? t("signingIn") : t("signInAs", { role: label })}</Text>
              </View>
            </Pressable>

            <View style={s.divider}><View style={s.line} /><Text style={s.or}>{t("or")}</Text><View style={s.line} /></View>
            <Pressable onPress={onSso} disabled={!email.trim()} accessibilityRole="button" testID="auth-legacy-sso" style={[s.sso, !email.trim() && { opacity: 0.5 }]}><Text style={s.ssoText}>{t("ssoButton")}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => navigateToView("signup")} testID="auth-legacy-signup" style={s.newAcct}>
              <Text style={s.newAcctText}>{t("newToAivo")}<Text style={{ color: C.actionBg, fontWeight: "800" }}>{t("createAccount")}</Text></Text>
            </Pressable>
            {/* Care-team invites are accepted from the emailed link AFTER signing
                in as the invited account — a signed-out accept would have no
                verified email to match, so no tokenless entry is offered here. */}
            <Pressable
              onPress={() => setInviteNotice(t("inviteNoticeHowTo"))}
              accessibilityRole="button" style={s.inviteLink}
            >
              <Text style={s.newAcctText}>{t("haveInvite")}<Text style={{ color: C.actionBg, fontWeight: "800" }}>{t("howToAccept")}</Text></Text>
            </Pressable>
            {/* Learner-device FOCUS setup — reachable without an account here
                (design 1d D01), shown only when the release ships FOCUS. */}
            {focusReleaseEnabled() ? (
              <Pressable
                onPress={() => navigateToView("focus-setup")}
                accessibilityRole="button" style={s.inviteLink}
                testID="auth-focus-device-setup"
              >
                <Text style={s.newAcctText}><Text style={{ color: C.actionBg, fontWeight: "800" }}>{t("focusDeviceSetupLink")}</Text></Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={s.title}>{t("chooseProfile")}</Text>
            <Text style={s.subtitle}>{t("tapToStart")}</Text>
            <View style={s.cloud}>
              <CloudCoachArt pose="wave" size={110} />
            </View>
            <View style={s.profileGrid}>
              {learners.map((l) => (
                <Pressable key={l.id} onPress={() => { setSelectedLearner(l); setPinError(null); setView("pin"); }} testID={`auth-learner-profile-${l.id}`} accessibilityRole="button" accessibilityLabel={t("signInAs", { role: l.firstName })} style={s.profile}>
                  <View style={[s.profileAvatar, { backgroundColor: kidColor(l.firstName), alignItems: "center", justifyContent: "center" }]}>
                    <Text style={{ color: C.white, fontWeight: "800", fontSize: 26 }}>{initialsFor(l.firstName)}</Text>
                  </View>
                  <Text style={s.profileName}>{l.firstName}</Text>
                </Pressable>
              ))}
              {familyLoaded && learners.length === 0 ? (
                // The id carries WHY, so a failing hierarchy separates "the
                // roster call never succeeded" from "this parent has no
                // learners" from "nobody has signed in here" — three
                // different bugs behind one sentence of copy. It rides this
                // already-visible Text (never a hidden node) and the reason
                // is a machine code, so nothing a screen reader announces
                // changes.
                <Text style={s.subtitle} testID={`auth-learner-empty-${familyOutcome}`}>{t("noProfiles")}</Text>
              ) : null}
            </View>
          </>
        )}

        <View style={s.secure}>
          <Icon name="lock" size={13} color={C.muted} />
          <Text style={s.secureText}><Text style={{ fontWeight: "800" }}>{t("secureBold")}</Text>{t("secureRest")}</Text>
        </View>
      </View>
    </KeyboardAwareScrollView>
    <PreAuthLanguageOverlay />
    </View>
  );
}

/** One-time status line for a cleared/corrupt saved sign-in (doc 04). */
function PersistenceClearedNote({ text, onGone }: { text: string; onGone: () => void }) {
  // One-time: the note retires itself once this sign-in screen goes away.
  React.useEffect(() => () => onGone(), [onGone]);
  return (
    <View style={s.persistenceNote} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="auth-persistence-cleared-note">
      <Text style={s.persistenceNoteText}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  persistenceNote: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.md, padding: 12, marginBottom: 12 },
  persistenceNoteText: { fontSize: 12.5, color: C.warnInk, fontWeight: "700", lineHeight: 18 },
  scroll: access.scroll,
  card: { ...access.card, gap: 0 },
  logo: { height: 30, width: 110, resizeMode: "contain", alignSelf: "center", marginBottom: 18 },
  toggle: { flexDirection: "row", gap: 0, backgroundColor: C.border, borderRadius: 15, padding: 6, marginBottom: 18 },
  seg: { minHeight: ACCESS.learnerTarget, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  segActive: { minHeight: ACCESS.learnerTarget, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  adultSelected: { backgroundColor: ACCESS.accent },
  adultSelectedText: { fontWeight: "800", fontSize: 15, color: C.actionFg },
  segText: { fontWeight: "800", fontSize: 15, color: C.muted },
  segActiveText: { fontWeight: "800", fontSize: 15, color: C.white },
  title: { fontFamily: FONT.heading, fontSize: 28, color: C.ink, textAlign: "center" },
  subtitle: { fontSize: 14.5, color: C.muted, textAlign: "center", marginTop: 4, marginBottom: 18 },
  fieldLabel: { fontWeight: "700", fontSize: 14, color: C.ink2, marginBottom: 8 },
  roleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 18 },
  role: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, backgroundColor: ACCESS.surface, borderRadius: 13, padding: 12 },
  roleActive: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 13, padding: 12 },
  roleChip: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  roleChipActive: { width: 30, height: 30, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" },
  roleLabel: { flexShrink: 1, fontWeight: "800", fontSize: 14, color: C.ink2 },
  roleLabelActive: { flexShrink: 1, fontWeight: "800", fontSize: 14, color: C.actionFg },
  input: { ...access.field, paddingHorizontal: 14, borderWidth: 1, borderColor: C.strokeStrong },
  helper: { fontSize: 12, color: C.muted, marginTop: 6 },
  reveal: { minHeight: ACCESS.adultTarget, justifyContent: "center" },
  forgot: { color: ACCESS.accent, fontWeight: "800", fontSize: 15 },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { minHeight: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: ACCESS.surface, fontFamily: FONT.adultBold, textAlign: "center", fontSize: 18 },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 16 },
  line: { flex: 1, height: 1, backgroundColor: C.border },
  or: { color: C.muted, fontWeight: "700", fontSize: 13 },
  sso: { borderWidth: 1, borderColor: C.actionBg, borderRadius: RADIUS.lg, padding: 15, alignItems: "center" },
  ssoText: { color: C.actionBg, fontWeight: "800", fontSize: 14.5 },
  cloud: { alignSelf: "center", marginVertical: 8 },
  profileGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  profile: { minWidth: ACCESS.learnerTarget, minHeight: ACCESS.learnerTarget, backgroundColor: ACCESS.tint, alignItems: "center", gap: 8, width: "40%", flexGrow: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, paddingVertical: 16 },
  profileAvatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.primaryWash3, resizeMode: "cover" },
  profileName: { textAlign: "center", fontFamily: FONT.bodyBold, fontSize: 18, color: ACCESS.ink },
  newAcct: { minHeight: ACCESS.adultTarget, alignItems: "center", paddingTop: 14, paddingBottom: 4 },
  inviteLink: { minHeight: ACCESS.adultTarget, justifyContent: "center", alignItems: "center", paddingBottom: 10 },
  inviteNotice: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  inviteNoticeText: { color: C.ink, fontWeight: "700", fontSize: 13, lineHeight: 18 },
  // Adult-release guard (contract H3 — web /learner/exit parity).
  adultReleaseBanner: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  adultReleaseTitle: { color: C.actionBg, fontFamily: FONT.heading, fontSize: 16, marginBottom: 4 },
  adultReleaseBody: { color: C.ink2, fontSize: 13, lineHeight: 18 },
  newAcctText: { fontSize: 14, color: C.muted, fontWeight: "700" },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.border },
  secureText: { flex: 1, fontSize: 12, color: C.muted, lineHeight: 17 },
});
