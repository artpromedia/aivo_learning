import { AccessSurface, access } from "@mobile/components/auth/accessStyles";
import { AccessPasswordField } from "@mobile/components/auth/AccessPasswordField";
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { MobileButton, MobileCard, MobileField, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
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
          data?: { next?: string };
          error?: { code?: string; message?: string; details?: string[]; minLength?: number } | string;
          reasons?: string[];
          minLength?: number;
        }
      | null;
    const err = json?.error;
    if (path === "/api/auth/register") {
      // During a rolling deployment the previous gateway can still return
      // EMAIL_TAKEN or a success envelope without a next step. Neither is
      // a session. Keep unrelated conflicts and malformed replies as errors.
      const accepted = res.ok && !err && json?.status === "success" &&
        (json.data?.next === "check_email" || json.data?.next === undefined);
      const duplicate = res.status === 409 && typeof err === "object" &&
        err?.code === "EMAIL_TAKEN" && err.message === "Email already registered";
      if (accepted || duplicate) return { ok: true, message: null };
    } else if (res.ok && json && !err && (
      (json.ok === true && json.status === undefined) ||
      (json.status === "success" && (json.ok === undefined || json.ok === true))
    )) {
      return { ok: true, message: null };
    }
    const detail = typeof err === "string" ? err : err?.message;
    const message = res.status < 500 || res.status === undefined
      ? (typeof detail === "string" ? detail : null) : null;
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

/** Shared form structure for the legacy auth helpers. */
function AuthCard({ title, sub, onBack, backLabel, testID, children }: {
  title: string; sub: string; onBack: () => void; backLabel?: string; testID?: string; children?: React.ReactNode;
}) {
  const t = useTranslations("mobile.pages.authScreens");
  return (
    <AccessSurface.Provider value>
      <KeyboardAwareScrollView contentContainerStyle={access.scroll} style={access.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bottomOffset={SPACE.lg}>
        <MobileCard style={access.card} testID={testID}>
          <MobileHeader title={title} subtitle={sub} brand />
          {children}
          <MobileButton label={backLabel ?? t("backToSignIn")} onPress={onBack} variant={children === undefined ? "primary" : "outline"} />
          <View style={s.secure}>
            <Icon name="shield" size={18} color={C.actionBg} />
            <Text style={s.secureText}>{t("secureFooter")}</Text>
          </View>
        </MobileCard>
      </KeyboardAwareScrollView>
    </AccessSurface.Provider>
  );
}

function Cta({ label, onPress, disabled, loading, testID }: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; testID?: string }) {
  return <MobileButton label={label} onPress={onPress} disabled={disabled} loading={loading} testID={testID} />;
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
    <MobileThemeProvider tone="adult">
      <AuthCard title={t("verifyTitle")} sub={sub} onBack={onBack} testID="auth-legacy-mfa-screen">
        {mode === "recovery" ? (
          <MobileField
            ref={inputRef}
            label={t("recoveryCodeA11y")}
            testID="auth-mfa-backup-input"
            value={recovery}
            onChangeText={setRecovery}
            placeholder={t("recoveryCodePlaceholder")}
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
            <Pressable onPress={() => inputRef.current?.focus()} style={s.codeRow} accessibilityRole="button" accessibilityLabel={t("enter6DigitCode")}>
              {Array.from({ length: 6 }).map((_, i) => (
                <View key={i} style={[s.codeCell, code.length === i && s.codeCellActive]}>
                  <Text style={s.codeText}>{code[i] ?? ""}</Text>
                </View>
              ))}
            </Pressable>
            <TextInput ref={inputRef} testID="auth-mfa-code-input" value={code} onChangeText={set} keyboardType="number-pad" maxLength={10}
              autoFocus editable={!busy} autoComplete="one-time-code" textContentType="oneTimeCode"
              style={s.hiddenInput} accessibilityLabel={t("verificationCodeA11y")} />
          </>
        )}
        {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
        {notice ? <Text style={s.mfaNotice} accessibilityLiveRegion="polite">{notice}</Text> : null}
        <Cta label={busy ? t("verifying") : t("verify")}
          onPress={() => void submit(mode === "recovery" ? recovery.trim() : code)}
          disabled={busy || !ready} loading={busy} testID="auth-mfa-submit" />
        <Pressable style={s.linkRow} hitSlop={8} onPress={toggleMode} disabled={busy} accessibilityRole="button" testID="auth-mfa-mode-toggle">
          <Text style={s.linkText}>
            <Text style={s.linkAccent}>{mode === "recovery" ? t("useVerificationCodeInstead") : t("useRecoveryCodeInstead")}</Text>
          </Text>
        </Pressable>
        {onResend && mode === "otp" ? (
          <Pressable style={s.linkRow} hitSlop={8} onPress={() => void resend()} disabled={busy} accessibilityRole="button" testID="auth-resend">
            <Text style={s.linkText}>{t("didntGetCode")}<Text style={s.linkAccent}>{t("resend")}</Text></Text>
          </Pressable>
        ) : null}
      </AuthCard>
    </MobileThemeProvider>
  );
}

