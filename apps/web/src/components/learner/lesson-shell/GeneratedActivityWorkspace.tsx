"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AnswerRequest, AnswerResponse, ClientStep, LearnerWork } from "@aivo/lesson-shell/client";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";

export interface GeneratedActivityWorkspaceProps {
  step: ClientStep;
  planVersion: number;
  revision: number;
  work?: LearnerWork | null;
  saveDraft: LessonSessionActions["saveTaskDraft"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; work?: NonNullable<AnswerRequest["work"]> },
  ) => Promise<unknown>;
  awaitingNext: boolean;
  onExit: () => void;
}

export function GeneratedActivityWorkspace(props: GeneratedActivityWorkspaceProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const activity = props.step.activity!;
  const binding = activity.responseBinding;
  const modes = binding.modes;
  const initialMode = activity.responseBinding.preferredMode && modes.includes(activity.responseBinding.preferredMode)
    ? activity.responseBinding.preferredMode
    : modes[0]!;
  const [mode, setMode] = React.useState<string>(initialMode);
  const [parts] = React.useState<LearnerWork["parts"]>(() => props.work?.parts ?? activity.starter.parts);
  const [revision, setRevision] = React.useState(props.revision);
  const revisionRef = React.useRef(props.revision);
  const savedSignature = React.useRef(props.work ? JSON.stringify(props.work) : "");
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve());
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const [text, setText] = React.useState(() => parts.flatMap((part) =>
    part.kind === "typed_step" || part.kind === "edit" ? [part.text] : [],
  ).join("\n"));
  React.useEffect(() => {
    const firstTextPart = parts.find((part) => part.kind === "typed_step" || part.kind === "edit");
    if (firstTextPart && (firstTextPart.kind === "typed_step" || firstTextPart.kind === "edit")) setText(firstTextPart.text);
  }, [parts]);

  const textPart = parts.find((part) => part.kind === "typed_step" || part.kind === "edit");
  const value: LearnerWork = {
    contractVersion: "learner-work/v1",
    disposition: "response",
    responseMode: mode as LearnerWork["responseMode"],
    parts: parts.map((part) => {
      const surfacePart = part.kind === "selection" || part.kind === "placement"
        ? { ...part, surfaceId: binding.surfaceId }
        : part;
      return textPart && part.id === textPart.id && (part.kind === "typed_step" || part.kind === "edit")
        ? { ...surfacePart, text }
        : surfacePart;
    }),
    stimulus: null,
  };
  const meaningful = value.parts.some((part) =>
    (part.kind === "typed_step" || part.kind === "edit") ? Boolean(part.text.trim()) :
    part.kind === "selection" ? part.ids.length > 0 :
    part.kind === "placement" ? part.operations.length > 0 : true,
  ) || Boolean(text.trim());
  const persist = async (draft: LearnerWork) => {
    const signature = JSON.stringify(draft);
    let result: Awaited<ReturnType<LessonSessionActions["saveTaskDraft"]>> | undefined;
    const pending = saveQueue.current.then(async () => {
      if (savedSignature.current === signature) {
        result = { kind: "saved", revision: revisionRef.current };
        return;
      }
      result = await props.saveDraft({
        stepId: props.step.id,
        binding: { planVersion: props.planVersion },
        baseRevision: revisionRef.current,
        draft: {},
        work: draft,
      });
      if (result.kind === "saved") {
        revisionRef.current = result.revision;
        savedSignature.current = signature;
        setRevision(result.revision);
      }
    });
    saveQueue.current = pending.catch(() => {});
    await pending;
    return result ?? { kind: "local_only" };
  };
  React.useEffect(() => {
    if (!meaningful || props.awaitingNext) return;
    const timer = window.setTimeout(() => { void persist(value); }, 350);
    return () => window.clearTimeout(timer);
  }, [meaningful, mode, props.awaitingNext, text]);
  const submit = async (skip = false) => {
    if (busyRef.current || (!skip && !meaningful)) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const work = skip ? { ...value, disposition: "skipped" as const, parts: [] } : value;
      const saved = await persist(work);
      if (saved.kind !== "saved") return;
      setRevision(saved.revision);
      await props.onAnswer({}, mode as AnswerRequest["inputMode"], {
        work: { binding: { planVersion: props.planVersion }, baseRevision: saved.revision, value: work },
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3" data-testid="generated-activity-workspace">
      <p>{props.step.prompt}</p>
      {activity.accessibleEquivalent.modes.includes(mode as LearnerWork["responseMode"] as never) && activity.accessibleEquivalent.prompt ? <p>{activity.accessibleEquivalent.prompt}</p> : null}
      {modes.length > 1 ? (
        <div role="group" aria-label={t("responseModes")}>
          {modes.map((item) => <button key={item} type="button" aria-pressed={mode === item} onClick={() => setMode(item)}>{t(`mode.${item}`)}</button>)}
        </div>
      ) : null}
      {textPart ? (
        <label>
          {activity.accessibleEquivalent.modes.includes(mode as never) && activity.accessibleEquivalent.form === "complete_frame" ? t("completeFrame") : t("yourWork")}
          <textarea value={text} onChange={(event) => setText(event.currentTarget.value)} />
        </label>
      ) : (
        <p>{t("starterUnsupported")}</p>
      )}
      {binding.scoring === "unscored" ? <p>{t("savedWork")}. {t("noScore")}</p> : null}
      <button type="button" disabled={busy || props.awaitingNext || !meaningful} onClick={() => void submit()}>{t("send")}</button>
      {binding.skip ? <button type="button" disabled={busy || props.awaitingNext} onClick={() => void submit(true)}>{t("skip")}</button> : null}
      <button type="button" onClick={props.onExit}>{t("exit")}</button>
      <span className="sr-only" aria-live="polite">{busy ? t("saving") : ""}</span>
    </section>
  );
}
