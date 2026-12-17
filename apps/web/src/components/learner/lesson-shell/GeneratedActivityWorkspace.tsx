"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { placementFor, sequenceFor } from "@/lib/lesson-shell/v2Renderers";
import { V2Placement } from "./V2Placement";
import { V2Sequence } from "./V2Sequence";
import { CommunicationBoard } from "@aivo/studio-slices/web";
import {
  GeneratedButton,
  GeneratedControlScope,
  generatedMode,
  generatedWorkspaceProps,
  type GeneratedTargetSettings,
} from "./GeneratedAccessControls";
import type { AnswerRequest, ClientStep, LearnerWork, ResponseMethod } from "@aivo/lesson-shell/client";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";

export interface GeneratedActivityWorkspaceProps extends GeneratedTargetSettings {
  step: ClientStep;
  responseMethod?: ResponseMethod | null;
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

type WorkPart = LearnerWork["parts"][number];
type WorkMode = AnswerRequest["inputMode"];
type SymbolWord = { id: string; label: string };

function ResponseField({ label, text, onChange, disabled, symbols, maxLength }: {
  label: string; text: string; onChange: (value: string) => void;
  disabled: boolean; symbols: boolean; maxLength?: number;
}) {
  const [sequence, setSequence] = React.useState<SymbolWord[]>([]);
  return <div className="space-y-2">
    <label>{label}
      <textarea value={text} disabled={disabled} maxLength={maxLength}
        onChange={event => { setSequence([]); onChange(event.currentTarget.value); }} />
    </label>
    {symbols && <CommunicationBoard fringe={[]} sequence={sequence} onChange={next => {
      const previous = sequence.map(item => item.label).join(" ");
      const prefix = previous && text.endsWith(previous) ? text.slice(0, -previous.length).trimEnd() : text;
      const combined = [prefix, ...next.map(item => item.label)].filter(Boolean).join(" ");
      if (maxLength && combined.length > maxLength) return;
      setSequence(next);
      onChange(combined);
    }} />}
  </div>;
}

export function GeneratedActivityWorkspace(props: GeneratedActivityWorkspaceProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const activity = props.step.activity!;
  const binding = activity.responseBinding;
  const sequence = sequenceFor(activity.template);
  const board = placementFor(activity.template);
  const [sequencePending, setSequencePending] = React.useState(false);
  const equivalent = activity.accessibleEquivalent;
  const modes = [...new Set([...binding.modes, ...equivalent.modes])];
  const requested = generatedMode(props.step, props.responseMethod);
  const [mode, setMode] = React.useState<WorkMode>(requested);
  React.useEffect(() => { setMode(requested); }, [requested]);

  // The starter's order describes the bank of available items. It is not a
  // learner response. Only a saved draft may provide a pre-existing sequence.
  const [parts, setParts] = React.useState<LearnerWork["parts"]>(() =>
    props.work?.parts ?? activity.starter.parts.map(part =>
      binding.carrier === "order" && part.kind === "placement" ? { ...part, operations: [] } : part));
  const [changed, setChanged] = React.useState(false);
  const revisionRef = React.useRef(props.revision);
  const savedSignature = React.useRef(props.work ? JSON.stringify(props.work) : "");
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve());
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const blocked = busy || props.awaitingNext;

