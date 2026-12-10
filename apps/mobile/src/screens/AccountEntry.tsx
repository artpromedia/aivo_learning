import { access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { ActivityIndicator } from "react-native";
import { useAuth, useSignIn, useSSO, useSignUp, useUser } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri } from "expo-auth-session";
import { MobileButton, MobileField, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";
import { OtpInput } from "@mobile/components/auth/OtpInput";
import { useTranslations } from "@mobile/i18n";
import { apiUrl } from "@/lib/api/wire/base";
import { nativePasskeys } from "@mobile/nativePasskeys";
import { validAdultEmail } from "@mobile/accountEntry";
import { deviceAuthCapabilities, methodAvailable } from "@mobile/authCapabilities";
import { AccountStepUp } from "./AccountStepUp";
import { ClerkCard, ClerkExchange, ClerkMfa } from "./ClerkAuth";

type Step = "invite-accepting" | "invite-ended" | "invite-proof" | "invite-browser" | "invite" | "email" | "password" | "code" | "recover" | "reset-code" | "new-password" | "mfa" | "exchange" | "migration";
type Provider = "google" | "apple" | "microsoft" | "school";

export function AccountEntry({ plan, onLearner, initialSignup = false, invitation, onInviteAccepted, onClose }: {
  plan?: string | null; onLearner: () => void; initialSignup?: boolean;
  invitation?: { token: string; email: string; inviterName?: string | null; organizationName?: string | null; role: string };
  onInviteAccepted?: (learnerId?: string, role?: string) => void; onClose?: () => void;
}) {
  const t = useTranslations("mobile.accountEntry");
  const a = useTranslations("auth");
  const gate = useTranslations("mobile.pages.inviteGate");
  const scope = useTranslations("mobile.pages.accessScope");
  const roleName = useTranslations("mobile.roleName");
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const recipientSetup = React.useRef(false);
  const acceptedLearner = React.useRef<string | undefined>(undefined);
  const { getToken, signOut } = useAuth();
  const { user } = useUser();
  const { startHostedAuth } = useHostedAuth();
  const { startSSOFlow } = useSSO();
  const [step, setStep] = React.useState<Step>(invitation ? "invite" : "email");
  const [email, setEmail] = React.useState(invitation?.email ?? "");
  const [password, setPassword] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [family, setFamily] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [signupIntent, setSignupIntent] = React.useState(initialSignup);
  const acceptance = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => acceptance.current?.abort(), [invitation?.token]);
  const [delayed, setDelayed] = React.useState(false);
  React.useEffect(() => {
    if (step !== "invite-accepting") { setDelayed(false); return; }
    // A slow proof or grant request must still have an exit. Never auto-submit a second time.
    const timeout = setTimeout(() => setDelayed(true), 12_000);
    return () => clearTimeout(timeout);
  }, [step]);
  const readyCode = React.useRef(false);
  const locked = React.useRef(false);

  const address = email.trim().toLowerCase();
  const move = (next: Step) => {
    setPassword(""); setOtp(""); setShow(false); setMessage(""); setStep(next);
  };
  const onSetup = React.useCallback(() => {
    move("migration");
  }, []);
  const backToStart = React.useCallback(() => {
    setFamily(false); setSignupIntent(false); move(invitation ? "invite" : "email");
  }, [invitation]);
  React.useEffect(() => {
    if (!cooldown) return;
    const timeout = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);
  const run = async (fn: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage("");
    try { await fn(); } catch { setMessage(a("code.offline")); }
    finally { locked.current = false; setBusy(false); }
  };
  const afterProof = async () => {
    if (invitation) {
      const request = new AbortController();
      acceptance.current = request;
      move("invite-accepting");
      let accepted: Response;
      try {
        const proof = await getToken({ skipCache: true });
        if (request.signal.aborted) return;
        if (!proof) { move("invite"); setMessage(a("code.service")); return; }
        accepted = await fetch(apiUrl("/api/mobile/invitations/accept"), {
          method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + proof, "x-aivo-client": "native" },
          signal: request.signal, body: JSON.stringify({ token: invitation.token }),
        });
      } catch {
        if (request.signal.aborted) return;
        move("invite"); setMessage(t("retryInvite")); return;
      }
      const receipt = await accepted.json().catch(() => null);
      if (request.signal.aborted) return;
      if (accepted.status === 403 && receipt?.error === "mfa_required") { move("invite-proof"); return; }
      if (!accepted.ok || (!receipt?.ok && !receipt?.user?.id)) {
        try { await signOut(); } catch { move("invite-ended"); return; }
        const mismatch = accepted.status === 403 && ["invite_email_mismatch", "identity_mismatch"].includes(receipt?.error);
        if (mismatch || accepted.status === 429 || accepted.status >= 500) {
          move("invite"); setMessage(mismatch ? t("wrongInvite") : t("retryInvite"));
        } else {
          // A closed link must not show stale recipient details or another acceptance action.
          move("invite-ended");
        }
        return;
      }
      if (typeof receipt.learnerId === "string") acceptedLearner.current = receipt.learnerId;
      setFamily(false);
    }
    move("exchange");
  };
  const finalize = async () => {
    if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") return move("mfa");
    if (signIn.status !== "complete") return setMessage(a("code.service"));
    const result = await signIn.finalize();
    if (result.error) setMessage(a("code.service"));
    else await afterProof();
  };

  const social = async (provider: Provider) => {
    const result = await startSSOFlow({
      ...(provider === "school" ? { strategy: "enterprise_sso" as const, identifier: address } :
        { strategy: `oauth_${provider}` as const }),
      redirectUrl: makeRedirectUri({ scheme: "aivo", path: "sso-callback" }),
    });
    if (result.createdSessionId && result.setActive) {
      await result.setActive({ session: result.createdSessionId });
      move("exchange");
    } else if (result.signIn?.status === "needs_second_factor" || result.signIn?.status === "needs_client_trust") move("mfa");
    else if (result.authSessionResult?.type !== "cancel" && result.authSessionResult?.type !== "dismiss") setMessage(a("social.errorBody"));
  };
  const identify = async () => {
    if (!validAdultEmail(address)) return setMessage(t("invalidEmail"));
    const response = await fetch(apiUrl("/api/bff/identity/api/auth/discover"), {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: address }),
    });
    if (!response.ok) return setMessage(response.status === 429 ? a("code.rate") : a("code.service"));
    const data = await response.json();
    if (data.mode === "sso") await social("school");
    else if (data.mode === "password") move("password");
    else setMessage(a("code.service"));
  };
  const send = async (reset: boolean) => {
    if (!validAdultEmail(address)) return setMessage(t("invalidEmail"));
    readyCode.current = false;
    recipientSetup.current = false;
    await signIn.reset();
    const result = reset ? await signIn.create({ identifier: address }) : await signIn.emailCode.sendCode({ emailAddress: address });
    let failure = result.error;
    if (reset && !failure) failure = (await signIn.resetPasswordEmailCode.sendCode()).error;
    // The same prompt appears for an absent identifier or unavailable credential.
    // Only the provider's successful challenge can complete the next step.
    readyCode.current = !failure;
    move(reset ? "reset-code" : "code");
    setCooldown(30);
  };
  const verify = async (code: string) => {
    if (!readyCode.current) return setMessage(a("code.incorrect"));
    if (invitation && recipientSetup.current) {
      const verified = await signUp.verifications.verifyEmailCode({ code });
      if (verified.error || signUp.status !== "complete") return setMessage(a("code.incorrect"));
      const active = await signUp.finalize();
      if (active.error) return setMessage(a("code.service"));
      await afterProof(); return;
    }
    const result = step === "reset-code" ? await signIn.resetPasswordEmailCode.verifyCode({ code }) : await signIn.emailCode.verifyCode({ code });
    if (result.error) return setMessage(result.error.code === "verification_expired" ? a("code.expired") : a("code.incorrect"));
    if (step === "reset-code" && signIn.status === "needs_new_password") move("new-password");
    else await finalize();
  };
  const setupRecipient = async () => {
    if (!invitation) return;
    await signUp.reset();
    const created = await signUp.create({ emailAddress: invitation.email });
    if (created.error) {
      if (created.error.code?.startsWith("captcha")) move("invite-browser");
      else setMessage(t("useInviteCode"));
      return;
    }
    const sent = await signUp.verifications.sendEmailCode();
    if (sent.error) return setMessage(a("code.service"));
    recipientSetup.current = true; readyCode.current = true; setCooldown(30); move("code");
  };
  const resend = async () => {
    if (invitation && recipientSetup.current) {
      const sent = await signUp.verifications.sendEmailCode();
      if (sent.error) setMessage(a("code.service"));
      else setCooldown(30);
    } else await send(step === "reset-code");
  };
  const startFamily = async () => {
    const result = await startHostedAuth({ mode: "sign-up", redirectUrl: makeRedirectUri({ scheme: "aivo", path: "account-return" }) });
    if (result.createdSessionId) { setFamily(!invitation); await afterProof(); }
    else setMessage(t("closed"));
  };
  const submitPassword = async () => {
    if (step === "migration") {
      if (!user) return setMessage(a("code.service"));
      if (!user.passwordEnabled) await user.updatePassword({ newPassword: password });
      const token = await getToken({ skipCache: true });
      if (!token) return setMessage(a("code.service"));
      // Re-exchange a fresh provider session; the server reconciles the ledger against Clerk.
      move("exchange");
      return;
    }
    const response = step === "new-password" ? await signIn.resetPasswordEmailCode.submitPassword({ password }) :
      await signIn.password({ identifier: address, password });
    if (response.error) return setMessage(step === "password" ? a("password.noMatch") : t("passwordRejected"));
    await finalize();
  };
  if (step === "invite-accepting") return <ClerkCard title={scope("accepting")} testID="auth-invite-accepting"
    onBack={delayed ? onClose : undefined} backLabel={gate("returnToSignIn")}>
    <ActivityIndicator accessibilityRole="progressbar" accessibilityLabel={scope("accepting")} accessibilityState={{ busy: true }} />
  </ClerkCard>;
  if (step === "invite-ended") return <ClerkCard title={gate("unavailableTitle")} testID="auth-invite-closed"
    onBack={onClose ?? onLearner} backLabel={gate("returnToSignIn")}>
    <Text style={access.note} accessibilityLiveRegion="polite">{t("inviteUnavailable")}</Text>
  </ClerkCard>;
  if (step === "invite-proof") return <ClerkCard title={a("mfa.title")}>
    <AccountStepUp level="second_factor" onVerified={afterProof} onCancel={backToStart}
      onBrowserSetup={() => move("invite-browser")} />
  </ClerkCard>;
  if (step === "exchange") return <ClerkExchange plan={plan ?? undefined} intent={family ? "family_signup" : "sign_in"} onAccepted={invitation && onInviteAccepted ? () => onInviteAccepted(acceptedLearner.current, invitation.role) : undefined} onPasswordRequired={onSetup} onBackToStart={backToStart} />;
  if (step === "mfa" && !signIn.supportedSecondFactors?.some(f => ["email_code", "totp", "backup_code"].includes(f.strategy))) {
    return <ClerkCard title={t("mfaHelp")} onBack={backToStart}><Text style={access.body}>{t("mfaHelpBody")}</Text><MobileButton label={t("entryHelp")} onPress={() => void WebBrowser.openBrowserAsync(apiUrl("/signin/recovery"))} /></ClerkCard>;
  }
  if (step === "mfa") return <ClerkMfa factors={signIn.supportedSecondFactors?.filter(f => f.strategy !== "phone_code") ?? []}
    onVerify={async (strategy, code) => {
      const checked = strategy === "totp" ? await signIn.mfa.verifyTOTP({ code }) : strategy === "email_code" ? await signIn.mfa.verifyEmailCode({ code }) :
        strategy === "backup_code" ? await signIn.mfa.verifyBackupCode({ code }) : null;
      if (!checked || checked.error) return a("code.incorrect");
      await finalize(); return null;
    }} onPrepareEmail={async () => (await signIn.mfa.sendEmailCode()).error ? a("code.service") : null}
    onPrepareSms={async () => a("code.service")} onBack={backToStart} />;

  const button = (label: string, action: () => Promise<void>, disabled = false, secondary = false, testID?: string) =>
    <MobileButton key={label} label={label} busy={busy} disabled={busy || disabled} variant={secondary ? "outline" : "primary"} testID={testID} onPress={() => void run(action)} />;
  const emailField = <MobileField label={t("email")} value={email} onChangeText={setEmail} editable={!busy}
    autoComplete="username" textContentType="username" keyboardType="email-address" autoCorrect={false} autoCapitalize="none"
    testID="auth-entry-email-input" onSubmitEditing={() => void run(step === "recover" ? () => send(true) : identify)} />;
  const title = step === "invite" || step === "invite-browser" ? t("invited") : step === "email" ? (signupIntent ? t("createFamily") : t("signIn")) : step === "recover" ? t("reset") :
    step === "code" || step === "reset-code" ? a("code.titleEmail") : step === "password" ? t("passwordTitle") : t("setPassword");
  return <MobileThemeProvider tone="adult"><ClerkCard title={title} showFooter={false} onBack={step !== "migration" && step !== "email" && step !== "invite" && step !== "invite-browser" && !busy ? backToStart : undefined} testID={"auth-entry-" + step}>
    {message ? <Text style={access.note} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text> : null}
    {step === "invite-browser" && invitation && <><Text style={access.body}>{t("browserInvite")}</Text>
      {button(t("openInvite"), async () => {
        const dest = new URL("/accept-invite", process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://app.aivolearning.com");
        dest.searchParams.set("token", invitation.token);
        await WebBrowser.openBrowserAsync(dest.href);
      })}<MobileButton label={t("back")} variant="outline" disabled={busy} onPress={backToStart} /></>}
    {step === "invite" && invitation && <>
      <Text style={access.note}>{invitation.inviterName || invitation.organizationName || t("inviter")}</Text>
      <Text style={access.body}>{t("inviteRole", { role: roleName(invitation.role.toLowerCase()) })}</Text>
      <MobileField label={t("email")} value={invitation.email} editable={false} />
      {button(t("acceptInvite"), () => send(false))}
      {button(t("setupInvite"), setupRecipient, false, true)}
      {onClose && <MobileButton label={t("back")} onPress={onClose} disabled={busy} variant="outline" />}
    </>}
    {step === "email" && (signupIntent ? <>
      <Text style={access.body}>{t("familyOnly")}</Text>{button(t("createFamily"), startFamily, false, false, "auth-create-family")}
      <MobileButton label={t("signIn")} variant="outline" onPress={backToStart} />
    </> : <>{emailField}{button(t("continue"), identify, false, false, "auth-entry-continue")}
      <Text style={access.divider}>{t("or")}</Text>
      {(["google", "apple", "microsoft"] as const).filter(p => methodAvailable(deviceAuthCapabilities(), p)).map(p => button(a("start." + p), () => social(p), false, true))}
      {nativePasskeys() && button(t("usePasskey"), async () => {
        const result = await signIn.passkey({ flow: "discoverable" });
        if (result.error) setMessage(t("passkeyUnavailable")); else await finalize();
      }, false, true)}
      {button(t("createFamily"), startFamily, false, true, "auth-create-family")}
      <MobileButton label={a("start.learner")} variant="outline" onPress={onLearner} testID="auth-learner-mode" />
      {button(t("entryHelp"), async () => { await WebBrowser.openBrowserAsync(apiUrl("/signin/recovery")); }, false, true)}
      {button(t("privacy"), async () => { await WebBrowser.openBrowserAsync(apiUrl("/legal/privacy")); }, false, true)}</>)}
    {step === "recover" && <>{emailField}{button(t("sendCode"), () => send(true))}</>}
    {(step === "password" || step === "new-password" || step === "migration") && <>
      {step === "password" ? <Text style={[access.note, { writingDirection: "ltr" }]}>{address}</Text> : null}
      {step === "migration" ? <Text style={access.note}>{t("migration")}</Text> : null}
      <MobileField label={step === "password" ? a("password.passwordLabel") : t("newPassword")} value={password} onChangeText={setPassword}
        secureTextEntry={!show} editable={!busy} textContentType={step === "password" ? "password" : "newPassword"}
        autoComplete={step === "password" ? "current-password" : "new-password"} autoCapitalize="none" autoCorrect={false}
        onSubmitEditing={() => password && void run(submitPassword)} testID="auth-entry-password-input" />
      <MobileButton label={show ? t("hide") : t("show")} variant="outline" onPress={() => setShow(!show)} />
      {button(step === "password" ? t("signIn") : t("save"), submitPassword, !password, false, "auth-entry-password-submit")}
      {step === "password" && <><MobileButton label={t("forgot")} variant="outline" onPress={() => move("recover")} />
        {button(t("emailCode"), () => send(false), false, true)}</>}
    </>}
    {(step === "code" || step === "reset-code") && <><Text style={access.body} accessibilityLiveRegion="polite">
      {invitation ? t("verifyInvite", { email: "\u2066" + invitation.email + "\u2069" }) : t("neutralCode")}
    </Text>
      <OtpInput value={otp} onChange={setOtp} disabled={busy} accessibilityLabel={a("code.inputLabel")} />
      {button(t("continue"), () => verify(otp), otp.length !== 6)}
      {cooldown > 0 && <Text style={access.body} accessibilityLiveRegion="polite">{t("resendWait")}</Text>}
      {button(t("resend"), resend, cooldown > 0, true)}</>}
  </ClerkCard></MobileThemeProvider>;
}
