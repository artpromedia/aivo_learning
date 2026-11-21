import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { randomUUID } from "expo-crypto";
import { EncouragementPresetSchema, type EncouragementPreset } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { getStampTargets, sendRecognitionStamp } from "@/lib/api/completion-recognition";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";
import { StageAction } from "./StageAction.native";

type Draft = { commandId: string; preset: EncouragementPreset; busy: boolean; sent: boolean };
export function AdultStampComposer({ learnerId }: { learnerId: string }) {
  const { currentUser } = useApp();
  return <StampComposer key={`${currentUser?.userId}:${learnerId}`} learnerId={learnerId} />;
}

function StampComposer({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.recognition");
  const { locale } = useLocale();
  const targets = useData(() => getStampTargets(learnerId), [learnerId], { learnerId, targets: [] });
  const drafts = React.useRef(new Map<string, Draft>());
  const [, redraw] = React.useReducer((count: number) => count + 1, 0);
  const [error, setError] = React.useState(false);
  const preferences = { theme: "light" as const, band: "middle" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: locale === "ar" ? "rtl" as const : "ltr" as const };
  const send = async (completionId: string, preset: EncouragementPreset) => {
    let draft = drafts.current.get(completionId);
    if (draft?.busy || draft?.sent || (draft && draft.preset !== preset)) return;
    if (!draft) { draft = { commandId: randomUUID(), preset, busy: false, sent: false }; drafts.current.set(completionId, draft); }
    draft.busy = true;
    setError(false);
    redraw();
    try {
      const result = await sendRecognitionStamp(learnerId, { completionId, preset, commandId: draft.commandId });
      const details = result.status === "error" ? result.error?.details as { error?: string } | undefined : undefined;
      draft.sent = result.status === "success" || (result.status === "error" && result.error?.code === "SVC_409" && details?.error === "stamp_already_sent");
      setError(!draft.sent);
    } catch { setError(true); }
    finally { draft.busy = false; redraw(); }
  };
  const text = { color: C.ink, fontFamily: FONT.adultRegular, fontSize: T.type.control, lineHeight: T.type.controlLine };
  return <View testID="adult-stamp-composer" style={{ gap: T.geometry.gap }}>
    <Text accessibilityRole="header" style={text}>{t("stamps.title")}</Text>
    {targets.status === "loading" && <Text style={text}>{t("stamps.loading")}</Text>}
    {(targets.status === "error" || error) && <Text accessibilityRole="alert" style={text}>{t("stamps.error")}</Text>}
    {targets.status === "error" && <StageAction preferences={preferences} actionId="stamp-reload" label={t("stamps.retry")} onPress={targets.reload}>{t("stamps.retry")}</StageAction>}
    {targets.status === "success" && !targets.data?.targets.length && <Text style={text}>{t("stamps.empty")}</Text>}
    {targets.data?.targets.map((target) => {
      const draft = drafts.current.get(target.completionId);
      const sent = target.alreadySent || draft?.sent;
      return <View key={target.completionId} style={{ gap: T.geometry.gap }}>
        <Text style={text}>{t("stamps.session", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(target.grantedAt)) })}</Text>
        {sent && <Text accessibilityLiveRegion="polite" style={text}>{t("stamps.sent")}</Text>}
        {EncouragementPresetSchema.options.map((preset) => <StageAction key={preset} preferences={preferences} actionId={`stamp-${target.completionId}-${preset}`} label={t(`presets.${preset}`)}
          disabled={!!sent || !!draft?.busy || (!!draft && draft.preset !== preset)} onPress={() => send(target.completionId, preset)}>{t(`presets.${preset}`)}</StageAction>)}
      </View>;
    })}
  </View>;
}
