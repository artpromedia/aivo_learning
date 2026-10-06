/**
 * Clerk adult authentication flow (ADR 0022, design contract clerk-auth-ux.md).
 *
 * The unified start (A) replaces the pre-auth role picker: identity first, and
 * AIVO assigns roles server-side AFTER the exchange — nothing here ever asserts
 * a role or tenant. Learners never enter this flow (the "I'm a learner" button
 * hands back to the existing picker + PIN world, byte-identical).
 *
 * Success is shown ONLY after BOTH Clerk verification AND the AIVO context
 * exchange succeed (screen X): the exchange interstitial never claims success
 * while pending, and an exchange failure keeps the Clerk session — only the
 * exchange is retried.
 *
 * OAuth (Google/Apple/Microsoft) runs through Clerk's Expo SSO flow with an
 * expo-auth-session redirect back into the app scheme. CLERK DASHBOARD SETUP:
 * under "Native applications", register the redirect URL `aivo://sso-callback`
 * (plus the iOS bundle id `com.aivolearning.aivo` and the Android package
 * `com.aivo.mobile`) — without it the browser hand-off cannot return.
 *
 * Copy: namespace `auth.*` in the shared catalog (contract §5) — the same keys
 * the web flow renders, so the two clients cannot drift.
 */
import * as React from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri } from "expo-auth-session";
import Svg, { Path, Rect } from "react-native-svg";
import {
  isClerkAPIResponseError,
  useAuth,
  useSignIn,
  useSignUp,
  useSSO,
} from "@clerk/expo";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { OtpInput } from "@mobile/components/auth/OtpInput";
import { exchangeClerkSession, requestClerkIdentityReview, type ClerkSessionOutcome } from "@mobile/auth";
import type { ClerkTokenSource } from "@mobile/clerkExchange";
import { isCaptchaBlocked, mapPhoneSendError, mapSocialError, webSignupUrl } from "@mobile/clerkErrors";
import { deviceAuthCapabilities, methodAvailable } from "@mobile/authCapabilities";
import { useApp } from "@mobile/AppContext";

// Finishes any auth session the OS browser left half-open (no-op on native
// cold paths, required for the web preview target).
WebBrowser.maybeCompleteAuthSession();

const LOGO = require("@assets/aivo-logo-purple.png");
const CLOUD = require("@assets/cloud-coach.png");

/** The OAuth return address registered in the Clerk Dashboard (see header). */
const SSO_REDIRECT = () => makeRedirectUri({ scheme: "aivo", path: "sso-callback" });

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

/** "jane.doe@gmail.com" → "j•••@gmail.com" for display; the SR label reads the
 *  domain naturally instead of the bullets (§6). */
function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return email;
  return `${email[0]}•••${email.slice(at)}`;
}

/** "+15551234567" → "+1 ••• ••• 4567". */
function maskPhone(phone: string): string {
  const tail = phone.replace(/[^0-9]/g, "").slice(-4);
  return `••• ••• ${tail}`;
}

const EMAIL_RE = /.+@.+\..+/;
/** E.164-ish: "+" then 8–15 digits. Display formatting never mutates this. */
const PHONE_RE = /^\+[0-9]{8,15}$/;

// ---------------------------------------------------------------------------
// Provider marks (monochrome by design-token rule: raw brand hex is banned by
// the token audit outside tokens.json, so the marks render single-colour).
// ---------------------------------------------------------------------------

function GoogleMark({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M21.35 11.1H12v3.7h5.4c-.5 2.4-2.6 3.9-5.4 3.9a6 6 0 1 1 0-12c1.5 0 2.9.55 4 1.45l2.8-2.8A9.9 9.9 0 0 0 12 2a10 10 0 1 0 0 20c5.7 0 9.6-4 9.6-9.7 0-.4-.1-.8-.25-1.2Z"
      />
    </Svg>
  );
}

function AppleMark({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M16.36 12.94c-.02-2.04 1.67-3.02 1.75-3.07-.95-1.39-2.43-1.58-2.96-1.6-1.26-.13-2.45.74-3.09.74-.63 0-1.62-.72-2.66-.7-1.37.02-2.63.8-3.33 2.02-1.42 2.46-.36 6.1 1.02 8.1.67.98 1.48 2.08 2.54 2.04 1.02-.04 1.4-.66 2.63-.66 1.22 0 1.57.66 2.65.64 1.1-.02 1.79-1 2.46-1.98.77-1.13 1.09-2.23 1.11-2.29-.02-.01-2.13-.82-2.12-3.24ZM14.3 6.93c.56-.68.94-1.62.84-2.57-.81.03-1.79.54-2.37 1.22-.52.6-.98 1.57-.86 2.5.9.07 1.82-.46 2.39-1.15Z"
      />
    </Svg>
  );
}

