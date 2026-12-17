import React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { StudioWorkSurface } from "@aivo/studio-slices/native";
import { emptyWork, hasWork } from "@aivo/studio-slices/core";
import type { WorkspaceStudio, Work } from "@aivo/studio-slices/core";
import {
  learnerWorkToStudioResponse,
  studioResponseSchema,
  type AnswerRequest,
  type AnswerResponse,
  type ClientStep,
  type LearnerWork,
  type StudioResponse,
  type ClientStudioTask,
} from "@aivo/lesson-shell/client";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import type { StuckSupport } from "@/lib/lesson-shell/useLessonSession";
import type { ResponseMethod } from "@aivo/lesson-shell/client";
import {
  GeneratedPicks, GeneratedSymbolAnswer, generatedModes, responseStarter, structuredResponse, textEquivalent,
} from "./GeneratedResponseControls";
import { V2PlacementCarrierAdapter } from "./lessonShellV2Templates";
import { Action, StudioActionScanContext, type StudioActionScanWrapper } from "../../../../packages/studio-slices/src/native/StudioUI";

export interface GeneratedWorkspaceProps {
  step: ClientStep;
  stepVisual?: React.ReactNode;
  planVersion: number;
  revision: number;
  work?: LearnerWork | null;
  savedStudio?: { taskId: string; version: number; revision: number; response: StudioResponse } | null;
  conflict?: boolean;
  freshTransfer?: boolean;
  workReceipt?: { status?: string } | null;
  responseMethod?: ResponseMethod | null;
  hostVerdict?: { verdict: AnswerResponse } | null;
  onStuck?: () => Promise<StuckSupport | null>;
  saveDraft: LessonSessionActions["saveTaskDraft"];
  onAnswer: (response: Record<string, unknown>, mode: AnswerRequest["inputMode"], opts?: { work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> }) => Promise<unknown>;
  awaitingNext: boolean;
  onExit: () => void;
}

const scanStudioAction: StudioActionScanWrapper = (control, label, enabled) => (
  <ScanTarget
    key={control.key ?? label}
    asChild
    onActivate={() => control.props.onPress?.(undefined as never)}
    label={label}
    enabled={enabled}
  >
    {control}
  </ScanTarget>
);