/** Legacy registration shows the same receipt for new and existing addresses.
 *  Verification and sign-in remain separate from registration. */
export function Signup({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const t = useTranslations("mobile.pages.authScreens");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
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
    const address = email.trim();
    const r = await postAuth("/api/auth/register", { name: name.trim(), email: address, password: pw, role: "PARENT" });
    setBusy(false);
    if (r.ok) {
      setPw("");
      setSentTo(address);
    } else {
      setError(passwordPolicyMessage(tPolicy, r.reasons, r.minLength ?? PASSWORD_MIN_LENGTH) ?? t("signupError"));
    }
  };

  if (sentTo) {
    return (
      <MobileThemeProvider tone="adult">
        <AuthCard title={t("checkEmailTitle")} sub={t("signupSentSub", { email: sentTo })} onBack={onDone} testID="auth-signup-screen" />
      </MobileThemeProvider>
    );
  }
  return (
    <MobileThemeProvider tone="adult">
      <AuthCard title={t("createAccountTitle")} sub={t("createAccountSub")} onBack={onBack} testID="auth-signup-screen">
        <MobileField label={t("nameLabel")} value={name} onChangeText={setName} placeholder={t("namePlaceholder")} testID="auth-signup-name" />
        <MobileField label={t("emailLabel")} value={email} onChangeText={setEmail} placeholder={t("emailPlaceholder")} autoComplete="email" textContentType="emailAddress" autoCapitalize="none" keyboardType="email-address" testID="auth-signup-email" />
        <AccessPasswordField label={t("passwordLabel")} value={pw} onChangeText={setPw} placeholder={t("atLeastMinChars", { min: PASSWORD_MIN_LENGTH })} hint={t("atLeastMinChars", { min: PASSWORD_MIN_LENGTH })} testID="auth-signup-password" />
        {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
        <Cta label={busy ? t("creatingAccount") : t("createAccount")} onPress={() => void submit()} disabled={!ready || busy} loading={busy} testID="auth-signup-submit" />
      </AuthCard>
    </MobileThemeProvider>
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
      <MobileThemeProvider tone="adult">
        <AuthCard title={t("checkEmailTitle")} sub={t("forgotSentSub")} onBack={onBack} testID="auth-forgot-screen">
          <Cta label={t("backToSignIn")} onPress={onBack} />
        </AuthCard>
      </MobileThemeProvider>
    );
  }
  return (
    <MobileThemeProvider tone="adult">
      <AuthCard title={t("forgotTitle")} sub={t("forgotSub")} onBack={onBack} testID="auth-forgot-screen">
        <MobileField label={t("emailLabel")} value={email} onChangeText={setEmail} placeholder={t("emailPlaceholder")}
          autoComplete="email" textContentType="emailAddress" autoCapitalize="none" keyboardType="email-address" testID="auth-forgot-email" />
        {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
        <Cta label={busy ? t("sending") : t("sendResetLink")} onPress={() => void submit()} disabled={busy || !/.+@.+\..+/.test(email)} loading={busy} testID="auth-forgot-submit" />
      </AuthCard>
    </MobileThemeProvider>
  );
}

/** A4 · Reset password — redeems a single-use reset token (from the emailed
 *  deep link) against /api/auth/reset-password. identity-svc validates the
 *  token, applies password policy, and revokes live sessions. */
type ResetProps = { token: string; onDone: () => void; onBack: () => void };
export function ResetPassword(props: ResetProps) {
  return <ResetForm key={props.token} {...props} />;
}

function ResetForm({ token, onDone, onBack }: ResetProps) {
  const active = React.useRef(false);
  const pending = React.useRef(false);
  React.useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const t = useTranslations("mobile.pages.authScreens");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const strong = pw.length >= PASSWORD_MIN_LENGTH;
  const match = pw.length > 0 && pw === confirm;

  const submit = async () => {
    if (pending.current || busy || !(strong && match)) return;
    const pre = precheckPassword(pw, {});
    if (!pre.ok) {
      setError(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? t("resetError"));
      return;
    }
    setBusy(true);
    setError(null);
    pending.current = true;
    const r = await postAuth("/api/auth/reset-password", { token, newPassword: pw });
    pending.current = false;
    if (!active.current) return;
    setBusy(false);
    if (r.ok) onDone();
    else setError(passwordPolicyMessage(tPolicy, r.reasons, r.minLength ?? PASSWORD_MIN_LENGTH) ?? r.message ?? t("resetError"));
  };

  return (
    <MobileThemeProvider tone="adult">
      <AuthCard title={t("resetTitle")} sub={t("resetSub", { min: PASSWORD_MIN_LENGTH })} onBack={onBack} backLabel={t("cancel")} testID="auth-reset-screen">
        <AccessPasswordField label={t("newPasswordLabel")} value={pw} onChangeText={setPw} placeholder="••••••••" testID="auth-reset-password" />
        <Text style={[s.hint, { color: strong ? C.actionBg : C.muted }]}>{strong ? t("strongEnough") : t("atLeastMinChars", { min: PASSWORD_MIN_LENGTH })}</Text>
        <AccessPasswordField label={t("confirmPasswordLabel")} value={confirm} onChangeText={setConfirm} placeholder="••••••••" testID="auth-reset-confirm" />
        {confirm.length > 0 && !match ? <Text style={s.hint}>{t("passwordsDontMatch")}</Text> : null}
        {error ? <Text style={s.mfaError} accessibilityLiveRegion="polite" testID="auth-error-banner">{error}</Text> : null}
        <Cta label={busy ? t("resetting") : t("resetPassword")} onPress={() => void submit()} disabled={busy || !(strong && match)} loading={busy} testID="auth-reset-submit" />
      </AuthCard>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  hint: { fontFamily: FONT.adult, fontSize: 14, color: C.muted },
  codeRow: { direction: "ltr", minHeight: TARGET.min, flexDirection: "row", gap: SPACE.sm, justifyContent: "center", marginBottom: SPACE.sm },
  codeCell: { flex: 1, maxWidth: 56, minHeight: TARGET.min, borderRadius: RADIUS.action, borderWidth: 2, borderColor: C.border, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  codeCellActive: { borderColor: C.actionBg },
  codeText: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  hiddenInput: { position: "absolute", width: 1, height: 1, opacity: 0 },
  recoveryInput: { minHeight: TARGET.min, borderRadius: RADIUS.action, borderWidth: 2, borderColor: C.border, backgroundColor: C.card, textAlign: "center", fontFamily: FONT.heading, fontSize: 18, letterSpacing: 2, color: C.ink },
  mfaError: { fontFamily: FONT.adultBold, fontSize: 14, color: C.dangerInk },
  mfaNotice: { fontFamily: FONT.adultBold, fontSize: 14, color: C.actionBg },
  linkRow: { minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingVertical: SPACE.sm },
  linkText: { fontFamily: FONT.adult, fontSize: 14, color: C.muted, textAlign: "center" },
  linkAccent: { fontFamily: FONT.adultBold, color: C.actionBg },
  secure: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, paddingTop: SPACE.md, borderTopWidth: 1, borderTopColor: C.border },
  secureText: { flex: 1, fontFamily: FONT.adult, fontSize: 12, color: C.muted },
});
