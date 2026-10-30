import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { apiUrl } from "@/lib/api/wire/base";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

/** POST a JSON auth request and adapt to { ok, message } — no fake success.
 *  Speaks both BFF response shapes: the enveloped
 *  `{ status, error: { message, details, minLength } }` (register) and the
 *  identity-svc pass-through `{ ok, error, reasons, minLength }`
 *  (reset-password — whose success body is `{ ok: true }`, not a status
 *  envelope). Password-policy rejections carry `reasons`/`minLength` so
 *  screens can explain the rejection instead of a generic failure line. */
async function postAuth(
  path: string,
  body: unknown,
): Promise<{ ok: boolean; message: string | null; reasons?: string[]; minLength?: number }> {
  try {
    const res = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as
      | {
          status?: string;
          ok?: boolean;
          error?: { message?: string; details?: string[]; minLength?: number } | string;
          reasons?: string[];
          minLength?: number;
        }
      | null;
    if (res.ok && json && !json.error && (json.status === "success" || json.status === undefined)) {
      return { ok: true, message: null };
    }
    const err = json?.error;
    const message = (typeof err === "string" ? err : err?.message) ?? null;
    const reasons = (typeof err === "object" && err !== null ? err.details : undefined) ?? json?.reasons;
    const minLength = (typeof err === "object" && err !== null ? err.minLength : undefined) ?? json?.minLength;
    return {
      ok: false,
      message,
      ...(Array.isArray(reasons) ? { reasons } : {}),
      ...(typeof minLength === "number" ? { minLength } : {}),
    };
  } catch {
    return { ok: false, message: null };
  }
}

const LOGO = require("@assets/aivo-logo-purple.png");

/** Shared auth scaffold: logo, titled card, and a "Secure" footer — matches the sign-in card. */
function AuthCard({ title, sub, onBack, backLabel, testID, children }: {
  title: string; sub: string; onBack: () => void; backLabel?: string; testID?: string; children: React.ReactNode;
}) {
  const t = useTranslations("mobile.pages.authScreens");
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.card} testID={testID}>
        <Image source={LOGO} style={s.logo} />
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>{sub}</Text>
        {children}
        <Pressable onPress={onBack} style={s.back}><Text style={s.backText}>{backLabel ?? t("backToSignIn")}</Text></Pressable>
        <View style={s.secure}>
          <Icon name="shield" size={14} color={C.primary} />
          <Text style={s.secureText}>{t("secureFooter")}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

