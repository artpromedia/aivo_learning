"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  GeneratedButton,
  GeneratedControlScope,
  generatedMode,
  generatedWorkspaceProps,
  type GeneratedTargetSettings,
} from "./GeneratedAccessControls";
import { placementFor, sequenceFor } from "@/lib/lesson-shell/v2Renderers";
import { V2Model, modelComplete, modelSupported } from "./V2Model";
import { V2Placement } from "./V2Placement";
import { V2Passage } from "./V2Passage";
import { V2Sequence } from "./V2Sequence";
import { StudioWorkSurface } from "@aivo/studio-slices/web";
import { emptyWork, hasWork } from "@aivo/studio-slices/core";
import type { WorkspaceStudio, Work } from "@aivo/studio-slices/core";
import {
  learnerWorkToStudioResponse,
  studioResponseSchema,
  type AnswerRequest,
  type AnswerResponse,
  type ClientStep,
  type LearnerWork,
  type ResponseMethod,
  type StudioResponse,
  type ClientStudioTask,
} from "@aivo/lesson-shell/client";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import type { StuckSupport } from "@/lib/lesson-shell/useLessonSession";

export interface GeneratedStudioSaved {
  contract: "aivo.studio-response.v1";
  taskId: string;
  version: number;
  revision: number;
  response: StudioResponse;
}

export interface GeneratedStudioTaskProps extends GeneratedTargetSettings {
  step: ClientStep;
  task: ClientStudioTask;
  planVersion: number;
  revision: number;
  work?: LearnerWork | null;
  saved?: GeneratedStudioSaved | null;
  conflict?: boolean;
  workReceipt?: { status?: string } | null;
  onStuck?: () => Promise<StuckSupport | null>;
  saveDraft: LessonSessionActions["saveTaskDraft"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; studio?: NonNullable<AnswerRequest["studio"]> },
  ) => Promise<unknown>;
  responseMethod?: ResponseMethod | null;
  hostVerdict?: { verdict: AnswerResponse } | null;
  awaitingNext: boolean;
  freshTransfer: boolean;
  onExit: () => void;
}

function studioFor(task: ClientStudioTask): WorkspaceStudio {
  return {
    id: task.taskId,
    version: String(task.version),
    subject: task.subject,
    slug: task.action,
    skill: task.taskId,
    title: task.title,
    goal: task.goal,
    stimulus: task.stimulus,
    tool: task.action,
    label: task.prompt,
    options: task.options.map((option) => ({
      id: option.id,
      label: task.action === "model" && task.model?.[option.id]?.unit
        ? `${option.label} (${task.model[option.id].unit})`
        : option.label,
    })),
    hint: task.hints?.[0] ?? "",
    feedback: task.feedbackCue,
    transfer: task.transfer?.prompt ?? "",
    access: task.access ?? "",
  };
}

function studioInputModes(modes: readonly string[] | undefined) {
  if (!modes) return undefined;
  return [...new Set(modes.flatMap((mode) => {
    if (mode === "type") return ["type" as const];
    if (mode === "voice") return ["dictate" as const];
    if (mode === "ink" || mode === "draw" || mode === "pen") return ["ink" as const];
    if (mode === "aac") return ["aac" as const];
    if (mode === "partner") return ["partner" as const];
    if (mode === "tap" || mode === "switch" || mode === "look" || mode === "move") return ["manipulate" as const];
    return [];
  }))];
}

/**
 * A grouped board (sort-into-groups, build-the-model) places each piece in
 * one named group. Its width is the number of groups, not the studio's 6×4
 * grid, so it gets its own control: the learner picks a group for each piece.
 * The server reads only the column; a piece's row is its place in that column.
 */
function isGroupedBoard(task: ClientStudioTask): boolean {
  return task.action === "board" && (task.board?.groups?.length ?? 0) > 0;
}

function groupedAssignment(cells: Work["cells"]): Record<string, number> {
  const assignment: Record<string, number> = {};
  for (const [cell, id] of Object.entries(cells)) {
    const match = /^([A-L])(\d{1,2})$/.exec(cell);
    if (match && id) assignment[id] = match[1]!.charCodeAt(0) - 65;
  }
  return assignment;
}

