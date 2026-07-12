import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { Icon } from "@mobile/icons";
import { previewInvite, resendMfa, type InvitePreview, type MfaMethod } from "@mobile/auth";
import { loadDeviceFamily, type DeviceFamily } from "@mobile/familyDevice";
import { PinGate } from "@mobile/screens/PinGate";
import { WelcomeAccept } from "@mobile/screens/WelcomeAccept";
import { MfaVerify, ForgotPassword, ResetPassword, Signup } from "@mobile/screens/AuthScreens";
import { startSsoForEmail } from "@mobile/sso";

const LOGO = require("@assets/aivo-logo-purple.png");
const CLOUD = require("@assets/cloud-coach.png");

const ADULT_ROLES: { role: Role; label: string; icon: string }[] = [
  { role: "parent", label: "Parent", icon: "learners" },
  { role: "caregiver", label: "Caregiver", icon: "shield" },
  { role: "teacher", label: "Teacher", icon: "students" },
  { role: "therapist", label: "Therapist", icon: "notes" },
];
const KID_PALETTE = ["#7C3AED", "#0EA5E9", "#0D9488", "#D946EF", "#F59E0B"];
const kidColor = (name: string) => KID_PALETTE[(name.charCodeAt(0) || 0) % KID_PALETTE.length];

/**
 * Sign-in gate. Any superapp user can sign in; once in, the app is gated to that single role
 * (no role switcher). Adult → role grid + email/password; Learner → profile picker. Mobile-adapted
 * from Auth.dc.html.
 */