function Cta({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" testID={testID} style={[s.cta, disabled && { opacity: 0.45 }, !disabled && shadowPurple(10)]}>
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
        <Text style={s.ctaText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/**
 * identity-svc canonicalizes recovery codes by uppercasing and stripping
 * everything non-alphanumeric ("abcd-efgh-jklm" → "ABCDEFGHJKLM") and only
 * redeems codes whose canonical form is exactly 12 characters. Mirror that
 * here so the Verify button enables exactly when the server could accept.
 */
const RECOVERY_CANONICAL_LENGTH = 12;
/** Display format is XXXX-XXXX-XXXX — 12 chars plus two dashes. */
const RECOVERY_INPUT_MAX_LENGTH = 14;
const canonicalRecoveryCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * A4 · MFA — code entry for a pending identity-svc challenge.
 * Two modes, both submitting through the SAME `onVerify(code)` because
 * identity-svc verify-mfa accepts email OTPs, TOTP codes, and recovery codes
 * in one endpoint:
 *   - "otp": the 6-digit email/TOTP cell view (default for email/totp).
 *   - "recovery": a single free-form input for XXXX-XXXX-XXXX recovery codes
 *     (default for webauthn — the mobile app has no passkey support, so a
 *     recovery code is the honest way through that challenge).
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
  const [mode, setMode] = React.useState<"otp" | "recovery">(method === "webauthn" ? "recovery" : "otp");
  const [code, setCode] = React.useState("");
  const [recovery, setRecovery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const inputRef = React.useRef<TextInput>(null);
  const t = useTranslations("mobile.pages.authScreens");

  const recoveryReady = canonicalRecoveryCode(recovery).length === RECOVERY_CANONICAL_LENGTH;
  const ready = mode === "recovery" ? recoveryReady : code.length === 6;

  const submit = React.useCallback(async (candidate: string) => {
    const valid = mode === "recovery"
      ? canonicalRecoveryCode(candidate).length === RECOVERY_CANONICAL_LENGTH
      : candidate.length === 6;
    if (busy || !valid) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const message = await onVerify(candidate);
    // Success unmounts this screen; on failure show the honest reason and reset.
    if (message !== null) {
      setError(message);
      setCode("");
      setRecovery("");
      setBusy(false);
      inputRef.current?.focus();
    }
  }, [busy, mode, onVerify]);

  // 6-digit path only: recovery codes are alphanumeric, so the numeric filter
  // must never touch the recovery input.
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
    if (message === null) setNotice(t("newCodeSent"));
    else setError(message);
  };

  const toggleMode = () => {
    if (busy) return;
    setMode((m) => (m === "recovery" ? "otp" : "recovery"));
    setCode("");
    setRecovery("");
    setError(null);
    setNotice(null);
  };

  const sub =
    mode === "recovery"
      ? method === "webauthn"
        ? t("subRecoveryWebauthn")
        : t("subRecoveryDefault")
      : method === "email"
        ? t("subOtpEmail")
        : t("subOtpTotp");

  return (
    <AuthCard title={t("verifyTitle")} sub={sub} onBack={onBack} testID="auth-legacy-mfa-screen">
      {mode === "recovery" ? (
        <TextInput
          ref={inputRef}
          testID="auth-mfa-backup-input"
          value={recovery}
          onChangeText={setRecovery}
          placeholder={t("recoveryCodePlaceholder")}
          placeholderTextColor={C.slateMutedLight}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          autoFocus
          editable={!busy}
          maxLength={RECOVERY_INPUT_MAX_LENGTH}
          onSubmitEditing={() => void submit(recovery.trim())}
          style={s.recoveryInput}
          accessibilityLabel={t("recoveryCodeA11y")}
        />
      ) : (
        <>
          <Pressable onPress={() => inputRef.current?.focus()} style={s.codeRow} accessibilityLabel={t("enter6DigitCode")}>
            {Array.from({ length: 6 }).map((_, i) => (
              <View key={i} style={[s.codeCell, (code.length === i) && s.codeCellActive]}>
                <Text style={s.codeText}>{code[i] ?? ""}</Text>
              </View>
            ))}
          </Pressable>
          <TextInput ref={inputRef} testID="auth-mfa-code-input" value={code} onChangeText={set} keyboardType="number-pad" maxLength={6}
            autoFocus editable={!busy} autoComplete="one-time-code" textContentType="oneTimeCode"
            style={s.hiddenInput} accessibilityLabel={t("verificationCodeA11y")} />
        </>
      )}
      {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
      {notice ? <Text style={s.mfaNotice} accessibilityLiveRegion="polite">{notice}</Text> : null}
      <Cta label={busy ? t("verifying") : t("verify")}
        onPress={() => void submit(mode === "recovery" ? recovery.trim() : code)}
        disabled={busy || !ready} testID="auth-mfa-submit" />
      <Pressable style={s.linkRow} hitSlop={8} onPress={toggleMode} disabled={busy} accessibilityRole="button">
        <Text style={s.linkText}>
          <Text style={s.linkAccent}>{mode === "recovery" ? t("useVerificationCodeInstead") : t("useRecoveryCodeInstead")}</Text>
        </Text>
      </Pressable>
      {onResend && mode === "otp" ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => void resend()} disabled={busy} testID="auth-resend">
          <Text style={s.linkText}>{t("didntGetCode")}<Text style={s.linkAccent}>{t("resend")}</Text></Text>
        </Pressable>
      ) : null}
    </AuthCard>
  );
}

/** Sign up — registers the account for real (identity-svc via /api/auth/register).
 *  Registration sends a verification email and does NOT auto-sign-in (web parity:
 *  SignupForm → /verify-email), so success here shows the check-your-email state. */
export function Signup({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const t = useTranslations("mobile.pages.authScreens");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const ready = name.trim().length > 1 && /.+@.+\..+/.test(email) && pw.length >= PASSWORD_MIN_LENGTH;

  const submit = async () => {
    if (!ready || busy) return;
    // Same policy identity-svc enforces (minus its server-only breach/history
    // checks), so weak choices fail here with a specific message, not a
    // round-trip to a generic "does not meet our policy".
    const pre = precheckPassword(pw, { role: "PARENT", email: email.trim(), name: name.trim() });
    if (!pre.ok) {
      setError(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? t("signupError"));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await postAuth("/api/auth/register", { name: name.trim(), email: email.trim(), password: pw, role: "PARENT" });
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(passwordPolicyMessage(tPolicy, r.reasons, r.minLength ?? PASSWORD_MIN_LENGTH) ?? r.message ?? t("signupError"));
  };

  if (sent) {
    return (
      <AuthCard title={t("checkEmailTitle")} sub={t("signupSentSub", { email: email.trim() })} onBack={onDone} testID="auth-signup-screen">
        <Cta label={t("backToSignIn")} onPress={onDone} />
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t("createAccountTitle")} sub={t("createAccountSub")} onBack={onBack} testID="auth-signup-screen">
      <Text style={s.label}>{t("nameLabel")}</Text>
      <TextInput value={name} onChangeText={setName} placeholder={t("namePlaceholder")} placeholderTextColor={C.slateMutedLight} style={s.input} />
      <Text style={[s.label, { marginTop: 12 }]}>{t("emailLabel")}</Text>
      <TextInput value={email} onChangeText={setEmail} placeholder={t("emailPlaceholder")} placeholderTextColor={C.slateMutedLight} autoCapitalize="none" keyboardType="email-address" style={s.input} />
      <Text style={[s.label, { marginTop: 12 }]}>{t("passwordLabel")}</Text>
      <TextInput value={pw} onChangeText={setPw} placeholder={t("atLeastMinChars", { min: PASSWORD_MIN_LENGTH })} placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={busy ? t("creatingAccount") : t("createAccount")} onPress={() => void submit()} disabled={!ready || busy} testID="auth-signup-submit" />
    </AuthCard>
  );
}

/** A4 · Forgot password — requests the reset email for real (identity-svc via
 *  /api/auth/forgot-password). The response is deliberately generic (no account
 *  enumeration), so success shows the same neutral "link sent" state web does. */
export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const t = useTranslations("mobile.pages.authScreens");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async () => {
    if (busy || !/.+@.+\..+/.test(email)) return;
    setBusy(true);
    setError(null);
    const r = await postAuth("/api/auth/forgot-password", { email: email.trim() });
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(r.message ?? t("forgotError"));
  };

  if (sent) {
    return (
      <AuthCard title={t("checkEmailTitle")} sub={t("forgotSentSub")} onBack={onBack} testID="auth-forgot-screen">
        <Cta label={t("backToSignIn")} onPress={onBack} />
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t("forgotTitle")} sub={t("forgotSub")} onBack={onBack} testID="auth-forgot-screen">
      <Text style={s.label}>{t("emailLabel")}</Text>
      <TextInput value={email} onChangeText={setEmail} placeholder={t("emailPlaceholder")} placeholderTextColor={C.slateMutedLight}
        autoCapitalize="none" keyboardType="email-address" style={s.input} />
      {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={busy ? t("sending") : t("sendResetLink")} onPress={() => void submit()} disabled={busy || !/.+@.+\..+/.test(email)} testID="auth-forgot-submit" />
    </AuthCard>
  );
}

/** A4 · Reset password — redeems a single-use reset token (from the emailed
 *  deep link) against /api/auth/reset-password. identity-svc validates the
 *  token, applies password policy, and revokes live sessions. */
export function ResetPassword({ token, onDone, onBack }: { token: string; onDone: () => void; onBack: () => void }) {
  const t = useTranslations("mobile.pages.authScreens");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const strong = pw.length >= PASSWORD_MIN_LENGTH;
  const match = pw.length > 0 && pw === confirm;

  const submit = async () => {
    if (busy || !(strong && match)) return;
    const pre = precheckPassword(pw, {});
    if (!pre.ok) {
      setError(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? t("resetError"));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await postAuth("/api/auth/reset-password", { token, newPassword: pw });
    setBusy(false);
    if (r.ok) onDone();
    else setError(passwordPolicyMessage(tPolicy, r.reasons, r.minLength ?? PASSWORD_MIN_LENGTH) ?? r.message ?? t("resetError"));
  };

  return (
    <AuthCard title={t("resetTitle")} sub={t("resetSub", { min: PASSWORD_MIN_LENGTH })} onBack={onBack} backLabel={t("cancel")} testID="auth-reset-screen">
      <Text style={s.label}>{t("newPasswordLabel")}</Text>
      <TextInput value={pw} onChangeText={setPw} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      <Text style={[s.hint, { color: strong ? C.teal : C.slateMutedLight }]}>{strong ? `✓ ${t("strongEnough")}` : t("atLeastMinChars", { min: PASSWORD_MIN_LENGTH })}</Text>
      <Text style={s.label}>{t("confirmPasswordLabel")}</Text>
      <TextInput value={confirm} onChangeText={setConfirm} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
      {confirm.length > 0 && !match ? <Text style={[s.hint, { color: C.pink }]}>{t("passwordsDontMatch")}</Text> : null}
      {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={busy ? t("resetting") : t("resetPassword")} onPress={() => void submit()} disabled={busy || !(strong && match)} testID="auth-reset-submit" />
    </AuthCard>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: "center", padding: 18 },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 24, maxWidth: 440, width: "100%", alignSelf: "center", ...shadow(12) },
  logo: { width: 116, height: 34, resizeMode: "contain", alignSelf: "center", marginBottom: 18 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, marginBottom: 20, lineHeight: 20, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  hint: { fontSize: 12, fontWeight: "700", marginTop: 7, marginBottom: 4 },
  codeRow: { flexDirection: "row", gap: 9, justifyContent: "center", marginBottom: 6 },
  codeCell: { width: 46, height: 56, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: C.slateBorder, backgroundColor: C.slateSurface, alignItems: "center", justifyContent: "center" },
  codeCellActive: { borderColor: C.primary, backgroundColor: C.card },
  codeText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  hiddenInput: { position: "absolute", width: 1, height: 1, opacity: 0 },
  // Recovery-code entry: one visible field styled like the code cells (same
  // border/surface/heading font) with letterspacing for the XXXX-XXXX-XXXX shape.
  recoveryInput: {
    height: 56, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: C.slateBorder,
    backgroundColor: C.slateSurface, textAlign: "center", fontFamily: FONT.heading,
    fontWeight: "700", fontSize: 18, letterSpacing: 2, color: C.slateInk, marginBottom: 6,
  },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  mfaError: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  mfaNotice: { color: C.teal, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  linkRow: { alignItems: "center", paddingVertical: 14 },
  linkText: { fontSize: 13.5, color: C.slateMuted, fontWeight: "700" },
  linkAccent: { color: C.primary, fontWeight: "800" },
  back: { alignItems: "center", paddingVertical: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  secureText: { flex: 1, fontSize: 11.5, color: C.slateMuted, fontWeight: "600" },
});