function groupedCells(task: ClientStudioTask, assignment: Record<string, number>): Work["cells"] {
  const nextRow = new Map<number, number>();
  const cells: Work["cells"] = {};
  for (const option of task.options) {
    const col = assignment[option.id];
    if (col === undefined) continue;
    const row = nextRow.get(col) ?? 0;
    nextRow.set(col, row + 1);
    cells[`${String.fromCharCode(65 + col)}${row + 1}`] = option.id;
  }
  return cells;
}

// Keep named columns separate from physical cells. Neither representation carries the key.
function boardEditor(task: ClientStudioTask, work: Work, change: (work: Work) => void) {
  const { groups, rows, cols } = task.board!;
  const named = groups && groups.length > 0;
  const destinations = named
    ? groups.map(group => group.label)
    : Array.from({ length: rows * cols }, (_, i) => String.fromCharCode(65 + i % cols) + (Math.floor(i / cols) + 1));
  const positions = named ? groupedAssignment(work.cells) : {};
  const values = task.options.map(({ id }) => named
    ? groups.findIndex(group => group.col === positions[id])
    : destinations.findIndex(cell => work.cells[cell] === id));
  function onChange(indices: number[]) {
    const cells: Work["cells"] = {};
    const assignments: Record<string, number> = {};
    indices.forEach((index, i) => {
      if (index < 0) return;
      const id = task.options[i]!.id;
      if (named) assignments[id] = groups[index]!.col;
      else cells[destinations[index]!] = id;
    });
    change({ ...work, cells: named ? groupedCells(task, assignments) : cells });
  }
  return { pieces: task.options, targets: destinations, values, columns: named ? undefined : cols, onChange };
}