function makeStudio(task: ClientStudioTask): WorkspaceStudio {
  return {
    id: task.taskId, version: String(task.version), subject: task.subject,
    slug: task.action, skill: task.taskId, title: task.title, goal: task.goal, stimulus: task.stimulus,
    tool: task.action, label: task.prompt, options: task.options.map(({ id, label }) => ({ id, label })),
    hint: task.hints?.[0] ?? "", feedback: task.feedbackCue, transfer: task.transfer?.prompt ?? "", access: task.access ?? "",
  };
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

function GroupedBoardNative(props: { task: ClientStudioTask; work: Work; onChange: (work: Work) => void; disabled: boolean }) {
  const assignment = groupedAssignment(props.work.cells);
  const groups = props.task.board?.groups ?? [];
  return <View testID="generated-grouped-board-native" style={{ gap: 8 }}>
    {props.task.options.map((piece) => <View key={piece.id} accessibilityRole="radiogroup" accessibilityLabel={piece.label} style={{ gap: 4 }}>
      <Text>{piece.label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {groups.map((group) => {
          const chosen = assignment[piece.id] === group.col;
          const choose = () => props.onChange({ ...props.work, cells: groupedCells(props.task, { ...assignment, [piece.id]: group.col }) });
          return <ScanTarget key={group.id} asChild onActivate={choose} label={`${piece.label}: ${group.label}`} enabled={!props.disabled}>
            <Pressable testID={`grouped-board-${piece.id}-${group.id}`} accessibilityRole="radio" accessibilityLabel={`${piece.label}: ${group.label}`} accessibilityState={{ checked: chosen, disabled: props.disabled }} disabled={props.disabled} onPress={choose} style={{ borderWidth: chosen ? 2 : 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, minHeight: 64, minWidth: 64, justifyContent: "center" }}>
              <Text style={{ fontWeight: chosen ? "700" : "400" }}>{group.label}</Text>
            </Pressable>
          </ScanTarget>;
        })}
      </View>
    </View>)}
  </View>;
}

function toResponse(task: ClientStudioTask, work: Work, mode: string): StudioResponse {
  const placements = Object.entries(work.cells).flatMap(([cell, id]) => {
    const match = /^([A-L])(\d{1,2})$/.exec(cell);
    return match ? [{ id, col: match[1]!.charCodeAt(0) - 65, row: Number(match[2]) - 1 }] : [];
  });
  const symbols = Object.values(work.aacSymbols ?? {}).flat();
  // A served frame may be longer than the optional symbol metadata permits.
  // Keep its full text in the response even when the sequence cannot be attached.
  const attachSymbols = work.aacSymbols && symbols.every(({ label, id }) => label.length <= 128 && id.length <= 512);
  const response = task.action === "mark" ? { action: "mark", selectedIds: work.selected }
    : task.action === "order" ? { action: "order", orderedIds: work.ordered }
    : task.action === "model" ? { action: "model", values: Object.fromEntries(Object.keys(task.model ?? {}).map((id) => [id, work.recordedCounts ? work.quantities[id] ?? null : null])) }
    : task.action === "compose" ? {
        action: "compose", fields: work.fields,
        ...(attachSymbols ? { aacSymbols: work.aacSymbols } : {}),
        inputMode: symbols.length || mode === "aac" ? "aac" : mode === "voice" ? "dictated" : "typed",
      }
    : task.action === "sketch" ? { action: "sketch", strokeCount: work.strokes.length, placements: placements.map(({ id, col, row }) => ({ tokenId: id, col, row })), description: work.description }
    : task.action === "board" ? { action: "board", placements: placements.map(({ id, col, row }) => ({ pieceId: id, col, row })) }
    : { action: "observe", observerRole: "learner", status: work.support || "not-observed", ...(work.observation ? { mode: work.observation } : {}), ...(work.description ? { note: work.description } : {}) };
  return studioResponseSchema.parse(response);
}

function studioModes(modes: readonly string[] | undefined) {
  if (!modes) return undefined;
  return [...new Set(modes.flatMap((mode) => mode === "type" ? ["type" as const] : mode === "voice" ? ["dictate" as const] : mode === "ink" || mode === "draw" || mode === "pen" ? ["ink" as const] : mode === "aac" ? ["aac" as const] : mode === "partner" ? ["partner" as const] : mode === "tap" || mode === "switch" || mode === "look" ? ["manipulate" as const] : []))];
}

function workFromResponse(response: StudioResponse): Work {
  const work = emptyWork();
  switch (response.action) {
    case "mark": work.selected = [...response.selectedIds]; break;
    case "order": work.ordered = [...response.orderedIds]; break;
    case "model":
      work.recordedCounts = true;
      for (const [id, value] of Object.entries(response.values)) if (typeof value === "number") work.quantities[id] = value;
      break;
    case "compose":
      work.fields = { ...response.fields };
      if (response.aacSymbols) work.aacSymbols = response.aacSymbols;
      break;
    case "sketch":
      work.strokes = Array.from({ length: response.strokeCount }, () => []);
      work.description = response.description;
      work.cells = Object.fromEntries(response.placements.map((placement) => [`${String.fromCharCode(65 + placement.col)}${placement.row + 1}`, placement.tokenId]));
      break;
    case "board":
      work.cells = Object.fromEntries(response.placements.map((placement) => [`${String.fromCharCode(65 + placement.col)}${placement.row + 1}`, placement.pieceId]));
      break;
    case "observe": work.observation = response.mode ?? ""; work.support = response.status === "partner_assisted" ? "partner-assisted" : response.status === "declined" || response.status === "not_observed" ? "not-observed" : response.status; work.description = response.note ?? ""; break;
  }
  return work;
}

export function GeneratedStudioWorkspaceNative(props: GeneratedWorkspaceProps) {
  const task = props.step.studioTask!;
  return <BoundStudioWorkspaceNative key={JSON.stringify([props.step.id, props.planVersion, task.taskId, task.version])} {...props} />;
}

function BoundStudioWorkspaceNative(props: GeneratedWorkspaceProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const [startedFresh, setStartedFresh] = React.useState(false);
  const [discardedRevision, setDiscardedRevision] = React.useState<number | null>(null);
  const remoteRevision = Math.max(props.revision, props.savedStudio?.revision ?? 0);
  React.useLayoutEffect(() => { if (!props.conflict) setStartedFresh(false); }, [props.conflict]);
  if (props.conflict && !startedFresh) {
    const startFresh = () => {
      setDiscardedRevision(remoteRevision);
      setStartedFresh(true);
    };
    return <StudioActionScanContext.Provider value={scanStudioAction}><View accessibilityRole="summary">
      <Text>{t("changedStep")}</Text>
      {props.work ? <Text>{JSON.stringify(props.work.parts)}</Text> : null}
      <Action testID="studio-start-fresh" onPress={startFresh}>{t("startFresh")}</Action>
      <Action testID="studio-exit" onPress={props.onExit}>{t("exit")}</Action>
    </View></StudioActionScanContext.Provider>;
  }
  return <StudioEditorNative {...props} freshTransfer={!!props.freshTransfer || !!props.conflict || (discardedRevision !== null && remoteRevision <= discardedRevision)} />;
}

function StudioEditorNative(props: GeneratedWorkspaceProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const { step, planVersion, revision: initialRevision, saveDraft, onAnswer, awaitingNext, onExit } = props;
  const task = step.studioTask!;
  const studio = React.useMemo(() => makeStudio(task), [task]);
  const matchingStudio = React.useMemo(() => {
    if (props.savedStudio?.taskId !== task.taskId || props.savedStudio.version !== task.version) return null;
    const parsed = studioResponseSchema.safeParse(props.savedStudio.response);
    return parsed.success ? parsed.data : null;
  }, [props.savedStudio, task.taskId, task.version]);
  const resumed = React.useMemo(() => {
    if (props.freshTransfer) return null;
    return matchingStudio ?? (props.work ? learnerWorkToStudioResponse(task, props.work) : null);
  }, [matchingStudio, props.freshTransfer, props.work, task]);
  const [work, setWork] = React.useState<Work>(() => resumed ? workFromResponse(resumed) : emptyWork());
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const [draftConflict, setDraftConflict] = React.useState(false);
  const [chargedHint, setChargedHint] = React.useState<string | null>(null);
  const modes = generatedModes(step);
  const equivalent = step.activity?.accessibleEquivalent;
  const selectedMode = modes.find((mode) => mode === props.responseMethod)
    ?? equivalent?.preferredMode ?? step.activity?.responseBinding.preferredMode ?? modes[0] ?? "tap";
  const usesSymbols = Object.values(work.aacSymbols ?? {}).some((sequence) => sequence.length > 0);
  const symbolAccess = selectedMode === "switch" || selectedMode === "look" || selectedMode === "partner";
  const typedEquivalent = textEquivalent(step) && (task.action === "compose" || (task.action === "sketch" && !work.strokes.length))
    && (work.description || Object.values(work.fields).some(Boolean));
  const responseMode: AnswerRequest["inputMode"] = symbolAccess ? selectedMode
    : usesSymbols ? "aac" : typedEquivalent && (selectedMode !== "aac" || work.aacSymbols !== undefined) ? "type" : selectedMode;
  const inputModes = studioModes(step.activity ? modes : undefined);
  const grouped = isGroupedBoard(task);
  const unsupported = (!studio && !grouped) || task.action === "model" || (!grouped && (task.action === "board" || (task.action === "sketch" && task.options.length > 0 && inputModes?.includes("manipulate"))) && !(task.board?.cols === 6 && task.board.rows === 4));
  const incomplete = grouped ? Object.keys(groupedAssignment(work.cells)).length < task.options.length
    : task.action === "order" && equivalent?.form === "choose_per_item" &&
      !task.options.every((option) => work.ordered.includes(option.id));
  const remoteRevision = Math.max(initialRevision, props.savedStudio?.revision ?? 0);
  const makeDraft = React.useCallback((response: StudioResponse, inputMode: AnswerRequest["inputMode"]) => ({
    stepId: step.id,
    binding: { planVersion },
    draft: {},
    studio: { contract: "aivo.studio-response.v1" as const, taskId: task.taskId, version: task.version, response, inputMode },
  }), [step.id, planVersion, task.taskId, task.version]);
  const draftFor = React.useCallback((next: Work) => unsupported || !hasWork(task.action, next) ? null
    : makeDraft(toResponse(task, next, responseMode), responseMode), [makeDraft, responseMode, task, unsupported]);
  const draft = React.useMemo(() => draftFor(work), [draftFor, work]);
  const signature = draft && JSON.stringify(draft);
  const storedMode = props.work?.responseMode ?? responseMode;
  const storedSignatureFor = React.useCallback((response: StudioResponse | null) => {
    if (!response || unsupported) return null;
    const restored = workFromResponse(response);
    return hasWork(task.action, restored) ? JSON.stringify(makeDraft(toResponse(task, restored, storedMode), storedMode)) : null;
  }, [makeDraft, storedMode, task, unsupported]);
  const storedSignature = React.useMemo(() => storedSignatureFor(resumed), [resumed, storedSignatureFor]);
  // A transfer starts empty, but a later conflict can still have a current draft for this exact task.
  const recoveryResponse = props.conflict ? null : props.savedStudio
    ? (props.savedStudio.revision === remoteRevision ? matchingStudio : null) : resumed;
  const accepted = React.useRef({ revision: remoteRevision, signature: storedSignature });
  const latestSignature = React.useRef(signature);
  React.useLayoutEffect(() => { latestSignature.current = signature; }, [signature]);
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve());
  const conflictRef = React.useRef(false);
  const edited = React.useRef(false);
  const mounted = React.useRef(true);
  const answering = React.useRef(false);
  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const editWork = (next: Work) => {
    if (awaitingNext || answering.current) return;
    const nextDraft = draftFor(next);
    latestSignature.current = nextDraft && JSON.stringify(nextDraft);
    edited.current = latestSignature.current !== accepted.current.signature;
    setWork(next);
  };
  const adoptSaved = React.useCallback((response: StudioResponse | null) => {
    const savedWork = response ? workFromResponse(response) : emptyWork();
    accepted.current = { revision: remoteRevision, signature: storedSignatureFor(response) };
    edited.current = false;
    setWork(savedWork);
  }, [remoteRevision, storedSignatureFor]);
  React.useEffect(() => {
    // A refreshed competing draft must leave the learner's unsaved edit on screen.
    if (!props.freshTransfer && remoteRevision > accepted.current.revision && !edited.current && !conflictRef.current && latestSignature.current === accepted.current.signature) adoptSaved(resumed);
  }, [adoptSaved, props.freshTransfer, remoteRevision, resumed]);
  const persist = React.useCallback((request: NonNullable<typeof draft>) => {
    const requestSignature = JSON.stringify(request);
    const pending = saveQueue.current.then(async () => {
      if (!mounted.current) return { kind: "local_only" } as const;
      if (conflictRef.current) return { kind: "conflict" } as const;
      if (accepted.current.signature === requestSignature) return { kind: "saved", revision: accepted.current.revision } as const;
      const result = await saveDraft({ ...request, baseRevision: accepted.current.revision });
      if (result.kind === "saved") {
        accepted.current = { signature: requestSignature, revision: result.revision };
        if (latestSignature.current === requestSignature) edited.current = false;
      } else if (result.kind === "conflict" && mounted.current) {
        conflictRef.current = true;
        setDraftConflict(true);
      }
      return result;
    }).catch(() => ({ kind: "local_only" } as const));
    saveQueue.current = pending.then(() => {});
    return pending;
  }, [saveDraft]);
  React.useEffect(() => {
    if (!draft || awaitingNext || draftConflict || answering.current) return;
    const timer = setTimeout(() => { void persist(draft); }, 350);
    return () => clearTimeout(timer);
  }, [awaitingNext, draft, draftConflict, persist]);
  const send = async () => {
    if (busyRef.current || !draft || awaitingNext || incomplete || conflictRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const saved = await persist(draft);
      if (saved.kind !== "saved" || !mounted.current || latestSignature.current !== signature) return;
      answering.current = true;
      await onAnswer({}, draft.studio.inputMode, { studio: { contract: draft.studio.contract, taskId: task.taskId, version: task.version, baseRevision: saved.revision, response: draft.studio.response } });
    } finally {
      answering.current = false;
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const chooseSaved = () => {
    if (!recoveryResponse || remoteRevision <= accepted.current.revision) return;
    adoptSaved(recoveryResponse);
    conflictRef.current = false;
    setDraftConflict(false);
  };
  const chooseLatest = () => {
    if (!recoveryResponse || remoteRevision <= accepted.current.revision) return;
    accepted.current = { revision: remoteRevision, signature: null };
    conflictRef.current = false;
    setDraftConflict(false);
    void send();
  };
  // The workspace's own controls are studio Actions: a Pressable a finger can
  // tap, registered with switch scanning through the provider below. A bare
  // ScanTarget around Text answered only scanning and screen readers, so on a
  // phone Send did nothing when tapped (mobile E2E run 47560151551 stalled on
  // a generated "mark" step for the whole walk).
  if (unsupported) return <StudioActionScanContext.Provider value={scanStudioAction}><View accessibilityRole="summary"><Text>{t("unsupported")}</Text>{resumed ? <Text>{t("savedWork")}</Text> : null}<Action testID="studio-exit" onPress={onExit}>{t("exit")}</Action></View></StudioActionScanContext.Provider>;
  return <StudioActionScanContext.Provider value={scanStudioAction}><View testID="generated-studio-workspace-native" style={{ gap: 12 }}>
    <Text>{task.prompt}</Text>
    {props.stepVisual ? <View testID="generated-step-stimulus">{props.stepVisual}</View> : null}
    {!props.stepVisual && grouped && task.stimulus.length > 0 ? (
      <View testID="studio-stimulus" style={{ gap: 6 }}>
        {task.stimulus.map((line, index) => <Text key={index}>{line}</Text>)}
      </View>
    ) : null}
    {textEquivalent(step) && equivalent?.prompt ? <Text>{equivalent.prompt}</Text> : null}
    {props.hostVerdict?.verdict.feedback ? <Text accessibilityLiveRegion="polite">{props.hostVerdict.verdict.feedback}</Text> : null}
    {step.activity?.responseBinding.scoring === "unscored" && task.hints?.length ? <View>{task.hints.map((hint, index) => <Text key={index}>{hint}</Text>)}</View> : null}
    {step.activity?.responseBinding.scoring !== "unscored" && (step.hintCount ?? 0) > 0 ? <Action testID="studio-hint" onPress={() => { void props.onStuck?.().then((support) => setChargedHint(support?.text ?? null)); }}>{t("getHint")}</Action> : null}
    {chargedHint ? <Text accessibilityLiveRegion="polite">{chargedHint}</Text> : null}
    {grouped
      ? <GroupedBoardNative task={task} work={work} onChange={editWork} disabled={busy || awaitingNext} />
      : <StudioWorkSurface studio={studio!} work={work} onChange={editWork} canObserve inputModes={inputModes as never} hideStimulus={Boolean(props.stepVisual)} />}
    {draftConflict ? <View>
      <Text>{t("draftConflict")}</Text>
      {recoveryResponse && remoteRevision > accepted.current.revision ? <>
        <Action testID="studio-use-saved" onPress={chooseSaved}>{t("useSaved")}</Action>
        <Action testID="studio-use-latest" onPress={chooseLatest}>{t("useMyLatest")}</Action>
      </> : null}
      <Action testID="studio-exit" onPress={onExit}>{t("exit")}</Action>
    </View> : null}
    {props.workReceipt?.status === "independent" ? <Text>{t("independent")}</Text> : null}
    {props.workReceipt?.status === "supported" ? <Text>{t("supported")}</Text> : null}
    {step.activity?.responseBinding.scoring === "unscored" ? <Text>{t("savedWork")}. {t("noScore")}</Text> : null}
    {props.hostVerdict ? <Action testID="studio-revise" onPress={() => setWork({ ...work })}>{t("revise")}</Action> : null}
    <Action testID="studio-send" primary label={t("send")} onPress={() => void send()} disabled={busy || awaitingNext || draftConflict || incomplete || !hasWork(task.action, work)}>{busy ? t("saving") : t("send")}</Action>
  </View></StudioActionScanContext.Provider>;
}

export function GeneratedActivityWorkspaceNative(props: GeneratedWorkspaceProps) {
  return <ActivityEditorNative key={JSON.stringify([props.step.id, props.planVersion, props.step.activity?.responseBinding.surfaceId])} {...props} />;
}

function ActivityEditorNative(props: GeneratedWorkspaceProps) {
  const t = useTranslations("generatedLessonWorkspace");
  const { step, planVersion, revision: initialRevision, work: savedWork, saveDraft, onAnswer, awaitingNext, onExit } = props;
  const activity = step.activity!;
  const binding = activity.responseBinding;
  const textForm = textEquivalent(step);
  // The non-Studio equivalent edits a description or a frame. It does not capture ink or audio.
  const modes = generatedModes(step).filter((item) => !textForm || ["type", "aac", "switch", "partner", "look"].includes(item));
  const defaultMode = modes.find((item) => item === props.responseMethod)
    ?? modes.find((item) => item === savedWork?.responseMode)
    ?? modes.find((item) => item === activity.accessibleEquivalent.preferredMode)
    ?? modes.find((item) => item === binding.preferredMode) ?? modes[0]!;
  const [choice, setChoice] = React.useState({ method: props.responseMethod, mode: defaultMode });
  const mode = choice.method === props.responseMethod && modes.includes(choice.mode) ? choice.mode : defaultMode;
  const setMode = (next: typeof mode) => setChoice({ method: props.responseMethod, mode: next });
  const [parts, setParts] = React.useState<LearnerWork["parts"]>(() => savedWork?.parts ?? responseStarter(step));
  const current = React.useRef(true);
  React.useLayoutEffect(() => {
    current.current = true;
    return () => { current.current = false; };
  }, []);
  const revisionRef = React.useRef(initialRevision);
  const savedSignature = React.useRef(savedWork ? JSON.stringify(savedWork) : "");
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve());
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const [draftConflict, setDraftConflict] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const controls = parts.length === 1 ? structuredResponse(step, parts[0]!) : null;
  const editableText = parts.some((part) => part.kind === "typed_step" || part.kind === "edit");
  const value: LearnerWork = {
    contractVersion: "learner-work/v1",
    disposition: "response",
    responseMode: mode,
    parts: parts.map((part) => part.kind === "selection" || part.kind === "placement" ? { ...part, surfaceId: binding.surfaceId } : part),
    stimulus: null,
  };
  const hasDraft = value.parts.some((part) => {
    if (part.kind === "typed_step" || part.kind === "edit") {
      const initial = activity.starter.parts.find((starter) => starter.id === part.id);
      return Boolean(part.text.trim()) && (!textForm || initial?.kind !== "typed_step" || initial.text.trim() !== part.text.trim());
    }
    if (!controls) return false;
    return part.kind === "selection" ? part.ids.length > 0 : part.kind === "placement" && part.operations.length > 0;
  });
  const hasResponse = controls ? !!controls.answer : hasDraft && editableText;
  const latestValue = React.useRef("");
  React.useLayoutEffect(() => { latestValue.current = JSON.stringify(value); });
  const persist = async (draft: LearnerWork) => {
    const signature = JSON.stringify(draft);
    let result: Awaited<ReturnType<LessonSessionActions["saveTaskDraft"]>> | undefined;
    const pending = saveQueue.current.then(async () => {
      if (!current.current) return;
      if (savedSignature.current === signature) {
        result = { kind: "saved", revision: revisionRef.current };
        return;
      }
      result = await saveDraft({ stepId: step.id, binding: { planVersion }, baseRevision: revisionRef.current, draft: {}, work: draft });
      if (result.kind === "saved") {
        revisionRef.current = result.revision;
        savedSignature.current = signature;
        setDraftConflict(false);
        setSaveFailed(false);
      } else if (result.kind === "conflict") setDraftConflict(true);
      else setSaveFailed(true);
    });
    saveQueue.current = pending.catch(() => {});
    await pending;
    return result ?? { kind: "local_only" };
  };
  React.useEffect(() => {
    if (!hasDraft || awaitingNext || draftConflict) return;
    const timer = setTimeout(() => { if (!busyRef.current) void persist(value); }, 350);
    return () => clearTimeout(timer);
  }, [awaitingNext, draftConflict, mode, parts]);
  const submit = async (skip = false) => {
    if (busyRef.current || awaitingNext || draftConflict || (!skip && !hasResponse)) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const submitted = skip ? { ...value, disposition: "skipped" as const, parts: [] } : value;
      const saved = await persist(submitted);
      if (saved.kind !== "saved" || !current.current || latestValue.current !== JSON.stringify(value)) return;
      await onAnswer(skip ? {} : controls?.answer ?? {}, mode, {
        work: { binding: { planVersion }, baseRevision: saved.revision, value: submitted },
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const useSaved = () => {
    setParts(savedWork?.parts ?? responseStarter(step));
    setMode(modes.find((item) => item === savedWork?.responseMode) ?? defaultMode);
    revisionRef.current = props.revision;
    savedSignature.current = savedWork ? JSON.stringify(savedWork) : "";
    setDraftConflict(false);
  };
  const useLatest = async () => {
    revisionRef.current = props.revision;
    setDraftConflict(false);
    await persist(value);
  };
  // Same rule as the studio workspace above: every control is a studio Action
  // a finger can tap, registered with switch scanning through the provider.
  return <StudioActionScanContext.Provider value={scanStudioAction}><View testID="generated-activity-workspace-native" style={{ gap: 10 }}>
    <Text>{step.prompt}</Text>
    {props.stepVisual ? <View testID="generated-step-stimulus">{props.stepVisual}</View> : null}
    {activity.accessibleEquivalent.modes.includes(mode) && activity.accessibleEquivalent.prompt ? <Text>{activity.accessibleEquivalent.prompt}</Text> : null}
    {modes.length > 1 ? <View accessibilityRole="radiogroup" accessibilityLabel={t("responseModes")} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {modes.map((item) => <Action key={item} testID={`activity-mode-${item}`} selected={mode === item} onPress={() => setMode(item)}>{t(`mode.${item}`)}</Action>)}
    </View> : null}
    {controls ? (
      parts[0]?.kind === "placement"
        ? (
          <V2PlacementCarrierAdapter
            step={step}
            part={parts[0]}
            disabled={busy || awaitingNext}
            onChange={(part) => setParts([part])}
            fallback={
              <GeneratedPicks
                groups={controls.groups}
                disabled={busy || awaitingNext}
                onChange={(part) => setParts([part])}
              />
            }
          />
        )
        : (
          <GeneratedPicks
            groups={controls.groups}
            disabled={busy || awaitingNext}
            onChange={(part) => setParts([part])}
          />
        )
    ) : parts.map((part) => {
      if (part.kind !== "typed_step" && part.kind !== "edit") {
        return <View key={part.id} accessibilityRole="summary"><Text>{t("starterUnsupported")}</Text><Text>{JSON.stringify(part)}</Text></View>;
      }
      const change = (text: string) => setParts((previous) => previous.map((item) => item.id === part.id ? { ...part, text } : item));
      const limit = activity.task?.maxResponseChars || (part.kind === "typed_step" ? 2000 : 4000);
      if (textForm && mode !== "type") {
        return <GeneratedSymbolAnswer key={part.id} label={t("yourWork")} value={part.text} limit={limit} onChange={change} />;
      }
      return <TextInput key={part.id} accessibilityLabel={t("yourWork")} multiline maxLength={limit}
        value={part.text} onChangeText={change} editable={!awaitingNext && !busy} />;
    })}
    {!controls && !editableText && !binding.skip ? <View accessibilityRole="summary"><Text>{t("starterUnsupported")}</Text><Action testID="activity-unsupported-exit" onPress={onExit}>{t("exit")}</Action></View> : null}
    {draftConflict ? <View accessibilityRole="alert">
      <Text>{t("draftConflict")}</Text>
      <Action testID="activity-use-latest" onPress={useLatest}>{t("useMyLatest")}</Action>
      <Action testID="activity-use-saved" onPress={useSaved}>{t("useSaved")}</Action>
    </View> : null}
    {saveFailed ? <Text accessibilityLiveRegion="polite">{t("saveFailed")}</Text> : null}
    {binding.scoring === "unscored" ? <Text>{t("savedWork")}. {t("noScore")}</Text> : null}
    <Action testID="activity-send" primary label={t("send")} onPress={() => void submit()} disabled={busy || awaitingNext || draftConflict || !hasResponse}>{busy ? t("saving") : t("send")}</Action>
    {binding.skip ? <Action testID="activity-skip" onPress={() => void submit(true)} disabled={busy || awaitingNext}>{t("skip")}</Action> : null}
    <Action testID="activity-exit" onPress={onExit}>{t("exit")}</Action>
  </View></StudioActionScanContext.Provider>;
}
