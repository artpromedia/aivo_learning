import * as React from "react";
import { View } from "react-native";
import { Text } from "./ApprovedType";
import { MobileButton, MobileCard, MobileField } from "@mobile/components/mobile-foundation";
import { useTranslations } from "@mobile/i18n";
import type { ThreadLearner } from "@/lib/messaging/threadLearners";
import { useParentMessageDraft } from "@/lib/messaging/useParentMessageDraft";

export function ParentMessageComposer({ learners, onSent }: { learners: readonly ThreadLearner[]; onSent: () => void }) {
  const t = useTranslations("parent.messages");
  const common = useTranslations("common.actions");
  const [open, setOpen] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [chosenId, setChosenId] = React.useState<string | null>(null);
  const learner = learners.find((l) => l.id === chosenId);
  if (!learners.length) return null;
  if (!open) return <View>
    <MobileButton label={t("start.open")} onPress={() => {
      setChosenId(learners.length === 1 ? learners[0]!.id : null); setOpen(true); setSent(false);
    }} />
    {sent && <Text accessibilityLiveRegion="polite">{t("start.sent")}</Text>}
  </View>;
  if (!learner) return <MobileCard><Text>{t("start.learner")}</Text>
    {learners.map((l) => <MobileButton key={l.id} variant="outline" label={l.firstName} onPress={() => setChosenId(l.id)} />)}
    <MobileButton variant="outline" label={common("cancel")} onPress={() => setOpen(false)} />
  </MobileCard>;
  return <Draft key={learner.id} learner={learner} cancel={() => setOpen(false)} sent={() => {
    setOpen(false); setSent(true); onSent();
  }} />;
}

function Draft({ learner, cancel, sent }: { learner: ThreadLearner; cancel: () => void; sent: () => void }) {
  const t = useTranslations("parent.messages");
  const common = useTranslations("common.actions");
  const d = useParentMessageDraft(learner.id, sent);
  const locked = d.status === "sending";
  return <MobileCard><View style={{ gap: 8 }}>
    <Text accessibilityRole="header">{t("start.heading", { learner: learner.firstName })}</Text>
    {d.recipients.status === "loading" ? <Text accessibilityLiveRegion="polite">{t("start.loading")}</Text>
      : d.recipients.status === "error" ? <>
        <Text accessibilityRole="alert">{t("start.loadError")}</Text><MobileButton variant="outline" label={common("tryAgain")} onPress={d.recipients.reload} />
      </> : d.recipients.data?.length ? <>
        <Text>{t("start.recipient")}</Text>
        {d.recipients.data.map((r) => <MobileButton key={r.userId} disabled={locked}
          variant={d.recipient === r.userId ? "primary" : "outline"}
          label={t("participants.entry", { name: r.name, role: t(`participants.roles.${r.role === "guardian" ? "parent" : r.role}`) })}
          onPress={() => d.setRecipient(r.userId)} />)}
        <MobileField label={t("start.subject")} value={d.subject} editable={!locked} maxLength={200} onChangeText={d.setSubject} />
        <MobileField label={t("start.body")} value={d.body} editable={!locked} maxLength={4000} multiline onChangeText={d.setBody} />
      </> : <Text>{t("start.none")}</Text>}
    {d.status === "failed" && <Text accessibilityRole="alert">{t("start.failed")}</Text>}
    <MobileButton label={locked ? t("start.sending") : common("send")} disabled={!d.ready} loading={locked} onPress={d.send} />
    <MobileButton label={common("cancel")} variant="outline" disabled={locked} onPress={cancel} />
  </View></MobileCard>;
}