function GroupedBoard(props: { task: ClientStudioTask; work: Work; onChange: (work: Work) => void; disabled: boolean }) {
  const assignment = groupedAssignment(props.work.cells);
  const groups = props.task.board?.groups ?? [];
  return (
    <div data-testid="generated-grouped-board" className="space-y-2">
      {props.task.options.map((piece) => (
        <fieldset key={piece.id} className="rounded-lg border p-2">
          <legend>{piece.label}</legend>
          <div role="radiogroup" aria-label={piece.label} className="flex flex-wrap gap-2">
            {groups.map((group) => {
              const chosen = assignment[piece.id] === group.col;
              return (
                <GeneratedButton
                  key={group.id}
                  scanLabel={`${piece.label}, ${group.label}`}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={props.disabled}
                  data-testid={`grouped-board-${piece.id}-${group.id}`}
                  className={chosen ? "rounded-md border-2 border-current px-3 py-1 font-semibold" : "rounded-md border px-3 py-1"}
                  onClick={() => props.onChange({ ...props.work, cells: groupedCells(props.task, { ...assignment, [piece.id]: group.col }) })}
                >
                  {group.label}
                </GeneratedButton>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function responseFor(task: ClientStudioTask, work: Work, mode: string): StudioResponse {
  const placements = Object.entries(work.cells).flatMap(([cell, id]) => {
    const match = /^([A-L])(\d{1,2})$/.exec(cell);
    return match ? [{ id, col: match[1]!.charCodeAt(0) - 65, row: Number(match[2]) - 1 }] : [];
  });
  const response: unknown = task.action === "mark"
    ? { action: "mark", selectedIds: work.selected }
    : task.action === "order"
      ? { action: "order", orderedIds: work.ordered }
      : task.action === "model"
        ? { action: "model", values: Object.fromEntries(Object.keys(task.model ?? {}).map((id) => [id, work.recordedCounts ? work.quantities[id] ?? null : null])) }
        : task.action === "compose"
          ? { action: "compose", fields: work.fields, ...(Object.values(work.aacSymbols ?? {}).some(sequence => sequence.length > 0) && { aacSymbols: work.aacSymbols }), inputMode: mode === "aac" || Object.values(work.aacSymbols ?? {}).some(sequence => sequence.length > 0) ? "aac" : mode === "voice" ? "dictated" : "typed" }
          : task.action === "sketch"
            ? { action: "sketch", strokeCount: work.strokes.length, placements: placements.map(({ id, col, row }) => ({ tokenId: id, col, row })), description: work.description }
            : task.action === "board"
              ? { action: "board", placements: placements.map(({ id, col, row }) => ({ pieceId: id, col, row })) }
              : {
                  action: "observe",
                  observerRole: "learner",
                  status: work.support || "not-observed",
                  ...(work.observation ? { mode: work.observation } : {}),
                  ...(work.description ? { note: work.description } : {}),
                };
  return studioResponseSchema.parse(response);
}

function workFor(task: ClientStudioTask, response: StudioResponse): Work {
  const work = emptyWork();
  switch (response.action) {
    case "mark": work.selected = [...response.selectedIds]; break;
    case "order": work.ordered = [...response.orderedIds]; break;
    case "model":
      work.recordedCounts = true;
      for (const [id, value] of Object.entries(response.values)) if (typeof value === "number") work.quantities[id] = value;
      break;
    case "compose": work.fields = { ...response.fields }; work.aacSymbols = response.aacSymbols; break;
    case "sketch":
      work.strokes = Array.from({ length: response.strokeCount }, () => []);
      work.description = response.description;
      work.cells = Object.fromEntries(response.placements.map((placement) => [
        `${String.fromCharCode(65 + placement.col)}${placement.row + 1}`,
        placement.tokenId,
      ]));
      break;
    case "board":
      work.cells = Object.fromEntries(response.placements.map((placement) => [
        `${String.fromCharCode(65 + placement.col)}${placement.row + 1}`,
        placement.pieceId,
      ]));
      break;
    case "observe":
      work.observation = response.mode ?? "";
      work.support = response.status === "partner_assisted" ? "partner-assisted" : response.status === "declined" || response.status === "not_observed" ? "not-observed" : response.status;
      work.description = response.note ?? "";
      break;
  }
  return work;
}

export function GeneratedStudioWorkspace(props: GeneratedStudioTaskProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const studio = React.useMemo(() => studioFor(props.task), [props.task]);
  const initialResponse = React.useMemo(() => {
    if (props.freshTransfer) return null;
    if (props.saved?.taskId === props.task.taskId && props.saved.version === props.task.version) {
      const parsed = studioResponseSchema.safeParse(props.saved.response);
      return parsed.success ? parsed.data : null;
    }
    return props.work ? learnerWorkToStudioResponse(props.task, props.work) : null;
  }, [props.freshTransfer, props.saved, props.task, props.work]);
  const [work, setWork] = React.useState<Work>(() => initialResponse ? workFor(props.task, initialResponse) : emptyWork());
  const [busy, setBusy] = React.useState(false);
  const [conflict, setConflict] = React.useState(props.conflict ?? false);
  const [freshAfterChange, setFreshAfterChange] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const [chargedHint, setChargedHint] = React.useState<string | null>(null);
  const [revision, setRevision] = React.useState(props.saved?.revision ?? props.revision);
  const busyRef = React.useRef(false);
  const saveRef = React.useRef<Promise<{ kind: string; revision?: number } | null> | null>(null);
  const lastSaved = React.useRef(initialResponse ? JSON.stringify(initialResponse) : "");
  const modes = props.step.activity?.responseBinding.modes;
  const responseMode = generatedMode(props.step, props.responseMethod);
  const template = props.task.contract === "aivo.studio-task.v2" ? props.step.activity?.template : undefined;
  const placement = placementFor(template);
  const sequence = props.task.action === "order" ? sequenceFor(template) : undefined;
  const passage = props.task.action === "mark" && placement === "highlight-in-passage";
  const [editPending, setEditPending] = React.useState(false);
  const model = props.task.action === "model" && (placement === "place-on-a-line" || placement === "split-into-parts")
    && modelSupported(props.task) ? placement : undefined;
  const fullOrderRequired = props.task.action === "order" && (sequence || props.step.activity?.responseBinding.carrier === "order");
  const orderIncomplete = fullOrderRequired && work.ordered.length !== props.task.options.length;
  const textAlternative = props.task.action === "compose" || props.task.action === "sketch";
  const supportedModes = studioInputModes(textAlternative && modes
    ? [...modes, ...(props.step.activity?.accessibleEquivalent.modes ?? [])] : modes);
  const grouped = isGroupedBoard(props.task);
  const board = props.task.action === "board" && props.task.board && placement
    ? { kind: placement, ...boardEditor(props.task, work, setWork) } : null;
  const boardUnsupported = !grouped && !board
    && (props.task.action === "board" || (props.task.action === "sketch" && props.task.options.length > 0 && supportedModes?.includes("manipulate")))
    && !(props.task.board?.cols === 6 && props.task.board.rows === 4);
  const unsupported = (!studio && !grouped) || boardUnsupported || (props.task.action === "model" && !model);
  const incomplete = editPending || (model && !modelComplete(props.task, work, model))
    || board?.values.some(index => index < 0);
  const groupedIncomplete = grouped && Object.keys(groupedAssignment(work.cells)).length < props.task.options.length;

  React.useEffect(() => {
    if (initialResponse && !props.freshTransfer) {
      setWork(workFor(props.task, initialResponse));
      setRevision(props.saved?.revision ?? props.revision);
      lastSaved.current = JSON.stringify(initialResponse);
    }
  }, [initialResponse, props.freshTransfer, props.revision, props.saved?.revision, props.task]);

  const response = () => responseFor(props.task, work, responseMode);
  const save = async (value: StudioResponse) => {
    let baseRevision = revision;
    if (saveRef.current) {
      const previous = await saveRef.current;
      if (previous?.kind !== "saved") return previous;
      baseRevision = previous.revision ?? revision;
      if (lastSaved.current === JSON.stringify(value)) return previous;
    }
    if (lastSaved.current === JSON.stringify(value)) return { kind: "saved", revision };
    const pending = props.saveDraft({
      stepId: props.step.id,
      binding: { planVersion: props.planVersion },
      baseRevision,
      draft: {},
      studio: { contract: "aivo.studio-response.v1", taskId: props.task.taskId, version: props.task.version, response: value, inputMode: responseMode },
    });
    saveRef.current = pending;
    const outcome = await pending;
    saveRef.current = null;
    if (outcome.kind === "saved") {
      setRevision(outcome.revision);
      lastSaved.current = JSON.stringify(value);
      setSaveFailed(false);
      setConflict(false);
    } else if (outcome.kind === "conflict") {
      setConflict(true);
    } else setSaveFailed(true);
    return outcome;
  };

  React.useEffect(() => {
    if (!hasWork(props.task.action, work) || props.awaitingNext || unsupported) return;
    const timer = window.setTimeout(() => { void save(response()); }, 350);
    return () => window.clearTimeout(timer);
  }, [work, responseMode, props.task, props.awaitingNext, unsupported]);

  const send = async () => {
    if (busyRef.current || !hasWork(props.task.action, work) || unsupported || incomplete || groupedIncomplete || orderIncomplete || props.awaitingNext) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const value = response();
      const saved = await save(value);
      if (saved?.kind !== "saved" || !saved.revision) return;
      await props.onAnswer({}, responseMode as AnswerRequest["inputMode"], {
        studio: { contract: "aivo.studio-response.v1", taskId: props.task.taskId, version: props.task.version, baseRevision: saved.revision, response: value },
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (props.conflict && !freshAfterChange) {
    return (
      <section {...generatedWorkspaceProps(props)} data-testid="generated-studio-changed" className="rounded-xl border p-4">
        <p>{t("changedStep")}</p>
        {props.work ? <pre>{JSON.stringify(props.work.parts)}</pre> : null}
        <GeneratedButton type="button" onClick={() => {
          setFreshAfterChange(true);
          setWork(emptyWork());
          setRevision(props.revision);
        }}>{t("startFresh")}</GeneratedButton>
        <GeneratedButton type="button" onClick={props.onExit}>{t("exit")}</GeneratedButton>
      </section>
    );
  }
  if (unsupported) {
    return (
      <section {...generatedWorkspaceProps(props)} data-testid="generated-studio-unsupported" className="rounded-xl border p-4">
        <p>{t("unsupported")}</p>
        {initialResponse ? <p>{t("savedWork")}</p> : null}
        <GeneratedButton type="button" onClick={props.onExit}>{t("exit")}</GeneratedButton>
      </section>
    );
  }

  const modelOutOfRange = props.task.action === "model" && Object.entries(work.quantities).some(([id, value]) => {
    const bounds = props.task.model?.[id];
    return bounds && ((bounds.min !== undefined && value < bounds.min) || (bounds.max !== undefined && value > bounds.max));
  });
  const feedback = props.hostVerdict?.verdict.feedback;
  return (
    <section {...generatedWorkspaceProps(props)} className="space-y-3" data-testid="generated-studio-workspace">
      <p>{props.task.prompt}</p>
      {feedback ? <p role="status" aria-live="polite">{feedback}</p> : null}
      {props.step.activity?.responseBinding.scoring === "unscored" && props.task.hints?.length ? <details><summary>{t("hints")}</summary>{props.task.hints.map((hint, index) => <p key={index}>{hint}</p>)}</details> : null}
      {props.step.activity?.responseBinding.scoring !== "unscored" && (props.step.hintCount ?? 0) > 0 ? <GeneratedButton type="button" onClick={() => { void props.onStuck?.().then((support) => setChargedHint(support?.text ?? null)); }}>{t("getHint")}</GeneratedButton> : null}
      {chargedHint ? <p role="status" aria-live="polite">{chargedHint}</p> : null}
      <GeneratedControlScope disabled={busy || props.awaitingNext}>
      {(sequence || passage || model || board) && props.task.stimulus.map((text, i) => <p key={i} dir="auto">{text}</p>)}
      {board ? (
        <V2Placement {...board} prompt={props.task.prompt} disabled={busy || props.awaitingNext} />
      ) : model ? (
        <V2Model kind={model} task={props.task} work={work} onChange={setWork} disabled={busy || props.awaitingNext} />
      ) : passage ? (
        <V2Passage prompt={props.task.prompt} phrases={props.task.options} selected={work.selected}
          disabled={busy || props.awaitingNext} onPendingChange={setEditPending}
          onChange={selected => setWork({ ...work, selected })} />
      ) : sequence ? (
        <V2Sequence kind={sequence} items={props.task.options} prompt={props.task.prompt} order={work.ordered} onPendingChange={setEditPending}
          disabled={busy || props.awaitingNext} onChange={ordered => setWork({ ...work, ordered })} />
      ) : grouped
        ? <GroupedBoard task={props.task} work={work} onChange={setWork} disabled={busy || props.awaitingNext} />
        : <StudioWorkSurface studio={studio!} work={work} onChange={setWork} inputModes={supportedModes as never} canObserve />}
      </GeneratedControlScope>
      {modelOutOfRange ? <p role="alert">{t("modelRange")}</p> : null}
      {conflict ? (
        <div role="alert">
          <p>{t("draftConflict")}</p>
          <GeneratedButton type="button" onClick={() => {
            const saved = props.saved;
            if (saved?.taskId === props.task.taskId && saved.version === props.task.version) {
              setWork(workFor(props.task, saved.response));
              setRevision(saved.revision);
              setConflict(false);
            }
          }}>{t("useSaved")}</GeneratedButton>
          <GeneratedButton type="button" disabled={!props.saved} onClick={() => {
            if (props.saved) setRevision(props.saved.revision);
            setConflict(false);
            void save(response());
          }}>{t("useMyLatest")}</GeneratedButton>
        </div>
      ) : null}
      {saveFailed ? <p role="status">{t("saveFailed")}</p> : null}
      {props.step.activity?.responseBinding.scoring === "unscored" ? <p>{t("savedWork")}. {t("noScore")}</p> : null}
      {props.workReceipt?.status === "independent" ? <p role="status">{t("independent")}</p> : null}
      {props.workReceipt?.status === "supported" ? <p role="status">{t("supported")}</p> : null}
      {props.hostVerdict ? <GeneratedButton type="button" onClick={() => setWork({ ...work })}>{t("revise")}</GeneratedButton> : null}
      <GeneratedButton type="button" disabled={busy || props.awaitingNext || modelOutOfRange || incomplete || groupedIncomplete || orderIncomplete || !hasWork(props.task.action, work)} onClick={() => void send()}>
        {busy ? t("saving") : t("send")}
      </GeneratedButton>
    </section>
  );
}
