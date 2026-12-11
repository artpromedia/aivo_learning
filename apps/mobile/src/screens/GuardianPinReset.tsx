import { access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { api } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";
import { PinPad } from "@mobile/components/PinPad";
import { rememberDeviceFamily } from "@mobile/familyDevice";

export function GuardianPinReset({ parentId, requested, defaultOpen }: { parentId: string; requested?: string; defaultOpen?: boolean }) {
  const t = useTranslations("mobile.accountEntry");
  const onb = useTranslations("mobile.pages.onboarding");
  const [open, setOpen] = React.useState(defaultOpen ?? Boolean(requested));
  const [profiles, setProfiles] = React.useState<{id: string; firstName: string}[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    let active = true;
    setSelected(null); setProfiles([]); setMessage(""); setFailed(false);
    void api.listLearnersForParent(parentId, { authoritative: true }).then(result => {
      if (!active) return;
      if (result.status !== "success" || !Array.isArray(result.data)) { setFailed(true); setMessage(t("retryInvite")); return; }
      const list = result.data;
      if (requested && !list.some(child => child.id === requested)) { setMessage(t("pinAccess")); return; }
      setProfiles(list); setSelected(requested ?? null);
      if (!list.length) setMessage(t("noProfiles"));
    }).catch(() => { if (active) { setFailed(true); setMessage(t("retryInvite")); } });
    return () => { active = false; };
  }, [parentId, open, requested, attempt, t]);
  const child = profiles.find(item => item.id === selected);
  if (!open) return <MobileButton label={t("resetLearnerPin")} variant="outline" onPress={() => setOpen(true)} />;
  return <>
    {!profiles.length && !message && <Text accessibilityLiveRegion="polite" style={access.body}>{t("loadingProfiles")}</Text>}
    {child ? <><Text style={access.title} accessibilityRole="header">{onb("createPin", { who: child.firstName })}</Text>
      <PinPad variable onComplete={async pin => {
        const result = await api.setLearnerPin(child.id, pin).catch(() => null);
        if (result?.status === "success" && result.data?.saved) { setSelected(null); setMessage(t("saved")); void rememberDeviceFamily(parentId); return true; }
        setMessage(onb("pinError"));
        return false;
      }} /></> : profiles.map(p => <MobileButton key={p.id} label={p.firstName} variant="outline" onPress={() => { setSelected(p.id); setMessage(""); }} />)}
    {Boolean(message) && <Text style={access.note} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text>}
    {failed && <MobileButton label={t("retry")} onPress={() => setAttempt(n => n + 1)} />}
    <MobileButton label={t("back")} variant="outline" onPress={() => setOpen(false)} />
  </>;
}
