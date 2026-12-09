import { access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import * as WebBrowser from "expo-web-browser";
import { apiUrl } from "@/lib/api/wire/base";
import { useSession } from "@clerk/expo";
import { MobileButton, MobileField } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";
import { useTranslations } from "@mobile/i18n";

/** Only already enrolled non-SMS methods can establish this assurance. */
export function AccountStepUp({ level, onVerified, onCancel, onBrowserSetup }: {
  level: "first_factor" | "second_factor"; onVerified: () => Promise<void>; onCancel: () => void; onBrowserSetup?: () => void;
}) {
  const { session } = useSession();
  const t = useTranslations("mobile.accountEntry");
  const [method, setMethod] = React.useState<"email_code" | "totp" | "backup_code" | null>(null);
  const [alternates, setAlternates] = React.useState<ReadonlyArray<"totp" | "backup_code">>([]);
  const a = useTranslations("auth.mfa");
  const [code, setCode] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [setup, setSetup] = React.useState(false);
  const lock = React.useRef(false);
  const openSetup = async () => {
    if (lock.current) return;
    if (onBrowserSetup) { onBrowserSetup(); return; }
    lock.current = true; setBusy(true);
    try { await WebBrowser.openBrowserAsync(apiUrl("/account/security")); }
    catch { setMessage(t("verificationFailed")); }
    finally { lock.current = false; setBusy(false); }
  };
  const submit = async () => {
    if (!session || lock.current) return;
    lock.current = true; setBusy(true); setMessage(""); setSetup(false);
    try {
      let verification = method === null ? await session.startVerification({ level }) : method === "email_code" ?
        await session.attemptFirstFactorVerification({ strategy: "email_code", code }) :
        await session.attemptSecondFactorVerification({ strategy: method, code });
      setCode("");
      if (verification.status === "complete") {
        // A fresh email alone can resolve a provider check when no second factor
        // is enrolled. Browser setup never completes the pending operation.
        const age = verification.session?.factorVerificationAge?.[1] ?? session.factorVerificationAge?.[1];
        if (level === "first_factor" || method === "totp" || method === "backup_code" ||
            verification.secondFactorVerification?.status === "verified" || (typeof age === "number" && age >= 0)) {
          await onVerified(); return;
        }
      }
      if (verification.status === "needs_second_factor") {
        const methods = verification.supportedSecondFactors ?? [];
        setAlternates((["totp", "backup_code"] as const).filter(strategy => methods.some(f => f.strategy === strategy)));
        if (methods.some(f => f.strategy === "totp")) { setMethod("totp"); return; }
        if (methods.some(f => f.strategy === "backup_code")) { setMethod("backup_code"); return; }
      } else if (verification.status === "needs_first_factor") {
        const email = verification.supportedFirstFactors?.find(f => f.strategy === "email_code");
        if (email?.strategy === "email_code") {
          verification = await session.prepareFirstFactorVerification({ strategy: "email_code", emailAddressId: email.emailAddressId });
          setMethod("email_code"); return;
        }
      }
      setMethod(null); setAlternates([]);
      setSetup(level === "second_factor"); setMessage(t("mfaHelpBody"));
    } catch {
      if (!method && level === "second_factor") setSetup(true);
      setMessage(t("verificationFailed"));
    }
    finally { lock.current = false; setBusy(false); }
  };
  return <>
    <Text accessibilityRole="header" style={access.title}>{t("verifyAccount")}</Text>
    {method && <MobileField label={t(method === "email_code" ? "emailProof" : method === "backup_code" ? "backupProof" : "mfaProof")}
      value={code} editable={!busy} onChangeText={setCode} autoCapitalize="none" keyboardType={method === "backup_code" ? "default" : "number-pad"} autoCorrect={false} autoComplete={method === "backup_code" ? "off" : "one-time-code"} textContentType={method === "backup_code" ? "none" : "oneTimeCode"} />}
    {alternates.filter(next => next !== method).map(next => <MobileButton key={next} variant="outline" disabled={busy}
      label={a(next === "totp" ? "useTotp" : "useBackup")} onPress={() => { setMethod(next); setCode(""); setMessage(""); }} />)}
    {Boolean(message) && <Text accessibilityRole="alert" style={access.note} accessibilityLiveRegion="polite">{message}</Text>}
    {setup && <MobileButton label={t(onBrowserSetup ? "enrollMfa" : "manageSecurity")} testID="auth-step-up-browser"
      disabled={busy} variant="outline" onPress={() => void openSetup()} />}
    <MobileButton label={t("continue")} busy={busy} disabled={busy || (!!method && !code)} onPress={() => void submit()} />
    <MobileButton label={t("back")} variant="outline" disabled={busy} onPress={onCancel} />
  </>;
}