function MicrosoftMark({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="3" width="8.5" height="8.5" fill={color} />
      <Rect x="12.5" y="3" width="8.5" height="8.5" fill={color} opacity={0.75} />
      <Rect x="3" y="12.5" width="8.5" height="8.5" fill={color} opacity={0.75} />
      <Rect x="12.5" y="12.5" width="8.5" height="8.5" fill={color} opacity={0.55} />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Shared scaffold
// ---------------------------------------------------------------------------

function ClerkCard({
  title,
  sub,
  onBack,
  backLabel,
  testID,
  titleRole = "header",
  children,
}: {
  title: string;
  sub?: string;
  onBack?: () => void;
  backLabel?: string;
  /** E2E screen id (§6 matrix) on the card root View — never the ScrollView. */
  testID?: string;
  /** Exchange failed/terminal cards announce their title as an alert (§5). */
  titleRole?: "header" | "alert";
  children: React.ReactNode;
}) {
  const t = useTranslations("auth");
  // Secure footer copy is shared with the legacy auth screens (one catalog).
  const tm = useTranslations("mobile.pages.authScreens");
  const scroll = (
    <ScrollView
      contentContainerStyle={s.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={s.card} testID={testID}>
        <Image source={LOGO} style={s.logo} />
        <Text style={s.title} accessibilityRole={titleRole}>{title}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
        {children}
        {onBack ? (
          <Pressable onPress={onBack} style={s.back} hitSlop={8} accessibilityRole="button">
            <Text style={s.backText}>{backLabel ?? t("code.restartCta")}</Text>
          </Pressable>
        ) : null}
        <View style={s.secure}>
          <Icon name="shield" size={14} color={C.primary} />
          <Text style={s.secureText}>{tm("secureFooter")}</Text>
        </View>
      </View>
    </ScrollView>
  );
  // §4.1: iOS pads for the keyboard so the field + CTA stay reachable (no
  // header above, so no vertical offset; zero delta while the keyboard is
  // closed). Android relies on adjustResize — no wrapper, no double-compensate.
  return Platform.OS === "ios" ? (
    <KeyboardAvoidingView behavior="padding" style={s.kav}>{scroll}</KeyboardAvoidingView>
  ) : (
    scroll
  );
}

function Cta({ label, onPress, disabled, busy, testID }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={disabled || busy ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      testID={testID}
      style={[s.cta, (disabled || busy) && { opacity: 0.55 }, !disabled && !busy && shadowPurple(10)]}
    >
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.ctaText}>{label}</Text>}
      </LinearGradient>
    </Pressable>
  );
}

/** 30s resend countdown (§4 ResendButton): announces readiness politely. */
function ResendRow({ onResend, busy }: { onResend: () => Promise<void>; busy: boolean }) {
  const t = useTranslations("auth");
  const [seconds, setSeconds] = React.useState(30);
  React.useEffect(() => {
    if (seconds <= 0) return;
    const id = setInterval(() => setSeconds((v) => v - 1), 1000);
    return () => clearInterval(id);
  }, [seconds]);
  const ready = seconds <= 0;
  return (
    <Pressable
      style={s.linkRow}
      hitSlop={8}
      disabled={!ready || busy}
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityLabel={ready ? t("code.resendReady") : undefined}
      // One component, one id (§6): every resend surface is auth-resend.
      testID="auth-resend"
      onPress={() => {
        setSeconds(30);
        void onResend();
      }}
    >
      <Text style={s.linkText}>
        {ready ? (
          <Text style={s.linkAccent}>{t("code.resend")}</Text>
        ) : (
          t("code.resendIn", { time: `0:${String(seconds).padStart(2, "0")}` })
        )}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Flow state
// ---------------------------------------------------------------------------

type CodeFlow = "signin" | "signup";

type Step =
  | { id: "start" }
  | { id: "email" }
  | { id: "email-code"; identifier: string; flow: CodeFlow }
  | { id: "phone" }
  | { id: "sms-code"; identifier: string; flow: CodeFlow }
  | { id: "password" }
  | { id: "sso" }
  | { id: "mfa" }
  | { id: "exchange" }
  // Bot protection (smart CAPTCHA) cannot mount in a native app, so when the
  // instance challenges a NEW account's signUp.create, registration finishes
  // on the web and the user signs in here afterwards (see clerkErrors.ts).
  | { id: "web-signup" };

export interface ClerkAdultAuthProps {
  /** Pre-selected plan from an aivo://signin?plan=… link — forwarded into the
   *  exchange body so the choice survives authentication. */
  plan?: string | null;
  /** "I'm a learner" → the existing picker + PIN world (unchanged). */
  onLearner: () => void;
}

/**
 * The adult sign-in flow orchestrator. Mounted by Login when the build's
 * auth-provider mode is not legacy; must live under ClerkProvider.
 */
export function ClerkAdultAuth({ plan, onLearner }: ClerkAdultAuthProps) {
  const t = useTranslations("auth");
  // @clerk/expo 4.x exposes the "future" custom-flow resources: methods return
  // `{ error }` instead of throwing, and a completed attempt is promoted to
  // the active session via `finalize()`.
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { startSSOFlow } = useSSO();

  const [step, setStep] = React.useState<Step>({ id: "start" });
  // Diagnostic only: the Clerk machine code behind the CURRENT banner. Never
  // shown to anyone — it is rendered into a zero-size node so a failing E2E
  // hierarchy names the exact code instead of leaving us to guess from copy
  // (run #83: a wrong OTP produced the generic "trouble checking codes"
  // banner, and nothing in the artifacts said which code Clerk returned).
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Warm the Android custom tab so the OAuth hand-off opens instantly.
  React.useEffect(() => {
    void WebBrowser.warmUpAsync().catch(() => {});
    return () => {
      void WebBrowser.coolDownAsync().catch(() => {});
    };
  }, []);

  const go = React.useCallback((next: Step) => {
    setError(null);
    setNotice(null);
    setStep(next);
  }, []);

  /** Honest, enumeration-safe copy for a returned Clerk error. */
  const errorMessage = React.useCallback(
    (error: { code?: string } | null): string => {
      const code = error?.code ?? "";
      if (code === "form_code_incorrect") return t("code.incorrect");
      if (code === "verification_expired") return t("code.expired");
      if (code === "too_many_requests") return t("code.rate");
      if (code.includes("network")) return t("code.offline");
      return t("code.service");
    },
    [t],
  );

  /** Set the banner AND remember the machine code for the diagnostic node. */
  const showError = React.useCallback(
    (error: { code?: string } | null): void => {
      setErrorCode(error?.code ?? null);
      // setError, NOT showError: calling this back into itself is unbounded
      // recursion, and it cost run #90's clerk-email-wrong-code on both
      // platforms. setErrorCode above still ran, so the failure hierarchy
      // showed auth-error-code-api_response_error with the CTA stuck on
      // "busy" and no banner at all — the RangeError escaped the async
      // handler before its setBusy(false) could run, stranding the user on a
      // spinner after ANY Clerk error, on every screen.
      setError(errorMessage(error));
    },
    [errorMessage],
  );

  // ── Social (D) ────────────────────────────────────────────────────────────
  const onSocial = React.useCallback(
    async (provider: "google" | "apple" | "microsoft") => {
      if (busy) return;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const { createdSessionId, setActive, signIn: ssoSignIn, signUp: ssoSignUp, authSessionResult } =
          await startSSOFlow({ strategy: `oauth_${provider}`, redirectUrl: SSO_REDIRECT() });
        if (createdSessionId && setActive) {
          await setActive({ session: createdSessionId });
          go({ id: "exchange" });
          return;
        }
        if (authSessionResult?.type === "cancel" || authSessionResult?.type === "dismiss") {
          // Canceled is a DISTINCT state, not an error (contract A/D).
          setNotice(t("social.canceledBody"));
          return;
        }
        if (ssoSignIn?.status === "needs_second_factor" || ssoSignIn?.status === "needs_client_trust") {
          go({ id: "mfa" });
          return;
        }
        if (ssoSignUp && ssoSignUp.unverifiedFields?.includes("email_address")) {
          // Provider shared an unverified address (D.verify-email): confirm it
          // with an email code through the SAME code screen.
          await signUp.verifications.sendEmailCode();
          go({ id: "email-code", identifier: ssoSignUp.emailAddress ?? "", flow: "signup" });
          return;
        }
        setError(t("social.errorBody"));
      } catch (e) {
        if (isClerkAPIResponseError(e) && e.errors.some((err) => isCaptchaBlocked(err))) {
          // The provider round-trip succeeded but the instance's bot
          // protection blocked the native sign-up transfer — web hand-off.
          go({ id: "web-signup" });
        } else {
          // Sanitized machine-code mapping only (spec/06, web parity:
          // clerk-errors.ts#mapSocialError). Native has no navigator.onLine,
          // so the existing heuristic stands in: a non-Clerk-API throw from
          // the browser hand-off is connectivity, not a provider verdict.
          const kind = mapSocialError(
            isClerkAPIResponseError(e) ? e : null,
            !isClerkAPIResponseError(e),
          );
          if (kind === "canceled") {
            // Canceled is a DISTINCT state, not an error (contract A/D).
            setNotice(t("social.canceledBody"));
          } else if (kind === "offline") {
            setError(t("code.offline"));
          } else if (kind === "rate_limited") {
            setError(t("code.rate"));
          } else {
            // provider_disabled / credentials_missing / redirect_invalid /
            // service — and popup_blocked, which expo-web-browser makes
            // unreachable on native but the shared taxonomy still maps.
            setError(t("social.errorBody"));
          }
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, startSSOFlow, signUp, go, t],
  );

  // ── Email code (B1 → B2) ─────────────────────────────────────────────────
  const startEmail = React.useCallback(
    async (email: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      const { error } = await signIn.emailCode.sendCode({ emailAddress: email });
      if (!error) {
        go({ id: "email-code", identifier: email, flow: "signin" });
        setBusy(false);
        return;
      }
      if (error.code === "form_identifier_not_found") {
        // New address → sign-up. The next screen is IDENTICAL either way
        // (enumeration-safe); AIVO assigns PARENT server-side at exchange.
        const created = await signUp.create({ emailAddress: email });
        if (!created.error) {
          const sent = await signUp.verifications.sendEmailCode();
          if (!sent.error) {
            go({ id: "email-code", identifier: email, flow: "signup" });
            setBusy(false);
            return;
          }
          showError((sent.error));
        } else if (isCaptchaBlocked(created.error)) {
          // The instance's bot protection blocked a NATIVE sign-up (no DOM
          // for the CAPTCHA widget). Not an outage — hand off to the web.
          go({ id: "web-signup" });
        } else {
          showError((created.error));
        }
      } else {
        showError((error));
      }
      setBusy(false);
    },
    [busy, signIn, signUp, go, errorMessage],
  );

  /**
   * A verified code can still leave the sign-up at `missing_requirements`:
   * the instance demands a field this passwordless parent flow never asks for
   * (phone, username, password, legal acceptance). Reporting that as a code
   * or service failure is a lie the person cannot act on — web parity, see
   * signUpBlockedField in apps/web/.../clerk-errors.ts.
   */
  const signUpIsBlocked = React.useCallback(
    () => signUp.status === "missing_requirements",
    [signUp],
  );

  const verifyEmailCode = React.useCallback(
    async (code: string, flow: CodeFlow) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      if (flow === "signup") {
        const { error } = await signUp.verifications.verifyEmailCode({ code });
        if (error) {
          showError((error));
        } else if (signUp.status === "complete") {
          const fin = await signUp.finalize();
          if (fin.error) showError((fin.error));
          else {
            go({ id: "exchange" });
            setBusy(false);
            return;
          }
        } else {
          setError(signUpIsBlocked() ? t("code.incomplete") : t("code.service"));
        }
      } else {
        const { error } = await signIn.emailCode.verifyCode({ code });
        if (error) {
          showError((error));
        } else if (signIn.status === "complete") {
          const fin = await signIn.finalize();
          if (fin.error) showError((fin.error));
          else {
            go({ id: "exchange" });
            setBusy(false);
            return;
          }
        } else if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") {
          go({ id: "mfa" });
          setBusy(false);
          return;
        } else {
          setError(t("code.service"));
        }
      }
      setBusy(false);
    },
    [busy, signIn, signUp, go, errorMessage, t],
  );

  const resendEmailCode = React.useCallback(
    async (flow: CodeFlow) => {
      setError(null);
      const { error } =
        flow === "signup" ? await signUp.verifications.sendEmailCode() : await signIn.emailCode.sendCode();
      if (error) showError((error));
    },
    [signIn, signUp, errorMessage],
  );

  // ── Phone code (C1 → C2) ─────────────────────────────────────────────────

  /**
   * Entry-stage phone failures (C1, spec/07): the send failed BEFORE any code
   * existed, so every message speaks about the CHANNEL — the number, the
   * region, the pause, connectivity — never about checking codes. Region,
   * abuse-pause and rate-limit are DISTINCT states (web parity:
   * PhoneEntry.tsx#mapPhoneEntryError); the typed number stays intact on
   * every recoverable branch — the entry screen never unmounts on error.
   */
  const showPhoneSendError = React.useCallback(
    (error: { code?: string } | null): void => {
      setErrorCode(error?.code ?? null);
      if ((error?.code ?? "").includes("network")) {
        // Same connectivity heuristic as errorMessage — nothing was sent yet.
        setError(t("phone.offline"));
        return;
      }
      // locallyPlausible=true: the number passed the local PHONE_RE gate
      // before submit, so a server param rejection means the instance can't
      // take SMS (identification off/unconfigured) — never a typo.
      switch (mapPhoneSendError(error, true)) {
        case "unavailable":
          setError(t("phone.unavailable"));
          break;
        case "unsupported_region":
          setError(t("phone.unsupported"));
          break;
        case "rate_limited":
          setError(t("code.rate"));
          break;
        case "abuse_paused":
          setError(t("sms.abuse"));
          break;
        case "invalid":
          setError(t("phone.invalid"));
          break;
        default:
          setError(t("phone.sendFailed"));
      }
    },
    [t],
  );

  // NOTE (spec/07 "No phone_code factor"): the web checks the sign-in
  // resource's supportedFirstFactors BEFORE preparing the SMS factor and maps
  // an absent phone_code factor to auth.phone.channelUnavailable. The
  // @clerk/expo 4.x "future" resource used here sends in ONE call
  // (signIn.phoneCode.sendCode) with no create/prepare split, so there is no
  // pre-send factor list to inspect without abandoning the SDK usage pattern;
  // the instance's refusal instead comes back as a param rejection, which
  // showPhoneSendError maps to the same channel guidance (phone.unavailable).
  const startPhone = React.useCallback(
    async (phone: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      const { error } = await signIn.phoneCode.sendCode({ phoneNumber: phone });
      if (!error) {
        go({ id: "sms-code", identifier: phone, flow: "signin" });
        setBusy(false);
        return;
      }
      if (error.code === "form_identifier_not_found") {
        const created = await signUp.create({ phoneNumber: phone });
        if (!created.error) {
          const sent = await signUp.verifications.sendPhoneCode();
          if (!sent.error) {
            go({ id: "sms-code", identifier: phone, flow: "signup" });
            setBusy(false);
            return;
          }
          showPhoneSendError(sent.error);
        } else if (isCaptchaBlocked(created.error)) {
          // Same native CAPTCHA wall as the email lane — web hand-off.
          go({ id: "web-signup" });
        } else {
          showPhoneSendError(created.error);
        }
      } else {
        showPhoneSendError(error);
      }
      setBusy(false);
    },
    [busy, signIn, signUp, go, showPhoneSendError],
  );

  const verifySmsCode = React.useCallback(
    async (code: string, flow: CodeFlow) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      if (flow === "signup") {
        const { error } = await signUp.verifications.verifyPhoneCode({ code });
        if (error) {
          showError((error));
        } else if (signUp.status === "complete") {
          const fin = await signUp.finalize();
          if (fin.error) showError((fin.error));
          else {
            go({ id: "exchange" });
            setBusy(false);
            return;
          }
        } else {
          setError(signUpIsBlocked() ? t("code.incomplete") : t("code.service"));
        }
      } else {
        const { error } = await signIn.phoneCode.verifyCode({ code });
        if (error) {
          showError((error));
        } else if (signIn.status === "complete") {
          const fin = await signIn.finalize();
          if (fin.error) showError((fin.error));
          else {
            go({ id: "exchange" });
            setBusy(false);
            return;
          }
        } else if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") {
          go({ id: "mfa" });
          setBusy(false);
          return;
        } else {
          setError(t("code.service"));
        }
      }
      setBusy(false);
    },
    [busy, signIn, signUp, go, errorMessage, t],
  );

  const resendSmsCode = React.useCallback(
    async (flow: CodeFlow) => {
      setError(null);
      const { error } =
        flow === "signup" ? await signUp.verifications.sendPhoneCode() : await signIn.phoneCode.sendCode();
      if (error) showError((error));
    },
    [signIn, signUp, errorMessage],
  );

  // ── Password (P — migrated accounts) ─────────────────────────────────────
  const onPassword = React.useCallback(
    async (identifier: string, password: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      const { error } = await signIn.password({ identifier, password });
      if (error) {
        // ONE message for wrong-password AND unknown-account (enumeration-safe).
        if (error.code === "strategy_for_user_invalid" || error.code === "form_strategy_invalid") {
          // Account exists but has no password credential (signed up via
          // code/social; migration hasn't set one) — guide to the code flow.
          setError(t("password.noPassword"));
        } else if (error.code === "form_password_incorrect" || error.code === "form_identifier_not_found") {
          setError(t("password.noMatch"));
        } else if (error.code === "too_many_requests") {
          setError(t("code.rate"));
        } else {
          showError((error));
        }
      } else if (signIn.status === "complete") {
        const fin = await signIn.finalize();
        if (fin.error) showError((fin.error));
        else {
          go({ id: "exchange" });
          setBusy(false);
          return;
        }
      } else if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") {
        go({ id: "mfa" });
        setBusy(false);
        return;
      } else {
        setError(t("code.service"));
      }
      setBusy(false);
    },
    [busy, signIn, go, errorMessage, t],
  );

  // ── Enterprise SSO (J) ───────────────────────────────────────────────────
  const onEnterpriseSso = React.useCallback(
    async (email: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const { createdSessionId, setActive, authSessionResult } = await startSSOFlow({
          strategy: "enterprise_sso",
          identifier: email,
          redirectUrl: SSO_REDIRECT(),
        });
        if (createdSessionId && setActive) {
          await setActive({ session: createdSessionId });
          go({ id: "exchange" });
          return;
        }
        if (authSessionResult?.type === "cancel" || authSessionResult?.type === "dismiss") {
          setNotice(t("social.canceledBody"));
          return;
        }
        setError(t("ssoStart.domainUnknown"));
      } catch (e) {
        setError(isClerkAPIResponseError(e) ? t("ssoStart.domainUnknown") : t("code.offline"));
      } finally {
        setBusy(false);
      }
    },
    [busy, startSSOFlow, go, t],
  );

  // ── MFA (M) ──────────────────────────────────────────────────────────────
  const onMfaVerify = React.useCallback(
    async (
      strategy: "totp" | "phone_code" | "email_code" | "backup_code",
      code: string,
    ): Promise<string | null> => {
      const { error } =
        strategy === "totp"
          ? await signIn.mfa.verifyTOTP({ code })
          : strategy === "phone_code"
            ? await signIn.mfa.verifyPhoneCode({ code })
            : strategy === "email_code"
              ? await signIn.mfa.verifyEmailCode({ code })
              : await signIn.mfa.verifyBackupCode({ code });
      if (error) return errorMessage(error);
      if (signIn.status === "complete") {
        const fin = await signIn.finalize();
        if (fin.error) return errorMessage(fin.error);
        go({ id: "exchange" });
        return null;
      }
      return t("code.service");
    },
    [signIn, go, errorMessage, t],
  );

  const onMfaPrepareSms = React.useCallback(async (): Promise<string | null> => {
    const { error } = await signIn.mfa.sendPhoneCode();
    return error ? errorMessage(error) : null;
  }, [signIn, errorMessage]);

  // Device Trust's default challenge factor (needs_client_trust) is an email
  // code — same explicit-prepare pattern as SMS.
  const onMfaPrepareEmail = React.useCallback(async (): Promise<string | null> => {
    const { error } = await signIn.mfa.sendEmailCode();
    return error ? errorMessage(error) : null;
  }, [signIn, errorMessage]);

  const backToStart = React.useCallback(() => go({ id: "start" }), [go]);

  // Defense in depth: with the phone capability withdrawn the entry point is
  // not rendered, so a phone/sms-code step can only come from stale state (a
  // mid-session flag flip, or a restored step). Resolve it to the start
  // screen rather than showing a lane this build does not offer. Same gate
  // ClerkStart renders by: the spec/03 capability (policy flag AND
  // certification), not the bare SMS flag.
  const view: Step =
    (step.id === "phone" || step.id === "sms-code") &&
    !methodAvailable(deviceAuthCapabilities(), "phone_code")
      ? { id: "start" }
      : step;

  const stepView = ((): React.ReactElement => {
  switch (view.id) {
    case "email":
      return (
        <ClerkEmailEntry busy={busy} error={error} onSubmit={startEmail} onBack={backToStart} />
      );
    case "email-code":
      return (
        <ClerkEmailCode
          masked={maskEmail(view.identifier)}
          busy={busy}
          error={error}
          onVerify={(code) => void verifyEmailCode(code, view.flow)}
          onResend={() => resendEmailCode(view.flow)}
          onUseAnotherMethod={backToStart}
          onBack={() => go({ id: "email" })}
        />
      );
    case "phone":
      return (
        <ClerkPhoneEntry busy={busy} error={error} onSubmit={startPhone} onBack={backToStart} />
      );
    case "sms-code":
      return (
        <ClerkSmsCode
          masked={maskPhone(view.identifier)}
          busy={busy}
          error={error}
          onVerify={(code) => void verifySmsCode(code, view.flow)}
          onResend={() => resendSmsCode(view.flow)}
          onUseEmail={() => go({ id: "email" })}
          onBack={() => go({ id: "phone" })}
        />
      );
    case "password":
      return (
        <ClerkPassword
          busy={busy}
          error={error}
          onSubmit={onPassword}
          onEmailCodeInstead={(email) => (EMAIL_RE.test(email) ? void startEmail(email) : go({ id: "email" }))}
          onBack={backToStart}
        />
      );
    case "sso":
      return <ClerkSsoEntry busy={busy} error={error} notice={notice} onSubmit={onEnterpriseSso} onBack={backToStart} />;
    case "mfa":
      return (
        <ClerkMfa
          factors={signIn.supportedSecondFactors}
          onVerify={onMfaVerify}
          onPrepareSms={onMfaPrepareSms}
          onPrepareEmail={onMfaPrepareEmail}
          onBack={backToStart}
        />
      );
    case "web-signup":
      return <ClerkWebSignup onBack={backToStart} />;
    case "exchange":
      return <ClerkExchange plan={plan ?? undefined} onBackToStart={backToStart} />;
    default:
      return (
        <ClerkStart
          busy={busy}
          error={error}
          notice={notice}
          plan={plan ?? undefined}
          onSocial={(p) => void onSocial(p)}
          onEmail={() => go({ id: "email" })}
          onPhone={() => go({ id: "phone" })}
          onPassword={() => go({ id: "password" })}
          onSso={() => go({ id: "sso" })}
          onLearner={onLearner}
        />
      );
  }
  })();

  return (
    <>
      {stepView}
      {/* 1x1, no copy, no PII: purely so a failure hierarchy names the Clerk
          error code (it is how run #90's showError recursion was found).
          testID ONLY — the accessibilityLabel that used to sit here existed
          because the hierarchy digest printed copy and not identifiers, which
          is no longer true, and it made this machine code look like
          user-visible text to the localization audit. That audit was RIGHT to
          fail: a11y labels are copy, and copy belongs in a message key. */}
      {errorCode ? (
        <View testID={`auth-error-code-${errorCode}`} style={s.diagnosticPixel} collapsable={false} />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// A · Unified start
// ---------------------------------------------------------------------------

export function ClerkStart({
  busy,
  error,
  notice,
  plan,
  onSocial,
  onEmail,
  onPhone,
  onPassword,
  onSso,
  onLearner,
}: {
  busy: boolean;
  error: string | null;
  notice: string | null;
  plan?: string;
  onSocial: (provider: "google" | "apple" | "microsoft") => void;
  onEmail: () => void;
  onPhone: () => void;
  onPassword: () => void;
  onSso: () => void;
  onLearner: () => void;
}) {
  const t = useTranslations("auth");
  // Method rendering is CAPABILITY-DRIVEN (spec/03 via authCapabilities): a
  // method renders only when its capability state is "available" — never a
  // disabled/greyed-out button. Env-derived, so constant for the build.
  const caps = React.useMemo(() => deviceAuthCapabilities(), []);
  // Platform-native ordering: Apple leads on iOS, Google leads on Android.
  // The order is STABLE — a withdrawn provider shortens the list without
  // reshuffling it, so muscle memory survives.
  const providerOrder: ("apple" | "google" | "microsoft")[] =
    Platform.OS === "ios" ? ["apple", "google", "microsoft"] : ["google", "apple", "microsoft"];
  const providers = providerOrder.filter((p) => methodAvailable(caps, p));
  const disabled = busy;
  // Same unified flow, two framings (mirrors web's /signin?intent=signup):
  // the toggle only swaps the heading copy — the steps are identical.
  const [signupIntent, setSignupIntent] = React.useState(false);
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.card} testID="auth-clerk-start-screen">
        <Image source={LOGO} style={s.logo} />
        <Image source={CLOUD} style={s.cloud} accessibilityElementsHidden importantForAccessibility="no" />
        <Text style={s.title} accessibilityRole="header">
          {signupIntent ? t("start.titleSignup") : t("start.title")}
        </Text>
        <Text style={s.sub}>{signupIntent ? t("start.subtitleSignup") : t("start.subtitle")}</Text>
        {plan ? (
          <View style={s.planBanner}>
            <Text style={s.planBannerText}>{t("start.planBanner", { plan })}</Text>
          </View>
        ) : null}
        {caps.providerOutage ? (
          // Social policy is ON but every provider is down (runtime outage,
          // not policy): say so honestly instead of silently shortening the
          // list (web parity: UnifiedStart's providerOutage banner).
          <Text style={s.notice} accessibilityLiveRegion="polite" testID="auth-provider-outage-banner">
            {t("start.providerOutage")}
          </Text>
        ) : null}
        {notice ? (
          <Text style={s.notice} accessibilityLiveRegion="polite" testID="auth-notice-banner">{notice}</Text>
        ) : null}
        {error ? (
          <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text>
        ) : null}

        {providers.map((p) => {
          const label = t(`start.${p}`);
          const dark = p === "apple";
          return (
            <Pressable
              key={p}
              onPress={() => onSocial(p)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={label}
              testID={`auth-clerk-${p}`}
              style={[s.provider, dark && s.providerDark, disabled && { opacity: 0.55 }]}
            >
              {p === "google" ? (
                <GoogleMark color={dark ? "#fff" : C.slateInk} />
              ) : p === "apple" ? (
                <AppleMark color={dark ? "#fff" : C.slateInk} />
              ) : (
                <MicrosoftMark color={dark ? "#fff" : C.slateInk} />
              )}
              <Text style={[s.providerText, dark && s.providerTextDark]}>{label}</Text>
            </Pressable>
          );
        })}

        {/* The divider separates providers from the code lanes — with no
            provider rendered there is nothing to separate, so it collapses. */}
        {providers.length > 0 ? (
          <View style={s.divider}>
            <View style={s.line} />
            <Text style={s.or}>{t("start.or")}</Text>
            <View style={s.line} />
          </View>
        ) : null}

        <Pressable onPress={onEmail} disabled={disabled} accessibilityRole="button" testID="auth-clerk-email-method" style={[s.methodPrimary, disabled && { opacity: 0.55 }]}>
          <Icon name="mail" size={16} color="#fff" />
          <Text style={s.methodPrimaryText}>{t("start.email")}</Text>
        </Pressable>
        {/* SMS ships DARK unless the build opts in: it is the one spend-bearing,
            abuse-attractive factor (docs/auth/clerk-sms-operations.md), gated
            on web by CLERK_SMS_ENABLED. The capability composes that same
            policy flag with the instance-certification manifest (spec/03), so
            a production build can neither offer a lane the org keeps closed
            NOR one the Clerk instance was never certified for. */}
        {methodAvailable(caps, "phone_code") ? (
          <Pressable onPress={onPhone} disabled={disabled} accessibilityRole="button" testID="auth-clerk-phone-method" style={[s.methodSecondary, disabled && { opacity: 0.55 }]}>
            <Text style={s.methodSecondaryText}>{t("start.phone")}</Text>
          </Pressable>
        ) : null}

        <View style={s.linkPairRow}>
          <Pressable onPress={onPassword} hitSlop={8} accessibilityRole="button" testID="auth-clerk-password-link">
            <Text style={s.linkAccent}>{t("start.password")}</Text>
          </Pressable>
          <Pressable onPress={onSso} hitSlop={8} accessibilityRole="button" testID="auth-clerk-sso-link">
            <Text style={s.linkAccent}>{t("start.sso")}</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => setSignupIntent((v) => !v)}
          hitSlop={8}
          accessibilityRole="button"
          testID="auth-clerk-intent-toggle"
          style={s.intentToggle}
        >
          <Text style={s.linkAccent}>
            {signupIntent ? t("start.haveAccount") : t("start.createAccount")}
          </Text>
        </Pressable>

        <Pressable onPress={onLearner} accessibilityRole="button" testID="auth-learner-mode" style={s.learner}>
          <Icon name="learners" size={16} color={C.primary} />
          <Text style={s.learnerText}>{t("start.learner")}</Text>
        </Pressable>
        <Text style={s.terms}>{t("start.learnerHint")}</Text>
      </View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// B1 · Email entry
// ---------------------------------------------------------------------------

export function ClerkEmailEntry({
  busy,
  error,
  onSubmit,
  onBack,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (email: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [email, setEmail] = React.useState("");
  const valid = EMAIL_RE.test(email.trim());
  return (
    <ClerkCard title={t("email.title")} sub={t("email.help")} onBack={onBack} backLabel={t("code.restartCta")} testID="auth-clerk-email-screen">
      <Text style={s.label}>{t("email.label")}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        placeholder={t("email.placeholder")}
        placeholderTextColor={C.slateMutedLight}
        onSubmitEditing={() => valid && onSubmit(email.trim().toLowerCase())}
        style={s.input}
        accessibilityLabel={t("email.label")}
        testID="auth-clerk-email-input"
      />
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("email.cta")} busy={busy} disabled={!valid} onPress={() => onSubmit(email.trim().toLowerCase())} testID="auth-clerk-email-submit" />
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// B1a · Web sign-up hand-off — the instance's bot protection (smart CAPTCHA)
// cannot mount in a native app, so NEW accounts are created on the web and
// signed in here afterwards. Reached only when signUp.create returns a
// captcha_* code; existing accounts never see this screen.
// ---------------------------------------------------------------------------

export function ClerkWebSignup({ onBack }: { onBack: () => void }) {
  const t = useTranslations("auth");
  return (
    <ClerkCard
      title={t("webSignup.title")}
      sub={t("webSignup.body")}
      onBack={onBack}
      backLabel={t("webSignup.back")}
      testID="auth-clerk-web-signup-screen"
    >
      <Cta
        label={t("webSignup.cta")}
        busy={false}
        disabled={false}
        onPress={() => void WebBrowser.openBrowserAsync(webSignupUrl())}
        testID="auth-web-signup-open"
      />
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// B2 · Email code
// ---------------------------------------------------------------------------

export function ClerkEmailCode({
  masked,
  busy,
  error,
  onVerify,
  onResend,
  onUseAnotherMethod,
  onBack,
}: {
  masked: string;
  busy: boolean;
  error: string | null;
  onVerify: (code: string) => void;
  onResend: () => Promise<void>;
  onUseAnotherMethod: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [code, setCode] = React.useState("");
  React.useEffect(() => {
    if (error) setCode("");
  }, [error]);
  return (
    <ClerkCard
      title={t("code.titleEmail")}
      sub={`${t("code.sentEmail", { maskedEmail: masked })} ${t("code.expiresIn")}`}
      onBack={onBack}
      backLabel={t("code.changeEmail")}
      testID="auth-clerk-code-screen"
    >
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={onVerify}
        disabled={busy}
        error={!!error}
        accessibilityLabel={t("code.inputLabel")}
        testID="auth-clerk-code-input"
      />
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("code.cta")} busy={busy} disabled={code.length !== 6} onPress={() => onVerify(code)} testID="auth-clerk-code-submit" />
      <ResendRow onResend={onResend} busy={busy} />
      <Pressable style={s.linkRow} hitSlop={8} onPress={onUseAnotherMethod} accessibilityRole="button" testID="auth-another-method">
        <Text style={s.linkAccent}>{t("code.anotherMethod")}</Text>
      </Pressable>
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// C1 · Phone entry
// ---------------------------------------------------------------------------

export function ClerkPhoneEntry({
  busy,
  error,
  onSubmit,
  onBack,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (e164: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [phone, setPhone] = React.useState("+1");
  // Canonical E.164 digits; display formatting never mutates them (§4).
  const canonical = phone.replace(/[^0-9+]/g, "");
  const valid = PHONE_RE.test(canonical);
  return (
    <ClerkCard title={t("phone.title")} sub={t("phone.rates")} onBack={onBack} backLabel={t("code.restartCta")} testID="auth-clerk-phone-screen">
      <Text style={s.label}>{t("phone.label")}</Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        editable={!busy}
        autoFocus
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        placeholder="+1 555 0123"
        placeholderTextColor={C.slateMutedLight}
        onSubmitEditing={() => valid && onSubmit(canonical)}
        style={s.input}
        accessibilityLabel={t("phone.label")}
        testID="auth-clerk-phone-input"
      />
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("phone.cta")} busy={busy} disabled={!valid} onPress={() => onSubmit(canonical)} testID="auth-clerk-phone-submit" />
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// C2 · SMS code
// ---------------------------------------------------------------------------

export function ClerkSmsCode({
  masked,
  busy,
  error,
  onVerify,
  onResend,
  onUseEmail,
  onBack,
}: {
  masked: string;
  busy: boolean;
  error: string | null;
  onVerify: (code: string) => void;
  onResend: () => Promise<void>;
  onUseEmail: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [code, setCode] = React.useState("");
  // Delayed-delivery help (C2.delayed-help): appears after 45s without a code.
  const [delayed, setDelayed] = React.useState(false);
  React.useEffect(() => {
    const id = setTimeout(() => setDelayed(true), 45_000);
    return () => clearTimeout(id);
  }, []);
  React.useEffect(() => {
    if (error) setCode("");
  }, [error]);
  return (
    <ClerkCard title={t("code.titleSms")} sub={t("code.sentSms", { maskedPhone: masked })} onBack={onBack} backLabel={t("code.changePhone")} testID="auth-clerk-sms-screen">
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={onVerify}
        disabled={busy}
        error={!!error}
        accessibilityLabel={t("code.inputLabel")}
        testID="auth-clerk-sms-input"
      />
      {delayed && !error ? (
        <Text style={s.helperCenter} accessibilityLiveRegion="polite">{t("sms.delayed")}</Text>
      ) : null}
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("code.cta")} busy={busy} disabled={code.length !== 6} onPress={() => onVerify(code)} testID="auth-clerk-sms-submit" />
      <ResendRow onResend={onResend} busy={busy} />
      <Pressable style={s.linkRow} hitSlop={8} onPress={onUseEmail} accessibilityRole="button" testID="auth-use-email-instead">
        <Text style={s.linkAccent}>{t("password.emailCodeInstead")}</Text>
      </Pressable>
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// P · Password (migrated accounts)
// ---------------------------------------------------------------------------

export function ClerkPassword({
  busy,
  error,
  onSubmit,
  onEmailCodeInstead,
  onBack,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (identifier: string, password: string) => void;
  onEmailCodeInstead: (email: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const ready = EMAIL_RE.test(email.trim()) && password.length > 0;
  return (
    <ClerkCard title={t("password.title")} sub={t("password.subtitle")} onBack={onBack} backLabel={t("code.restartCta")} testID="auth-clerk-password-screen">
      <Text style={s.label}>{t("email.label")}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        placeholder={t("email.placeholder")}
        placeholderTextColor={C.slateMutedLight}
        clearButtonMode="while-editing"
        style={s.input}
        accessibilityLabel={t("email.label")}
        testID="auth-email-input"
      />
      <Text style={[s.label, { marginTop: 12 }]}>{t("password.passwordLabel")}</Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        editable={!busy}
        secureTextEntry
        textContentType="password"
        autoComplete="password"
        placeholder="••••••••"
        placeholderTextColor={C.slateMutedLight}
        onSubmitEditing={() => ready && onSubmit(email.trim().toLowerCase(), password)}
        style={s.input}
        accessibilityLabel={t("password.passwordLabel")}
        testID="auth-password-input"
      />
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("password.cta")} busy={busy} disabled={!ready} onPress={() => onSubmit(email.trim().toLowerCase(), password)} testID="auth-clerk-password-submit" />
      <Pressable style={s.linkRow} hitSlop={8} onPress={() => onEmailCodeInstead(email.trim().toLowerCase())} accessibilityRole="button" testID="auth-email-code-instead">
        <Text style={s.linkAccent}>{t("password.emailCodeInstead")}</Text>
      </Pressable>
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// J · Enterprise SSO discovery
// ---------------------------------------------------------------------------

export function ClerkSsoEntry({
  busy,
  error,
  notice,
  onSubmit,
  onBack,
}: {
  busy: boolean;
  error: string | null;
  notice: string | null;
  onSubmit: (email: string) => void;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const [email, setEmail] = React.useState("");
  const valid = EMAIL_RE.test(email.trim());
  return (
    <ClerkCard title={t("ssoStart.title")} sub={t("ssoStart.subtitle")} onBack={onBack} backLabel={t("ssoStart.back")} testID="auth-clerk-sso-screen">
      <Text style={s.label}>{t("ssoStart.label")}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        placeholder={t("ssoStart.placeholder")}
        placeholderTextColor={C.slateMutedLight}
        onSubmitEditing={() => valid && onSubmit(email.trim().toLowerCase())}
        style={s.input}
        accessibilityLabel={t("ssoStart.label")}
        testID="auth-clerk-sso-input"
      />
      {notice ? <Text style={s.notice} accessibilityLiveRegion="polite" testID="auth-notice-banner">{notice}</Text> : null}
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta label={t("ssoStart.cta")} busy={busy} disabled={!valid} onPress={() => onSubmit(email.trim().toLowerCase())} testID="auth-clerk-sso-submit" />
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// M · Adult MFA
// ---------------------------------------------------------------------------

/** Structural view of Clerk's second-factor descriptors — typed locally so
 *  this file never imports from the nested @clerk/shared install. */
export interface MfaFactorLike {
  strategy: string;
  /** phone_code factors carry the id to prepare + a masked display number. */
  phoneNumberId?: string;
  safeIdentifier?: string;
}

export function ClerkMfa({
  factors,
  onVerify,
  onPrepareSms,
  onPrepareEmail,
  onBack,
}: {
  factors: readonly MfaFactorLike[] | null;
  onVerify: (
    strategy: "totp" | "phone_code" | "email_code" | "backup_code",
    code: string,
  ) => Promise<string | null>;
  onPrepareSms: () => Promise<string | null>;
  onPrepareEmail: () => Promise<string | null>;
  onBack: () => void;
}) {
  const t = useTranslations("auth");
  const totp = (factors ?? []).find((f) => f.strategy === "totp");
  const phone = (factors ?? []).find((f) => f.strategy === "phone_code");
  const email = (factors ?? []).find((f) => f.strategy === "email_code");
  const backup = (factors ?? []).find((f) => f.strategy === "backup_code");
  const [mode, setMode] = React.useState<"totp" | "phone_code" | "email_code" | "backup_code">(
    totp ? "totp" : phone ? "phone_code" : email ? "email_code" : "backup_code",
  );
  const [code, setCode] = React.useState("");
  const [backupCode, setBackupCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const smsPrepared = React.useRef(false);

  // An SMS second factor must be EXPLICITLY prepared (Clerk sends the text).
  React.useEffect(() => {
    if (mode !== "phone_code" || !phone || smsPrepared.current) return;
    smsPrepared.current = true;
    void onPrepareSms().then((message) => {
      if (message) setError(message);
    });
  }, [mode, phone, onPrepareSms]);

  const emailPrepared = React.useRef(false);
  React.useEffect(() => {
    if (mode !== "email_code" || !email || emailPrepared.current) return;
    emailPrepared.current = true;
    void onPrepareEmail().then((message) => {
      if (message) setError(message);
    });
  }, [mode, email, onPrepareEmail]);

  const submit = React.useCallback(
    async (candidate: string) => {
      if (busy || !candidate) return;
      setBusy(true);
      setError(null);
      const message = await onVerify(mode, candidate);
      // Success advances the flow (this screen unmounts); failure is honest.
      if (message !== null) {
        setError(message);
        setCode("");
        setBackupCode("");
        setBusy(false);
      }
    },
    [busy, mode, onVerify],
  );

  const sub =
    mode === "totp"
      ? t("mfa.totp")
      : mode === "phone_code"
        ? t("mfa.sms", { maskedPhone: phone?.safeIdentifier ?? "" })
        : mode === "email_code"
          ? t("mfa.emailSent", { maskedEmail: email?.safeIdentifier ?? "" })
          : t("mfa.backup");

  return (
    <ClerkCard title={t("mfa.title")} sub={sub} onBack={onBack} testID="auth-mfa-screen">
      {mode === "backup_code" ? (
        <TextInput
          value={backupCode}
          onChangeText={setBackupCode}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          autoFocus
          placeholder={t("mfa.backupLabel")}
          placeholderTextColor={C.slateMutedLight}
          onSubmitEditing={() => void submit(backupCode.trim())}
          style={s.input}
          accessibilityLabel={t("mfa.backupLabel")}
          testID="auth-mfa-backup-input"
        />
      ) : (
        <OtpInput
          value={code}
          onChange={setCode}
          onComplete={(c) => void submit(c)}
          disabled={busy}
          error={!!error}
          accessibilityLabel={t("code.inputLabel")}
          testID="auth-mfa-code-input"
        />
      )}
      {error ? <Text style={s.error} accessibilityRole="alert" testID="auth-error-banner">{error}</Text> : null}
      <Cta
        label={t("code.cta")}
        busy={busy}
        disabled={mode === "backup_code" ? backupCode.trim().length === 0 : code.length !== 6}
        onPress={() => void submit(mode === "backup_code" ? backupCode.trim() : code)}
        testID="auth-mfa-submit"
      />
      {mode !== "phone_code" && phone ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => { setMode("phone_code"); setError(null); }} accessibilityRole="button" testID="auth-mfa-use-sms">
          <Text style={s.linkAccent}>{t("mfa.useSms")}</Text>
        </Pressable>
      ) : null}
      {mode !== "totp" && totp ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => { setMode("totp"); setError(null); }} accessibilityRole="button" testID="auth-mfa-use-totp">
          <Text style={s.linkAccent}>{t("mfa.useTotp")}</Text>
        </Pressable>
      ) : null}
      {mode !== "email_code" && email ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => { setMode("email_code"); setCode(""); setError(null); }} accessibilityRole="button" testID="auth-mfa-use-email">
          <Text style={s.linkAccent}>{t("mfa.useEmail")}</Text>
        </Pressable>
      ) : null}
      {mode !== "backup_code" && backup ? (
        <Pressable style={s.linkRow} hitSlop={8} onPress={() => { setMode("backup_code"); setError(null); }} accessibilityRole="button" testID="auth-mfa-use-backup">
          <Text style={s.linkAccent}>{t("mfa.useBackup")}</Text>
        </Pressable>
      ) : null}
    </ClerkCard>
  );
}

// ---------------------------------------------------------------------------
// X · Context exchange interstitial
// ---------------------------------------------------------------------------

/** Reasons the exchange screen renders a terminal StatusCard for. */
type ExchangeTerminal =
  | "account_deactivated"
  | "tenant_suspended"
  | "tenant_legacy_only"
  | "signup_disabled"
  | "platform_surface_required"
  | "account_unavailable"
  | "forbidden"
  | "unauthorized";

export function ClerkExchange({
  plan,
  onBackToStart,
}: {
  plan?: string;
  onBackToStart: () => void;
}) {
  const t = useTranslations("auth");
  const { getToken, signOut: clerkSignOut } = useAuth();
  const { completeClerkSignIn } = useApp();
  type Phase =
    | { id: "loading" }
    | { id: "failed"; kind: "transient" | "rate-limited" }
    | { id: "terminal"; reason: ExchangeTerminal }
    | { id: "collision" };
  const [phase, setPhase] = React.useState<Phase>({ id: "loading" });
  const attempts = React.useRef(0);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const run = React.useCallback(async () => {
    setPhase({ id: "loading" });
    const source: ClerkTokenSource = (opts) =>
      getToken(opts?.forceRefresh ? { skipCache: true } : undefined);
    const outcome: ClerkSessionOutcome = await exchangeClerkSession(source, plan ? { plan } : undefined);
    if (!alive.current) return;
    if (outcome.status === "ok") {
      // Hand off EXACTLY like the legacy sign-in paths do: the context flips
      // authRole/currentUser, resets nav, and remembers the family device.
      completeClerkSignIn(outcome.user, { parentOnboarding: outcome.parentOnboarding });
      return;
    }
    if (outcome.status === "transient") {
      // §8: exponential backoff ×2, max 3 auto-retries before manual.
      if (attempts.current < 3) {
        const delay = 2000 * 2 ** attempts.current;
        attempts.current += 1;
        timer.current = setTimeout(() => void run(), delay);
        return;
      }
      setPhase({ id: "failed", kind: "transient" });
      return;
    }
    if (outcome.status === "rate-limited") {
      setPhase({ id: "failed", kind: "rate-limited" });
      return;
    }
    if (outcome.status === "collision") {
      setPhase({ id: "collision" });
      return;
    }
    if (outcome.status === "no-clerk-session") {
      onBackToStart();
      return;
    }
    setPhase({ id: "terminal", reason: outcome.reason });
  }, [getToken, plan, completeClerkSignIn, onBackToStart]);

  React.useEffect(() => {
    void run();
    // Run once on mount; retries are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The ONE exit from failed/terminal/collision: sign the Clerk session out
  // and return to start (§8 — the exchange refusal never strands a session).
  const exitToStart = React.useCallback(() => {
    void clerkSignOut().catch(() => {}).then(onBackToStart);
  }, [clerkSignOut, onBackToStart]);

  // Hardware back (§4.6): ignored while loading — the single-flight exchange
  // must not be re-entered — and on failed/terminal/collision it triggers the
  // SAME handler as the on-screen exit. iOS's BackHandler stub never fires.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase.id !== "loading") exitToStart();
      return true;
    });
    return () => sub.remove();
  }, [phase.id, exitToStart]);

  // Every phase renders inside the ONE state container (§6): Maestro cannot
  // read props, so phase identity is its own id, never a prop or copy match.
  if (phase.id === "loading") {
    return (
      <View style={s.exchangeState} testID="auth-clerk-exchange-state">
        {/* accessibilityViewIsModal (iOS): VO focus must not wander to a
            stale card behind the hand-off (§5); Android ignores the prop. */}
        <View style={s.exchangeWrap} testID="auth-exchange-loading" accessibilityViewIsModal>
          <ActivityIndicator size="large" color={C.primary} />
          <Text style={s.exchangeTitle} accessibilityRole="header">{t("exchange.loadingTitle")}</Text>
          <Text style={s.exchangeText} accessibilityLiveRegion="polite">{t("exchange.loading")}</Text>
        </View>
      </View>
    );
  }
  if (phase.id === "failed") {
    return (
      <View style={s.exchangeState} testID="auth-clerk-exchange-state">
        <ClerkCard
          title={t("exchange.failedTitle")}
          sub={phase.kind === "rate-limited" ? t("code.rate") : t("exchange.failed")}
          testID="auth-exchange-failed"
          titleRole="alert"
        >
          {/* The Clerk session is KEPT — only the exchange is retried (§8). */}
          <Cta
            label={t("exchange.retry")}
            onPress={() => {
              attempts.current = 0;
              void run();
            }}
            testID="auth-exchange-retry"
          />
          <Pressable style={s.linkRow} hitSlop={8} accessibilityRole="button" onPress={exitToStart}>
            <Text style={s.linkAccent}>{t("exchange.backToSignin")}</Text>
          </Pressable>
        </ClerkCard>
      </View>
    );
  }
  if (phase.id === "collision") {
    // N1 · identity review (spec/08): the 409 is a HOLD, not a refusal — the
    // Clerk session is kept, a person connects the account, and the learner's
    // PIN world is untouched. Never the terminal-card treatment.
    return (
      <View style={s.exchangeState} testID="auth-clerk-exchange-state">
        <ClerkIdentityReview onSwitchMethod={exitToStart} />
      </View>
    );
  }
  // K · lifecycle interstitials: per-reason title + body (contract copy).
  const terminalKey: Record<ExchangeTerminal, { title: string; body: string }> = {
    account_deactivated: { title: "exchange.deactivatedTitle", body: "exchange.deactivatedBody" },
    tenant_suspended: { title: "exchange.suspendedTitle", body: "exchange.suspendedBody" },
    tenant_legacy_only: { title: "exchange.legacyOnlyTitle", body: "exchange.legacyOnlyBody" },
    signup_disabled: { title: "exchange.signupDisabledTitle", body: "exchange.signupDisabledBody" },
    // Copy-only on mobile: the control plane is desktop-only, so the card
    // names the door without deep-linking it (WS-R1).
    platform_surface_required: { title: "exchange.platformTitle", body: "exchange.platformBody" },
    account_unavailable: { title: "exchange.unavailableTitle", body: "exchange.unavailableBody" },
    forbidden: { title: "exchange.unavailableTitle", body: "exchange.unavailableBody" },
    unauthorized: { title: "exchange.expiredTitle", body: "exchange.expiredBody" },
  };
  const keys = terminalKey[phase.reason];
  // The terminal REASON rides an element that is unquestionably ON SCREEN.
  // Two runs were spent trying to report it from a dedicated 1x1 node —
  // #86's was zero-size and unlabelled, #87's carried opacity:0 — and Android
  // drops both out of the accessibility dump, so the hierarchy showed
  // auth-exchange-terminal with no reason beside it and the verdict stayed
  // unknown. A real button has real bounds and its resource-id is always
  // dumped. No flow taps this id, and putting the code in the testID (not the
  // accessibilityLabel) keeps what a screen reader announces unchanged.
  return (
    <View style={s.exchangeState} testID="auth-clerk-exchange-state">
      <ClerkCard
        title={t(keys.title)}
        sub={t(keys.body)}
        testID="auth-exchange-terminal"
        titleRole="alert"
      >
        <Cta
          label={t("exchange.backToSignin")}
          onPress={exitToStart}
          testID={`auth-exchange-back-to-start-${phase.reason}`}
        />
      </ClerkCard>
    </View>
  );
}

// ---------------------------------------------------------------------------
// N1 · Identity review (spec/08 — the safe-adoption framing of the exchange's
// 409 identity_review hold)
// ---------------------------------------------------------------------------

/**
 * Web parity: apps/web/src/components/auth/clerk/IdentityReview.tsx
 * (variant="adopt"). Every 409 collision — duplicate identifier,
 * privileged-role match, unresolved Clerk-first identity — is
 * indistinguishable BY DESIGN, and the copy stays enumeration-safe: no "we
 * found an account", no role name, no tenant name, no count. The Clerk
 * session is KEPT; nothing is created or mutated.
 *
 * "Request access review" POSTs /api/auth/clerk/review (one tap, no form —
 * requestClerkIdentityReview over the exchange transport) and shows the
 * IR-XXXX-XXXX reference for support calls. Failure keeps the button so the
 * request can be retried; "Sign in a different way" is the ONE exit — the
 * same sign-out-and-back-to-start action every exchange refusal uses.
 */
export function ClerkIdentityReview({ onSwitchMethod }: { onSwitchMethod: () => void }) {
  const t = useTranslations("auth");
  const { getToken } = useAuth();
  const [phase, setPhase] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [reference, setReference] = React.useState<string | null>(null);

  const sendRequest = React.useCallback(async () => {
    if (phase === "sending" || phase === "sent") return;
    setPhase("sending");
    const source: ClerkTokenSource = (opts) =>
      getToken(opts?.forceRefresh ? { skipCache: true } : undefined);
    const ref = await requestClerkIdentityReview(source, "exchange");
    if (ref) {
      setReference(ref);
      setPhase("sent");
    } else {
      setPhase("failed");
    }
  }, [phase, getToken]);

  return (
    <ClerkCard
      title={t("review.adoptTitle")}
      sub={t("review.adoptBody")}
      testID="auth-identity-review"
      titleRole="alert"
    >
      <View style={s.reviewBadgeRow}>
        <View style={[s.reviewBadge, s.reviewBadgeTeal]}>
          <Icon name="shield" size={14} color={C.teal} />
          <Text style={[s.reviewBadgeText, { color: C.teal }]}>{t("review.badgeIdentity")}</Text>
        </View>
        <View style={[s.reviewBadge, s.reviewBadgeAmber]}>
          <Text style={[s.reviewBadgeText, { color: C.warnInk }]}>{t("review.badgePending")}</Text>
        </View>
      </View>

      <View style={s.reviewSteps}>
        <Text style={s.reviewStepsTitle}>{t("review.nextTitle")}</Text>
        {(["step1", "step2", "step3"] as const).map((key, i) => (
          <Text key={key} style={s.reviewStep}>
            {`${i + 1}. `}
            {t(`review.${key}`)}
          </Text>
        ))}
      </View>

      {phase === "sent" ? (
        <View style={s.reviewSent} accessibilityLiveRegion="polite">
          <Text style={s.reviewSentText}>{t("review.requestSent")}</Text>
          {reference ? (
            <Text style={s.reviewReference} testID="auth-identity-review-reference">
              {t("review.reference", { reference })}
            </Text>
          ) : null}
          <Text style={s.reviewReferenceNote}>{t("review.referenceNote")}</Text>
        </View>
      ) : null}
      {phase === "failed" ? (
        <Text style={s.reviewFailed} accessibilityRole="alert">{t("review.requestFailed")}</Text>
      ) : null}

      {phase !== "sent" ? (
        <Cta
          label={t("review.requestCta")}
          busy={phase === "sending"}
          onPress={() => void sendRequest()}
          testID="auth-identity-review-request"
        />
      ) : null}
      <Pressable
        style={s.linkRow}
        hitSlop={8}
        accessibilityRole="button"
        onPress={onSwitchMethod}
        testID="auth-identity-review-switch"
      >
        <Text style={s.linkAccent}>{t("review.switchMethod")}</Text>
      </Pressable>

      {/* The learner's world does not depend on any of this (teal note). */}
      <View style={s.reviewLearnerNote}>
        <Text style={s.reviewLearnerNoteText}>{t("learner.unaffected")}</Text>
      </View>
    </ClerkCard>
  );
}

const s = StyleSheet.create({
  // The last remaining 1x1 diagnostic (the Clerk error CODE, which has no
  // on-screen element of its own to ride). 1x1 and unstyled — never
  // opacity:0, and never zero-size: Android drops both out of the
  // accessibility dump, which is how two runs reported nothing. It carries no
  // copy and no PII, just the machine code, and the accessibilityLabel is
  // what actually makes it a node. Prefer an existing visible element over
  // adding another of these — see the terminal card's back-to-start button.
  diagnosticPixel: { width: 1, height: 1 },
  // Pass-through frames (identical constraints as the bare ScrollView): the
  // iOS keyboard-padding wrapper and the exchange state container.
  kav: { flex: 1 },
  exchangeState: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 18, paddingVertical: 32 },
  card: { backgroundColor: "#fff", borderRadius: 28, padding: 24, maxWidth: 440, width: "100%", alignSelf: "center", ...shadow(12) },
  logo: { width: 116, height: 34, resizeMode: "contain", alignSelf: "center", marginBottom: 18 },
  // Cloud-coach mascot on the start door only (matches Login's sizing) —
  // step screens stay focused per the design contract.
  cloud: { width: 110, height: 110, resizeMode: "contain", alignSelf: "center", marginBottom: 6 },
  intentToggle: { alignSelf: "center", marginTop: 10, minHeight: 44, justifyContent: "center" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 25, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, marginBottom: 18, lineHeight: 20, fontFamily: FONT.adultRegular },
  planBanner: { backgroundColor: C.primaryWash, borderWidth: 1, borderColor: C.primaryBorderLight, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12 },
  planBannerText: { color: C.primary, fontFamily: FONT.adultBold, fontSize: 13, lineHeight: 18 },
  notice: { color: C.slateMuted, fontFamily: FONT.adultBold, fontSize: 13.5, marginBottom: 10, textAlign: "center" },
  error: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 13.5, marginTop: 10, marginBottom: 4, textAlign: "center" },
  // ≥48dp targets (§6); Android gets the full-round pill silhouette.
  provider: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 52,
    borderWidth: 1,
    borderColor: C.slateBorder,
    backgroundColor: "#fff",
    borderRadius: Platform.OS === "android" ? 999 : RADIUS.lg,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  providerDark: { backgroundColor: "#000", borderColor: "#000" },
  providerText: { fontFamily: FONT.adultBold, fontSize: 15, color: C.slateInk },
  providerTextDark: { color: "#fff" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 12 },
  line: { flex: 1, height: 1, backgroundColor: C.slateBorder },
  or: { color: C.slateMutedLight, fontFamily: FONT.adultBold, fontSize: 13 },
  methodPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 52,
    backgroundColor: C.primary,
    borderRadius: Platform.OS === "android" ? 999 : RADIUS.lg,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  methodPrimaryText: { fontFamily: FONT.adultBold, fontSize: 15, color: "#fff" },
  methodSecondary: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderWidth: 1,
    borderColor: C.primaryBorderLight,
    backgroundColor: C.primaryWash,
    borderRadius: Platform.OS === "android" ? 999 : RADIUS.lg,
    marginBottom: 6,
    paddingHorizontal: 16,
  },
  methodSecondaryText: { fontFamily: FONT.adultBold, fontSize: 15, color: C.primary },
  linkPairRow: { flexDirection: "row", justifyContent: "center", gap: 18, paddingVertical: 12, flexWrap: "wrap" },
  learner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 52,
    borderWidth: 1,
    borderColor: C.primaryBorderLight,
    borderRadius: RADIUS.lg,
    marginTop: 6,
  },
  learnerText: { fontFamily: FONT.adultBold, fontSize: 15, color: C.primary },
  terms: { fontSize: 11.5, color: C.slateMutedLight, textAlign: "center", marginTop: 12, lineHeight: 16, fontFamily: FONT.adultRegular },
  label: { fontFamily: FONT.adultExtraBold, fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontFamily: FONT.adult },
  helperCenter: { fontSize: 12.5, color: C.slateMuted, marginTop: 8, textAlign: "center", lineHeight: 17, fontFamily: FONT.adultRegular },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 16 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  linkRow: { alignItems: "center", paddingVertical: 12 },
  linkText: { fontSize: 13.5, color: C.slateMuted, fontFamily: FONT.adultBold },
  linkAccent: { color: C.primary, fontFamily: FONT.adultExtraBold, fontSize: 13.5 },
  back: { alignItems: "center", paddingVertical: 10 },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.slateMuted },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  secureText: { flex: 1, fontSize: 11.5, color: C.slateMuted, fontFamily: FONT.adult },
  exchangeWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 14 },
  exchangeTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 21, color: C.slateInk, textAlign: "center" },
  exchangeText: { fontSize: 14.5, color: C.slateMuted, textAlign: "center", lineHeight: 21, fontFamily: FONT.adultBold, maxWidth: 320 },
  // N1 · identity review (web parity: IdentityReview.tsx badges/steps/notes).
  reviewBadgeRow: { flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" },
  reviewBadge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  reviewBadgeTeal: { backgroundColor: C.tealWash },
  reviewBadgeAmber: { backgroundColor: C.warnWash },
  reviewBadgeText: { fontFamily: FONT.adultExtraBold, fontSize: 12.5 },
  reviewSteps: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 4 },
  reviewStepsTitle: { fontFamily: FONT.adultExtraBold, fontSize: 13.5, color: C.slateInk, marginBottom: 6 },
  reviewStep: { fontSize: 13, color: C.slateMuted, lineHeight: 19, fontFamily: FONT.adultRegular, marginTop: 2 },
  reviewSent: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12 },
  reviewSentText: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.successInkDeep, lineHeight: 19 },
  reviewReference: {
    marginTop: 6,
    fontSize: 13,
    color: C.successInkDeep,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  reviewReferenceNote: { marginTop: 6, fontSize: 12, color: C.slateMuted, lineHeight: 17, fontFamily: FONT.adultRegular },
  reviewFailed: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12, fontFamily: FONT.adultBold, fontSize: 13.5, color: C.warnInk, lineHeight: 19 },
  reviewLearnerNote: { backgroundColor: C.tealWash, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12 },
  reviewLearnerNoteText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.teal, lineHeight: 18 },
});
