import * as React from "react";
import { Linking, Platform, TextInput, View } from "react-native";
import { Text } from "../ApprovedType";
import { ParentPressable as Pressable } from "@mobile/components/mobile-parent";
import { C, TARGET } from "@mobile/theme";
import type { Learner } from "@mobile/shared";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useLearnerDeletion } from "@/lib/api/useLearnerDeletion";
import { rememberDeviceFamily } from "@mobile/familyDevice";

function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
    onPress={onPress} style={{ minHeight: TARGET.min, justifyContent: "center" }}>
    <Text style={{ color: disabled ? C.muted : C.ink, textDecorationLine: "underline" }}>{label}</Text>
  </Pressable>;
}

export function LearnerDeletion({ learners, parentUserId }: { learners: Learner[]; parentUserId?: string }) {
  const t = useTranslations("parent.privacy.childDeletion");
  const [open, setOpen] = React.useState(false);
  return open ? <DeletionForm learners={learners} parentUserId={parentUserId} /> : <Action label={t("title")} onPress={() => setOpen(true)} />;
}

function DeletionForm({ learners, parentUserId }: { learners: Learner[]; parentUserId?: string }) {
  const t = useTranslations("parent.privacy.childDeletion");
  const { locale } = useLocale();
  const { history, busy, failed, submit, reasonFor } = useLearnerDeletion();
  const [selected, setSelected] = React.useState("");
  const [confirmation, setConfirmation] = React.useState("");
  const [linkFailed, setLinkFailed] = React.useState(false);
  const records = history.data ?? [];
  const candidates = learners.filter((l) => !records.some((r) => r.learnerId === l.id && r.status !== "cancelled"));
  const child = candidates.find((l) => l.id === selected);
  function openStore(url: string) {
    setLinkFailed(false);
    void Linking.openURL(url).catch(() => setLinkFailed(true));
  }
  const refreshFamily = () => {
    if (parentUserId) void rememberDeviceFamily(parentUserId).catch(() => {});
  };
  return <View style={{ gap: 6 }}>
    <Text accessibilityRole="header">{t("title")}</Text>
    <Text>{t("impact")}</Text><Text>{t("billing")}</Text>
    {Platform.OS !== "android" ? (
      <Action label={t("appStore")} onPress={() => openStore("https://apps.apple.com/account/subscriptions")} />
    ) : null}
    {Platform.OS !== "ios" ? (
      <Action label={t("googlePlay")} onPress={() => openStore("https://play.google.com/store/account/subscriptions")} />
    ) : null}
    {linkFailed || failed || history.status === "error" ? <Text accessibilityRole="alert">{t("error")}</Text> : null}
    <Action label={t("refresh")} disabled={busy || history.status === "loading"} onPress={history.reload} />
    {history.status === "success" && <>
      {records.map((r) => {
        const reason = reasonFor(r.progressCode);
        return <View key={r.id} accessibilityLiveRegion="polite">
        <Text>{learners.find((l) => l.id === r.learnerId)?.firstName ?? t("record", { id: r.id })}</Text>
        <Text>{t(r.status)}</Text>
        {reason && <Text>{t(reason)}</Text>}
        {r.status === "pending" && <>
          <Text>{t("eligible", { date: new Date(r.eligibleAt).toLocaleDateString(locale) })}</Text>
          <Action label={t("withdraw")} disabled={busy} onPress={async () => {
            if (await submit(r.learnerId)) refreshFamily();
          }} />
        </>}
        {r.receipt ? <Text>{t("receipt", { id: r.receipt })}</Text> : null}
      </View>; })}
      {candidates.length > 0 && <Text>{t("choose")}</Text>}
      {candidates.map((l) => <Action key={l.id} label={[l.firstName, l.lastName].filter(Boolean).join(" ")}
        disabled={busy} onPress={() => { setSelected(l.id); setConfirmation(""); }} />)}
      {child && <>
        <Text>{t("confirm", { name: child.firstName })}</Text>
        <TextInput accessibilityLabel={t("confirm", { name: child.firstName })} autoCapitalize="characters"
          autoCorrect={false} editable={!busy} value={confirmation} onChangeText={setConfirmation}
          style={{ borderWidth: 1, borderColor: C.border, color: C.ink, minHeight: TARGET.min }} />
        <Action label={t("request")} disabled={busy || confirmation !== "DELETE"} onPress={async () => {
          if (await submit(child.id, confirmation)) {
            setSelected("");
            setConfirmation("");
            refreshFamily();
          }
        }} />
      </>}
    </>}
  </View>;
}