export function Login() {
  const { signInLearner, signIn, verifyMfa, pendingInviteToken, setPendingInviteToken, pendingResetToken, setPendingResetToken } = useApp();
  const [mode, setMode] = React.useState<"adult" | "learner">("adult");
  const [role, setRole] = React.useState<Role>("parent");
  const [view, setView] = React.useState<"signin" | "pin" | "welcome" | "mfa" | "forgot" | "reset" | "signup">("signin");
  const [invitePreview, setInvitePreview] = React.useState<InvitePreview | null>(null);
  const [inviteNotice, setInviteNotice] = React.useState<string | null>(null);

  // A `reset-password` deep link (from the forgot-password email) opens the
  // choose-a-new-password surface with its single-use token.
  React.useEffect(() => {
    if (pendingResetToken) setView("reset");
  }, [pendingResetToken]);

  // An `accept-invite` deep link (email/push) lands an unauthenticated visitor
  // here. Probe identity first: a recognised token (new staff/guardian account)
  // → the set-password Welcome screen. Otherwise it's a collaboration invite
  // for an EXISTING account: acceptance requires the invitee's real session
  // (family-svc matches the verified email), so we keep the token pending,
  // ask them to sign in, and the authenticated shell opens the invitation
  // immediately after sign-in. Never a tokenless role entry.
  React.useEffect(() => {
    if (!pendingInviteToken) return;
    let alive = true;
    previewInvite(pendingInviteToken).then((r) => {
      if (!alive) return;
      if (r.ok) { setInvitePreview(r.invite); setView("welcome"); }
      else {
        setView("signin");
        setInviteNotice("You have a care-team invitation. Sign in with the email address it was sent to and we'll open it right away.");
      }
    });
    return () => { alive = false; };
  }, [pendingInviteToken]);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const label = ADULT_ROLES.find((r) => r.role === role)?.label ?? "Parent";

  // Learner picker — rendered while signed OUT, so it cannot query the server.
  // It offers the family remembered on this device from the last parent
  // sign-in (see familyDevice.ts); each profile still requires the real
  // server-side PIN check. No remembered family → ask a grown-up to sign in.
  const [family, setFamily] = React.useState<DeviceFamily | null>(null);
  const [familyLoaded, setFamilyLoaded] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    loadDeviceFamily().then((f) => { if (alive) { setFamily(f); setFamilyLoaded(true); } });
    return () => { alive = false; };
  }, [mode]);
  const learners = family?.learners ?? [];
  const [selectedLearner, setSelectedLearner] = React.useState<{ id: string; firstName: string } | null>(null);
  const [pinError, setPinError] = React.useState<string | null>(null);
  const onPin = React.useCallback(async (pin: string) => {
    if (!selectedLearner || !family) return;
    setPinError(null);
    const r = await signInLearner(family.parentId, selectedLearner.id, pin);
    if (!r.ok) setPinError(r.message);
  }, [selectedLearner, family, signInLearner]);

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
        setView("mfa");
      } else {
        setError(res.message);
      }
      setSubmitting(false);
    }
  }, [email, password, submitting, signIn]);

  // Step 2: verify the code for the pending challenge. Success flips the app
  // context (this screen unmounts); any failure surfaces its honest message.
  const onVerifyMfa = React.useCallback(async (code: string): Promise<string | null> => {
    if (!mfa) return "This sign-in attempt expired. Please sign in again.";
    const res = await verifyMfa(mfa.token, code);
    return res.ok ? null : res.message;
  }, [mfa, verifyMfa]);
  const onResendMfa = React.useCallback(async (): Promise<string | null> => {
    if (!mfa) return "This sign-in attempt expired. Please sign in again.";
    const res = await resendMfa(mfa.token);
    return res.ok ? null : res.message;
  }, [mfa]);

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

  if (view === "pin" && selectedLearner) return <PinGate name={selectedLearner.firstName} bg={kidColor(selectedLearner.firstName)} onUnlock={onPin} error={pinError ?? undefined} onExit={() => { setSelectedLearner(null); setPinError(null); setView("signin"); }} />;
  if (view === "welcome" && pendingInviteToken) return <WelcomeAccept token={pendingInviteToken} invite={invitePreview} onBack={() => { setPendingInviteToken(null); setView("signin"); }} />;
  if (view === "mfa" && mfa) {
    return (
      <MfaVerify
        method={mfa.method}
        onVerify={onVerifyMfa}
        // Resend only exists for emailed codes; authenticator/passkey factors have nothing to resend.
        onResend={mfa.method === "email" ? onResendMfa : undefined}
        onBack={() => { setMfa(null); setView("signin"); }}
      />
    );
  }
  if (view === "forgot") return <ForgotPassword onBack={() => setView("signin")} />;
  if (view === "reset" && pendingResetToken) {
    return (
      <ResetPassword
        token={pendingResetToken}
        onDone={() => { setPendingResetToken(null); setView("signin"); }}
        onBack={() => { setPendingResetToken(null); setView("signin"); }}
      />
    );
  }
  // Registration sends a verification email (no auto-session, web parity):
  // success returns to sign-in, where the verified parent signs in and then
  // adds their learner through the real (authenticated) onboarding flow.
  if (view === "signup") return <Signup onDone={() => setView("signin")} onBack={() => setView("signin")} />;

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Image source={LOGO} style={s.logo} />

        <View style={s.toggle}>
          {(["adult", "learner"] as const).map((m) => {
            const active = mode === m;
            return (
              <Pressable key={m} onPress={() => setMode(m)} style={{ flex: 1 }}>
                {active ? (
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.segActive}>
                    <Text style={s.segActiveText}>{m === "adult" ? "Adult" : "Learner"}</Text>
                  </LinearGradient>
                ) : (
                  <View style={s.seg}><Text style={s.segText}>{m === "adult" ? "Adult" : "Learner"}</Text></View>
                )}
              </Pressable>
            );
          })}
        </View>

        {mode === "adult" ? (
          <>
            <Text style={s.title}>Welcome back</Text>
            <Text style={s.subtitle}>Sign in to continue supporting your learner.</Text>
            {inviteNotice ? (
              <View style={s.inviteNotice} accessibilityLiveRegion="polite">
                <Text style={s.inviteNoticeText}>{inviteNotice}</Text>
              </View>
            ) : null}

            <Text style={s.fieldLabel}>I'm signing in as a…</Text>
            <View style={s.roleGrid}>
              {ADULT_ROLES.map((r) => {
                const active = role === r.role;
                return (
                  <Pressable key={r.role} onPress={() => setRole(r.role)} style={{ width: "48%", flexGrow: 1 }}>
                    {active ? (
                      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.roleActive}>
                        <View style={s.roleChipActive}><Icon name={r.icon} size={16} color="#fff" /></View>
                        <Text style={s.roleLabelActive}>{r.label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={s.role}>
                        <View style={s.roleChip}><Icon name={r.icon} size={16} color={C.primary} /></View>
                        <Text style={s.roleLabel}>{r.label}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            <Text style={s.fieldLabel}>Email</Text>
            <TextInput value={email} onChangeText={setEmail} editable={!submitting} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="Enter your email address" placeholderTextColor={C.slateMutedLight} style={s.input} />
            <Text style={s.helper}>Use the email address associated with your AIVO Learning account.</Text>

            <Text style={[s.fieldLabel, { marginTop: 12 }]}>Password</Text>
            <TextInput value={password} onChangeText={setPassword} editable={!submitting} secureTextEntry textContentType="password" placeholder="Your password" placeholderTextColor={C.slateMutedLight} style={s.input} />
            <Pressable hitSlop={8} onPress={() => setView("forgot")}><Text style={s.forgot}>Forgot password?</Text></Pressable>

            {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
            <Pressable onPress={onSignIn} disabled={submitting} accessibilityRole="button" style={[s.cta, shadowPurple(12), submitting && { opacity: 0.7 }]}>
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{submitting ? "Signing in…" : `Sign in as ${label}`}</Text>
              </LinearGradient>
            </Pressable>

            <View style={s.divider}><View style={s.line} /><Text style={s.or}>or</Text><View style={s.line} /></View>
            <Pressable onPress={onSso} disabled={!email.trim()} accessibilityRole="button" style={[s.sso, !email.trim() && { opacity: 0.5 }]}><Text style={s.ssoText}>Continue with your school or district SSO</Text></Pressable>
            <Pressable onPress={() => setView("signup")} style={s.newAcct}>
              <Text style={s.newAcctText}>New to AIVO? <Text style={{ color: C.primary, fontWeight: "800" }}>Create an account</Text></Text>
            </Pressable>
            {/* Care-team invites are accepted from the emailed link AFTER signing
                in as the invited account — a signed-out accept would have no
                verified email to match, so no tokenless entry is offered here. */}
            <Pressable
              onPress={() => setInviteNotice("Open the invitation link from your email, then sign in with that email address — we'll take you straight to it.")}
              style={s.inviteLink}
            >
              <Text style={s.newAcctText}>Have a care-team invite? <Text style={{ color: C.primary, fontWeight: "800" }}>How to accept</Text></Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={s.title}>Choose your profile</Text>
            <Text style={s.subtitle}>Tap your face to start learning!</Text>
            <Image source={CLOUD} style={s.cloud} />
            <View style={s.profileGrid}>
              {learners.map((l) => (
                <Pressable key={l.id} onPress={() => { setSelectedLearner(l); setPinError(null); setView("pin"); }} accessibilityRole="button" style={s.profile}>
                  <View style={[s.profileAvatar, { backgroundColor: kidColor(l.firstName), alignItems: "center", justifyContent: "center" }]}>
                    <Text style={{ color: "#fff", fontWeight: "800", fontSize: 26 }}>{l.firstName[0]}</Text>
                  </View>
                  <Text style={s.profileName}>{l.firstName}</Text>
                </Pressable>
              ))}
              {familyLoaded && learners.length === 0 ? (
                <Text style={s.subtitle}>Ask a grown-up to sign in on this device first — then your profile will show up here.</Text>
              ) : null}
            </View>
          </>
        )}

        <View style={s.secure}>
          <Icon name="lock" size={13} color={C.slateMuted} />
          <Text style={s.secureText}><Text style={{ fontWeight: "800" }}>Secure sign-in powered by AIVO.</Text> Your information is encrypted and always protected.</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: "center", padding: 18, paddingVertical: 32 },
  card: { backgroundColor: "#fff", borderRadius: 30, padding: 22, maxWidth: 440, width: "100%", alignSelf: "center", ...shadow(14) },
  logo: { height: 30, width: 110, resizeMode: "contain", alignSelf: "center", marginBottom: 18 },
  toggle: { flexDirection: "row", gap: 0, backgroundColor: C.slateBorderSoft, borderRadius: 15, padding: 6, marginBottom: 18 },
  seg: { height: 44, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  segActive: { height: 44, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  segText: { fontWeight: "800", fontSize: 15, color: C.slateMuted },
  segActiveText: { fontWeight: "800", fontSize: 15, color: "#fff" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.slateInk, textAlign: "center" },
  subtitle: { fontSize: 14.5, color: C.slateMuted, textAlign: "center", marginTop: 4, marginBottom: 18 },
  fieldLabel: { fontWeight: "700", fontSize: 14, color: C.slateInk2, marginBottom: 8 },
  roleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 18 },
  role: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: 13, padding: 12 },
  roleActive: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 13, padding: 12 },
  roleChip: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  roleChipActive: { width: 30, height: 30, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" },
  roleLabel: { fontWeight: "800", fontSize: 14, color: C.slateInk2 },
  roleLabelActive: { fontWeight: "800", fontSize: 14, color: "#fff" },
  input: { borderWidth: 1, borderColor: C.slateBorderSoft, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  helper: { fontSize: 12, color: C.slateMutedLight, marginTop: 6 },
  forgot: { color: C.primary, fontWeight: "800", fontSize: 14, marginTop: 10 },
  error: { color: "#DC2626", fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18 },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 16 },
  line: { flex: 1, height: 1, backgroundColor: C.slateBorder },
  or: { color: C.slateMutedLight, fontWeight: "700", fontSize: 13 },
  sso: { borderWidth: 1, borderColor: "#DDD6FE", borderRadius: RADIUS.lg, padding: 15, alignItems: "center" },
  ssoText: { color: C.primary, fontWeight: "800", fontSize: 14.5 },
  cloud: { width: 110, height: 110, resizeMode: "contain", alignSelf: "center", marginVertical: 8 },
  profileGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  profile: { alignItems: "center", gap: 8, width: "40%", flexGrow: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, paddingVertical: 16 },
  profileAvatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#F1EEFA", resizeMode: "cover" },
  profileName: { fontWeight: "800", fontSize: 14, color: C.ink },
  newAcct: { alignItems: "center", paddingTop: 14, paddingBottom: 4 },
  inviteLink: { alignItems: "center", paddingBottom: 10 },
  inviteNotice: { backgroundColor: C.primaryWash, borderWidth: 1, borderColor: "#DDD6FE", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  inviteNoticeText: { color: C.primary, fontWeight: "700", fontSize: 13, lineHeight: 18 },
  newAcctText: { fontSize: 14, color: C.slateMuted, fontWeight: "700" },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  secureText: { flex: 1, fontSize: 12, color: C.slateMutedLight, lineHeight: 17 },
});
