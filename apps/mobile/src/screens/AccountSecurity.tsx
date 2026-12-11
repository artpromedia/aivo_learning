import { AccessSurface, access } from "@mobile/components/auth/accessStyles";
import { AccessPasswordField } from "@mobile/components/auth/AccessPasswordField";
import { Platform, View } from "react-native";
import * as React from "react";
import { useAuth, useUser } from "@clerk/expo";
import { Text } from "@mobile/components/ApprovedType";
import { MobileButton, MobileField } from "@mobile/components/mobile-foundation";
import { useTranslations } from "@mobile/i18n";
import { apiUrl } from "@/lib/api/wire/base";
import * as WebBrowser from "expo-web-browser";
import { GuardianPinReset } from "./GuardianPinReset";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { pairFamilyDevice, unpairFamilyDevice } from "@mobile/familyDevice";
import { recoveryPhoneNumber } from "@mobile/accountEntry";
import { AccountStepUp } from "./AccountStepUp";
import { nativePasskeys } from "@mobile/nativePasskeys";

type PhoneOperation = "read" | "send" | "confirm" | "remove";
type Challenge = { id: string; ending: string };
/** Mounted in the existing signed-in Settings screen, exclusively for adults. */
export function AccountSecurity() {
  const t = useTranslations("mobile.accountEntry");
  const { getToken } = useAuth();
  const { user } = useUser();
  const { currentUser, role } = useApp();
  const intent = useRouteIntent("settings");
  const security = useTranslations("mobile.pages.settings");
  const [passwordOpen,setPasswordOpen] = React.useState(false);
  const [currentPassword,setCurrentPassword] = React.useState("");
  const [newPassword,setNewPassword] = React.useState("");
  const pass = useTranslations("mobile.pages.changePassword");
  const [open, setOpen] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [ending, setEnding] = React.useState("");
  const [available, setAvailable] = React.useState(false);
  const [challenge, setChallenge] = React.useState<Challenge | null>(null);
  const [proofLevel, setProofLevel] = React.useState<"first_factor" | "second_factor">("first_factor");
  const [pending, setPending] = React.useState<PhoneOperation | null>(null);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const locked = React.useRef(false);
  async function request(op: PhoneOperation, mayVerify = true) {
    const token = await getToken({ skipCache: true });
    if (!token) throw new Error();
    const suffix = op === "read" ? "" : op === "confirm" ? "/phone/confirm" : "/phone";
    const response = await fetch(apiUrl("/api/mobile/recovery-contact" + suffix), {
      method: op === "read" ? "GET" : op === "remove" ? "DELETE" : "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      ...(op === "send" ? { body: JSON.stringify({ phoneNumber: recoveryPhoneNumber(phone) }) } :
        op === "confirm" && challenge ? { body: JSON.stringify({ challengeId: challenge.id, code }) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 403 && mayVerify && op !== "read" && result.error === "reverification_required") {
      const strong = result.clerk_error?.metadata?.reverification?.level === "second_factor";
      setProofLevel(strong ? "second_factor" : "first_factor");
      setPending(op); return;
    }
    if (!response.ok) { setMessage(response.status === 403 ? t("freshProof") : response.status === 429 ? t("rate") : t("phoneFailed")); return; }
    if (op === "read") { setEnding(result.phone?.ending ?? ""); setAvailable(result.available === true); }
    if (op === "send") {
      if (typeof result.challengeId !== "string") { setMessage(t("phoneFailed")); return; }
      setChallenge({ id: result.challengeId, ending: result.ending ?? "" }); setCode(""); setPhone("");
      setMessage(t("phoneSent"));
    }
    if (op === "confirm" || op === "remove") {
      setChallenge(null); setCode(""); setEnding(result.phone?.ending ?? ""); setMessage(t(op === "confirm" ? "phoneVerified" : "removed"));
    }
  }
  const run = async (work: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage("");
    try { await work(); } catch { setMessage(t("retryInvite")); }
    finally { locked.current = false; setBusy(false); }
  };
  const button = (label: string, action: () => Promise<void>, disabled = false, primary = false) =>
    <MobileButton label={label} busy={busy} variant={primary ? "primary" : "outline"} disabled={busy || disabled} onPress={() => void run(action)} />;
  if (!user || role === "learner") return null;
  return <AccessSurface.Provider value><View style={access.section}>
    {button(security("changePassword"), async () => { setPasswordOpen(!passwordOpen); setCurrentPassword(""); setNewPassword(""); })}
    {passwordOpen && <>
      {user.passwordEnabled && <AccessPasswordField label={pass("current")} purpose="current" value={currentPassword} onChangeText={setCurrentPassword} />}
      <AccessPasswordField label={t("newPassword")} value={newPassword} onChangeText={setNewPassword} />
      {button(t("save"), async () => {
        try { await user.updatePassword({ ...(user.passwordEnabled ? {currentPassword} : {}), newPassword, signOutOfOtherSessions: true }); }
        catch { setMessage(pass("failed")); return; }
        setCurrentPassword(""); setNewPassword(""); setPasswordOpen(false); setMessage(pass("updated"));
      }, !newPassword || (user.passwordEnabled && !currentPassword), true)}
    </>}
    {button(t("manageSecurity"), async () => { await WebBrowser.openBrowserAsync(apiUrl("/account/security")); })}
    {button(t("recoveryPhone"), async () => { if (!open) await request("read"); setOpen(!open); })}
    {open && <>
      <Text style={access.body}>{t("phoneDescription")}</Text>
      {Boolean(ending) && <Text style={access.note}>{t("phoneEnding", { ending })}</Text>}
      {pending ? <AccountStepUp level={proofLevel} onCancel={() => setPending(null)} onVerified={async () => {
        const op = pending; setPending(null); await run(() => request(op, false));
      }} /> : challenge ? <>
        <MobileField label={t("phoneCode")} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"} textContentType="oneTimeCode" />
        {button(t("verifyPhone"), () => request("confirm"), !code, true)}
      </> : <>
        {available ? <>
          <MobileField label={t("intlPhone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="+1 202 555 0108" />
          {button(t("sendCode"), () => request("send"), !recoveryPhoneNumber(phone), true)}
        </> : <Text style={access.note}>{t("phoneUnavailable")}</Text>}
        {Boolean(ending) && button(t("removePhone"), () => request("remove"))}
      </>}
      <MobileButton label={t("back")} variant="outline" disabled={busy} onPress={() => { setOpen(false); setPending(null); setChallenge(null); setPhone(""); setCode(""); setMessage(""); }} />
    </>}
    {nativePasskeys() && button(t("addPasskey"), async () => { await user.createPasskey(); setMessage(t("saved")); })}
    {role === "parent" && currentUser && <>
      <GuardianPinReset parentId={currentUser.userId} requested={intent?.query.resetPin} />
      {button(t("pair"), async () => setMessage(t(await pairFamilyDevice(currentUser.userId) ? "paired" : "noProfiles")))}
      {button(t("unpair"), async () => { await unpairFamilyDevice(); setMessage(t("unpaired")); })}
    </>}
    {Boolean(message) && <Text style={access.note} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text>}
  </View></AccessSurface.Provider>;
}
