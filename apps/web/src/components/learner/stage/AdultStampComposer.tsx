"use client";
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { EncouragementPresetSchema, type EncouragementPreset } from "@aivo/tutor-surface-protocol";
import { getStampTargets, sendRecognitionStamp } from "@/lib/api/completion-recognition";
import { useResult } from "@/lib/api/useResult";
import { StageAction } from "./StageAction";
import styles from "./KnowledgeCollection.module.css";

type Draft = { commandId: string; preset: EncouragementPreset; busy: boolean; sent: boolean };
export function AdultStampComposer({ learnerId }: { learnerId: string }) {
  return <StampComposer key={learnerId} learnerId={learnerId} />;
}
function StampComposer({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.recognition");
  const locale = useLocale();
  const targets = useResult(() => getStampTargets(learnerId), [learnerId]);
  const drafts = React.useRef(new Map<string, Draft>());
  const [, redraw] = React.useReducer((count: number) => count + 1, 0);
  const [error, setError] = React.useState(false);
  const send = async (completionId: string, preset: EncouragementPreset) => {
    let draft = drafts.current.get(completionId);
    if (draft?.busy || draft?.sent || (draft && draft.preset !== preset)) return;
    if (!draft) { draft = { commandId: crypto.randomUUID(), preset, busy: false, sent: false }; drafts.current.set(completionId, draft); }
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
  return <section data-learner-stage="" className={styles.root} aria-label={t("stamps.title")}>
    <h2>{t("stamps.title")}</h2>
    {targets.status === "loading" && <p role="status">{t("stamps.loading")}</p>}
    {(targets.status === "error" || error) && <p role="alert">{t("stamps.error")}</p>}
    {targets.status === "error" && <StageAction actionId="stamp-reload" label={t("stamps.retry")} onPress={targets.reload}>{t("stamps.retry")}</StageAction>}
    {targets.status === "success" && !targets.data?.targets.length && <p>{t("stamps.empty")}</p>}
    <ul>{targets.data?.targets.map((target) => {
      const draft = drafts.current.get(target.completionId);
      const sent = target.alreadySent || draft?.sent;
      return <li key={target.completionId}><p>{t("stamps.session", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(target.grantedAt)) })}</p>
        {sent && <p role="status">{t("stamps.sent")}</p>}
        {EncouragementPresetSchema.options.map((preset) => <StageAction key={preset} actionId={`stamp-${target.completionId}-${preset}`} label={t(`presets.${preset}`)}
          disabled={!!sent || !!draft?.busy || (!!draft && draft.preset !== preset)} onPress={() => send(target.completionId, preset)}>{t(`presets.${preset}`)}</StageAction>)}
      </li>;
    })}</ul>
  </section>;
}