  const update = (next: WorkPart) => {
    if (blocked) return;
    setChanged(true);
    setParts(current => current.map(part => part.id === next.id ? next : part));
  };
  const value: LearnerWork = {
    contractVersion: "learner-work/v1", disposition: "response", responseMode: mode, stimulus: null,
    parts: parts.map(part => part.kind === "selection" || part.kind === "placement"
      ? { ...part, surfaceId: binding.surfaceId } : part),
  };
  const choice = parts.find(part => part.kind === "selection");
  const placement = parts.find(part => part.kind === "placement");
  const fields = parts.filter(part => part.kind === "typed_step" || part.kind === "edit");
  const items = props.step.items ?? [];
  const choices = props.step.choices ?? [];
  const sources = props.step.scene?.sources ?? [];
  const zones = props.step.scene?.zones ?? [];
  const order = placement?.operations.find(op => op.kind === "order")?.objectIds ?? [];
  const orderedIndices = order.map(id => items.findIndex((_, i) => id === `item:${i}`));
  const placements = sources.map((_, index) => {
    const op = placement?.operations.find(op => op.kind === "place" && op.objectId === `source:${index}`);
    return op?.kind === "place" ? zones.findIndex((_, z) => op.targetId === `zone:${z}`) : -1;
  });
  const selected = choices.findIndex((_, i) => choice?.ids[0] === `option:${i}`);
  const isOrder = binding.carrier === "order" && !!placement && items.length > 1;
  const isBoard = binding.carrier === "manipulate" && !!placement && !!sources.length && !!zones.length;
  const meaningful = isOrder ? !sequencePending && order.length === items.length && !orderedIndices.includes(-1) && new Set(order).size === items.length
    : isBoard ? placements.every(zone => zone >= 0)
      && (board !== "split-into-parts" || new Set(placements).size === placements.length)
    : choice ? selected >= 0
    : fields.some(part => {
      const starter = activity.starter.parts.find(item => item.id === part.id);
      return !!part.text.trim() && (!(starter?.kind === "typed_step" || starter?.kind === "edit") || part.text.trim() !== starter.text.trim());
    });
  const response = isOrder ? { order: orderedIndices } : isBoard ? { sceneResponse: { placements } }
    : choice ? { choiceIndex: selected } : {};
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
      }
    });
    saveQueue.current = pending.catch(() => {});
    await pending;
    return result ?? { kind: "local_only" };
  };
  React.useEffect(() => {
    if (!changed || blocked) return;
    const timer = window.setTimeout(() => { void persist(value); }, 350);
    return () => window.clearTimeout(timer);
  }, [changed, mode, blocked, parts]);
  const submit = async (skip = false) => {
    if (busyRef.current || props.awaitingNext || (!skip && !meaningful)) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const work = skip ? { ...value, disposition: "skipped" as const, parts: [] } : value;
      const saved = await persist(work);
      if (saved.kind !== "saved") return;
      await props.onAnswer(skip ? {} : response, mode, {
        work: { binding: { planVersion: props.planVersion }, baseRevision: saved.revision, value: work },
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <section {...generatedWorkspaceProps(props)} className="space-y-3" data-testid="generated-activity-workspace">
      <p>{props.step.prompt}</p>
      {equivalent.modes.includes(mode) && equivalent.prompt ? <p>{equivalent.prompt}</p> : null}
      <GeneratedControlScope disabled={blocked}>
        {modes.length > 1 && <div role="group" aria-label={t("responseModes")} className="flex flex-wrap gap-2">
          {modes.map(item => <GeneratedButton key={item} type="button" aria-pressed={mode === item}
            onClick={() => setMode(item)}>{t(`mode.${item}`)}</GeneratedButton>)}
        </div>}
        {choice && choices.map((item, index) => (
          <GeneratedButton key={index} type="button" aria-pressed={selected === index}
            onClick={() => update({ ...choice, ids: [`option:${index}`] })}>{item.t}</GeneratedButton>
        ))}
        {isOrder && sequence && (
          <V2Sequence kind={sequence} prompt={props.step.prompt} disabled={blocked}
            items={items.map((item, i) => ({ id: `item:${i}`, label: item.t }))}
            order={order} onPendingChange={setSequencePending}
            onChange={objectIds => update({ ...placement, operations: [{ kind: "order", objectIds }] })} />
        )}
        {isOrder && !sequence && <div role="group" aria-label={props.step.prompt} className="grid gap-2">
          {items.map((item, index) => {
            const id = `item:${index}`;
            const position = order.indexOf(id);
            return <GeneratedButton key={id} type="button" aria-pressed={position >= 0}
              scanLabel={position >= 0 ? `${position + 1}. ${item.t}` : item.t}
              className="rounded-md border p-2 text-start"
              onClick={() => update({ ...placement, operations: [{ kind: "order",
                objectIds: position >= 0 ? order.filter(entry => entry !== id) : [...order, id] }] })}>
              {position >= 0 && <strong>{position + 1}. </strong>}{item.t}
            </GeneratedButton>;
          })}
          <ol aria-live="polite">{orderedIndices.map(index => <li key={index}>{items[index]?.t}</li>)}</ol>
        </div>}
        {isBoard && board && (
          <V2Placement kind={board} prompt={props.step.prompt} pieces={sources}
            targets={zones.map((zone, i) => zone.label || zone.sublabel || String(i + 1))}
            values={placements} disabled={blocked}
            onChange={positions => update({ ...placement, operations: positions.flatMap((zone, i) =>
              zone < 0 ? [] : [{ kind: "place" as const, objectId: `source:${i}`, targetId: `zone:${zone}` }]) })} />
        )}
        {isBoard && !board && sources.map((source, index) => (
          <fieldset key={index} className="rounded-lg border p-2">
            <legend>{source.label}</legend>
            <div role="radiogroup" aria-label={source.label} className="flex flex-wrap gap-2">
              {zones.map((zone, z) => {
                const label = zone.label || String(z + 1);
                const chosen = placements[index] === z;
                return <GeneratedButton type="button" key={z} role="radio" aria-checked={chosen}
                  scanLabel={`${source.label}, ${label}`}
                  className={chosen ? "rounded-md border-2 border-current px-3 font-semibold" : "rounded-md border px-3"}
                  onClick={() => update({ ...placement, operations: placements.flatMap((prior, i) => {
                    const target = i === index ? z : prior;
                    return target < 0 ? [] : [{ kind: "place" as const, objectId: `source:${i}`, targetId: `zone:${target}` }];
                  }) })}>{label}</GeneratedButton>;
              })}
            </div>
          </fieldset>
        ))}
        {fields.map((field, index) => (
          <ResponseField key={field.id} text={field.text} disabled={blocked}
            label={(equivalent.form === "complete_frame" ? t("completeFrame") : t("yourWork")) + (fields.length > 1 ? ` ${index + 1}` : "")}
            maxLength={activity.task?.maxResponseChars || undefined}
            symbols={modes.includes("aac") && ["aac", "switch", "look", "partner"].includes(mode)}
            onChange={text => update({ ...field, text })} />
        ))}
        {!fields.length && !isBoard && !isOrder && !choice && <p>{t("starterUnsupported")}</p>}
      </GeneratedControlScope>
      {binding.scoring === "unscored" ? <p>{t("savedWork")}. {t("noScore")}</p> : null}
      <GeneratedButton type="button" disabled={busy || props.awaitingNext || !meaningful} onClick={() => void submit()}>{t("send")}</GeneratedButton>
      {binding.skip ? <GeneratedButton type="button" disabled={busy || props.awaitingNext} onClick={() => void submit(true)}>{t("skip")}</GeneratedButton> : null}
      <GeneratedButton type="button" onClick={props.onExit}>{t("exit")}</GeneratedButton>
      <span className="sr-only" aria-live="polite">{busy ? t("saving") : ""}</span>
    </section>
  );
}
