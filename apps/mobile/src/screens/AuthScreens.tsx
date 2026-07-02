import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";

const LOGO = require("@assets/aivo-logo-purple.png");

/** Shared auth scaffold: logo, titled card, and a "Secure" footer — matches the sign-in card. */
function AuthCard({ title, sub, onBack, backLabel = "Back to sign in", children }: {
  title: string; sub: string; onBack: () => void; backLabel?: string; children: React.ReactNode;
}) {
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Image source={LOGO} style={s.logo} />
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>{sub}</Text>
        {children}
        <Pressable onPress={onBack} style={s.back}><Text style={s.backText}>{backLabel}</Text></Pressable>
        <View style={s.secure}>
          <Icon name="shield" size={14} color={C.primary} />
          <Text style={s.secureText}>Secure sign-in powered by AIVO. Your information is encrypted.</Text>
        </View>
      </View>
    </ScrollView>
  );
}

function Cta({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" style={[s.cta, disabled && { opacity: 0.45 }, !disabled && shadowPurple(10)]}>
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
        <Text style={s.ctaText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/**
 * A4 · MFA — real 6-digit code entry for a pending identity-svc challenge.
 * `onVerify(code)` resolves null on success (the app context flips to the
 * signed-in state and this screen unmounts) or an error message to show.
 * `onResend` is only passed for email-OTP challenges — TOTP codes come from
 * the authenticator app and identity-svc refuses non-email resends.
 */
export function MfaVerify({ method, onVerify, onResend, onBack }: {
  method: "email" | "totp" | "webauthn";
  onVerify: (code: string) => Promise<string | null>;
  onResend?: () => Promise<string | null>;
  onBack: () => void;
}) {
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const inputRef = React.useRef<TextInput>(null);

  const submit = React.useCallback(async (candidate: string) => {
    if (busy || candidate.length < 6) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const message = await onVerify(candidate);
    // Success unmounts this screen; on failure show the honest reason and reset.
    if (message !== null) {
      setError(message);
      setCode("");
      setBusy(false);
      inputRef.current?.focus();
    }
  }, [busy, onVerify]);

  const set = (v: string) => {
    const digits = v.replace(/[^0-9]/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void submit(digits);
  };

  const resend = async () => {
    if (busy || !onResend) return;
    setError(null);
    setNotice(null);
    const message = await onResend();
    if (message === null) setNotice("We sent you a new code.");
    else setError(message);
  };

  const sub =
    method === "totp"
      ? "Enter the 6-digit code from your authenticator app."
      : method === "webauthn"
        ? "Enter a 6-digit backup code for your account."
        : "Enter the 6-digit code we emailed to you.";

  return (
    <AuthCard title="Verify it's you" sub={sub} onBack={onBack}>
      <Pressable onPress={() => inputRef.current?.focus()} style={s.codeRow} accessibilityLabel="Enter 6-digit code">
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={[s.codeCell, (code.length === i) && s.codeCellActive]}>
            <Text style={s.codeText}>{code[i] ?? ""}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput ref={inputRef} value={code} onChangeText={set} keyboardType="number-pad" maxLength={6}
        autoFocus editable={!busy} autoComplete="one-time-code" textContentType="oneTimeCode"
        style={s.hiddenInput} accessibilityLabel="Verification code" />
      {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite">{error}</Text> : null}
      {notice ? <Text style={s.mfaNotice} accessibilityLiveRegion="polite">{notice}</Text> : null}
      <Cta label={busy ? "Verifying…" : "Verify"} onPress={() => void submit(code)} disabled={busy || code.length < 6} />
      {onResend ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => void resend()} disabled={busy}>
          <Text style={s.linkText}>Didn't get a code? <Text style={s.linkAccent}>Resend</Text></Text>
        </Pressable>
      ) : null}
    </AuthCard>
  );
}

/** Sign up — create an account, then continue into onboarding. */
export function Signup({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [pw, setPw] = React.useState("");
  const ready = name.trim().length > 1 && /.+@.+\..+/.test(email) && pw.length >= 8;
  return (
    <AuthCard title="Create your account" sub="One account for your whole family — you'll add your learner next." onBack={onBack}>
      <Text style={s.label}>Your name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Sarah Hamilton" placeholderTextColor={C.slateMutedLight} style={s.input} />
      <Text style={[s.label, { marginTop: 12 }]}>Email</Text>
      <TextInput value={email} onChangeText={setEmail} placeholder="Enter your email address" placeholderTextColor={C.slateMutedLight} autoCapitalize="none" keyboardType="email-address" style={s.input} />
      <Text style={[s.label, { marginTop: 12 }]}>Password</Text>
      <TextInput value={pw} onChangeText={setPw} placeholder="At least 8 characters" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      <Cta label="Create account" onPress={onNext} disabled={!ready} />
    </AuthCard>
  );
}

/** A4 · Forgot password — request a reset link by email. */
export function ForgotPassword({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [email, setEmail] = React.useState("");
  return (
    <AuthCard title="Reset your password" sub="Enter your account email and we'll send a link to set a new password." onBack={onBack}>
      <Text style={s.label}>Email</Text>
      <TextInput value={email} onChangeText={setEmail} placeholder="Enter your email address" placeholderTextColor={C.slateMutedLight}
        autoCapitalize="none" keyboardType="email-address" style={s.input} />
      <Cta label="Send reset link" onPress={onNext} disabled={!/.+@.+\..+/.test(email)} />
    </AuthCard>
  );
}

/** A4 · Reset password — set a new password with confirmation. */
export function ResetPassword({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const strong = pw.length >= 8;
  const match = pw.length > 0 && pw === confirm;
  return (
    <AuthCard title="Choose a new password" sub="Make it at least 8 characters. You'll use this to sign in." onBack={onBack} backLabel="Cancel">
      <Text style={s.label}>New password</Text>
      <TextInput value={pw} onChangeText={setPw} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      <Text style={[s.hint, { color: strong ? C.teal : C.slateMutedLight }]}>{strong ? "✓ Strong enough" : "At least 8 characters"}</Text>
      <Text style={s.label}>Confirm password</Text>
      <TextInput value={confirm} onChangeText={setConfirm} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      {confirm.length > 0 && !match ? <Text style={[s.hint, { color: C.pink }]}>Passwords don't match</Text> : null}
      <Cta label="Reset password" onPress={onDone} disabled={!(strong && match)} />
    </AuthCard>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: "center", padding: 18 },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 24, maxWidth: 440, width: "100%", alignSelf: "center", ...shadow(12) },
  logo: { width: 116, height: 34, resizeMode: "contain", alignSelf: "center", marginBottom: 18 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, marginBottom: 20, lineHeight: 20, fontFamily: FONT.body },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  hint: { fontSize: 12, fontWeight: "700", marginTop: 7, marginBottom: 4 },
  codeRow: { flexDirection: "row", gap: 9, justifyContent: "center", marginBottom: 6 },
  codeCell: { width: 46, height: 56, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: C.slateBorder, backgroundColor: C.slateSurface, alignItems: "center", justifyContent: "center" },
  codeCellActive: { borderColor: C.primary, backgroundColor: "#fff" },
  codeText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  hiddenInput: { position: "absolute", width: 1, height: 1, opacity: 0 },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  mfaError: { color: "#DC2626", fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  mfaNotice: { color: C.teal, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  linkRow: { alignItems: "center", paddingVertical: 14 },
  linkText: { fontSize: 13.5, color: C.slateMuted, fontWeight: "700" },
  linkAccent: { color: C.primary, fontWeight: "800" },
  back: { alignItems: "center", paddingVertical: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  secureText: { flex: 1, fontSize: 11.5, color: C.slateMuted, fontWeight: "600" },
});
