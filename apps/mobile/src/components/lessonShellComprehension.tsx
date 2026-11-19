/**
 * task-support@v1 surfaces — native parity with web
 * components/learner/lesson-shell/domain/comprehension.tsx. Same contract
 * (@aivo/lesson-shell schemas via apps/web/src/lib/comprehension-language),
 * same copy (domain.cl.*), same server routes through the shared
 * useLessonSession hook. Every control is a Pressable/TextInput, so tap,
 * switch access and hardware keyboards all reach it; nothing is drag-only
 * and nothing grades client-side.
 */
import * as React from "react";
import { View, Pressable, StyleSheet, AccessibilityInfo } from "react-native";
import type {
  SentencePayload,
  SentenceToken,
  SupportDescriptor,
  TaskDraftRecord,
  TaskEvidenceReceipt,
  TaskUnderstanding,
  TensePayload,
  WordProblemPayload,
} from "@aivo/lesson-shell/client";
import type { DomainTaskCtx } from "./lessonShellDomain";
import { ChoiceTiles, DomainText as Text, DomainTextArea, DomainTextField, DomainTextInput as TextInput, useDomainRegister } from "./lessonShellDomainKit";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { C as TC } from "@mobile/theme";
import {
  bindingOf,
  parseSentenceStep,
  parseTenseStep,
  parseWordProblemStep,
  promptPieces,
  readAloudPermitted,
  type TaskRef,
  type TaskStep,
} from "@/lib/comprehension-language/contract";
import {
  composerDraft,
  composerReducer,
  composerResponse,
  initialComposer,
  isComposerEmpty,
  type ComposerAction,
  type ComposerDraft,
  type ComposerState,
} from "@/lib/comprehension-language/composer";
import { classifyTaskOutcome, learnerDimensions, type TaskOutcome } from "@/lib/comprehension-language/receipt";
import { clearDraft, loadDraft, memoryDraftStore, saveLocalDraft } from "@/lib/comprehension-language/drafts";
import {
  BAR_FIELDS,
  BAR_KINDS,
  emptyBar,
  getBarField,
  num,
  setBarField,
  toggle,
  typedMethod,
  type Bar,
  type RepresentationKind,
  type WpWork,
} from "@/lib/comprehension-language/wordProblem";

type T = (k: string, v?: Record<string, string | number>) => string;
type Props = DomainTaskCtx & { t: T };

/** App-lifetime local copy: bridges a remount/offline gap. The server's
 *  task-draft record is the cross-device truth and always wins. */
const drafts = memoryDraftStore();

const KNOWN_DIMENSIONS = new Set([
  "question", "quantities", "relationship", "strategy", "calculation", "interpretation",
  "meaning", "completeness", "agreement", "morphology", "connective", "punctuation", "spelling", "time_meaning", "verb_form", "consistency",
]);
const STATUS_ICON: Record<string, string> = { demonstrated: "✓", not_demonstrated: "↻", uncertain: "?" };

function Btn({ label, onPress, disabled, testID, primary, selected, a11yLabel, role }: {
  label: string; onPress: () => void; disabled?: boolean; testID?: string; primary?: boolean; selected?: boolean; a11yLabel?: string; role?: "button" | "radio" | "checkbox";
}) {
  const r = role ?? "button";
  const register = useDomainRegister();
  const target = NATIVE_TOKENS.register[register].target;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={r}
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled), ...(r !== "button" ? { checked: Boolean(selected) } : {}) }}
      disabled={disabled}
      onPress={onPress}
      style={[{ minHeight: target, minWidth: target }, primary ? s.btn : selected ? s.chipOn : s.chip, disabled && s.dim]}
    >
      <Text style={primary ? s.btnTxt : selected ? s.chipOnTxt : s.chipTxt}>
        {r === "checkbox" ? (selected ? "☑ " : "☐ ") : ""}
        {label}
      </Text>
    </Pressable>
  );
}

function ContentUnavailable({ t }: { t: T }) {
  return (
    <View testID="cl-content-unavailable" accessibilityLiveRegion="polite" style={s.card}>
      <Text style={s.body}>{t("domain.cl.contentUnavailable")}</Text>
    </View>
  );
}

type DraftState = "idle" | "saved" | "local" | "conflict";

function useTaskDraft<D extends Record<string, unknown>>(ctx: DomainTaskCtx, ref: TaskRef) {
  const pv = ctx.task?.planVersion ?? null;
  const [loaded] = React.useState(() => loadDraft(drafts, ref, pv, ctx.task?.resume?.drafts?.[ref.stepId]));
  const revision = React.useRef(loaded?.revision ?? 0);
  const [state, setState] = React.useState<DraftState>("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDraft = ctx.task?.saveDraft;
  const save = React.useCallback(
    (draft: D, stage: TaskDraftRecord["stage"] = null) => {
      saveLocalDraft(drafts, ref, pv, { draft, stage, revision: revision.current });
      const binding = bindingOf(ref, pv);
      if (!binding || !saveDraft) {
        setState("local");
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void saveDraft({ stepId: ref.stepId, binding, baseRevision: revision.current, stage, draft }).then((r) => {
          if (r.kind === "saved") {
            revision.current = r.revision;
            setState("saved");
          } else setState(r.kind === "conflict" ? "conflict" : "local");
        });
      }, 800);
    },
    [ref, pv, saveDraft],
  );
  React.useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const clear = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    clearDraft(drafts, ref, pv);
  }, [ref, pv]);
  return { initial: (loaded?.draft ?? null) as D | null, initialStage: loaded?.stage ?? null, state, save, clear };
}

function DraftNote({ state, t }: { state: DraftState; t: T }) {
  if (state === "idle") return null;
  return (
    <Text testID={`cl-draft-${state}`} accessibilityLiveRegion="polite" style={s.note}>
      {t(`domain.cl.ts.draft.${state}`)}
    </Text>
  );
}

function useTaskSubmit(ctx: DomainTaskCtx, ref: TaskRef, onSent?: () => void) {
  const [busy, setBusy] = React.useState(false);
  const [outcome, setOutcome] = React.useState<TaskOutcome | null>(null);
  const inflight = React.useRef(false);
  const last = React.useRef<unknown>(null);
  const planVersion = ctx.task?.planVersion ?? null;
  const { onRespond } = ctx;
  const submit = React.useCallback(
    async (value: unknown) => {
      if (inflight.current) return;
      inflight.current = true;
      setBusy(true);
      last.current = value;
      const binding = bindingOf(ref, planVersion);
      try {
        const r = await onRespond(value, binding ? { taskBinding: binding } : undefined);
        const o = classifyTaskOutcome(r, ref);
        setOutcome(o);
        if (o.kind === "receipt" || o.kind === "recorded") onSent?.();
      } catch {
        setOutcome({ kind: "error" });
      } finally {
        inflight.current = false;
        setBusy(false);
      }
    },
    [onRespond, ref, planVersion, onSent],
  );
  const retry = React.useCallback(() => {
    if (last.current != null) void submit(last.current);
  }, [submit]);
  return { busy, outcome, submit, retry };
}

function ReceiptView({ receipt, feedback, t }: { receipt: TaskEvidenceReceipt; feedback: string | null; t: T }) {
  const headline = receipt.clarification
    ? t(`domain.cl.ts.clarification.${receipt.clarification.reason}`)
    : t(`domain.cl.ts.result.${receipt.result}`);
  return (
    <View testID={`cl-receipt-${receipt.result}`} accessibilityLiveRegion="polite" style={s.receipt}>
      <Text style={s.prompt}>{headline}</Text>
      {feedback ? <Text style={s.body}>{feedback}</Text> : null}
      {learnerDimensions(receipt).map((d) => (
        <Text key={d.dimension} style={s.body} testID={`cl-dim-${d.dimension}`}>
          {STATUS_ICON[d.status] ?? "·"}{" "}
          {KNOWN_DIMENSIONS.has(d.dimension) ? t(`domain.cl.ts.dimension.${d.dimension}`) : t("domain.cl.dimension.other")}
          {": "}
          {t(`domain.cl.ts.status.${d.status}`)}
          {d.independence !== "independent" ? ` · ${t("domain.cl.ts.withHelp")}` : ""}
        </Text>
      ))}
    </View>
  );
}

export function TaskOutcomeView({ busy, outcome, onRetry, t }: { busy: boolean; outcome: TaskOutcome | null; onRetry: () => void; t: T }) {
  if (busy) return <Text testID="cl-outcome-submitting" accessibilityLiveRegion="polite" style={s.note}>{t("domain.cl.state.submitting")}</Text>;
  if (!outcome) return null;
  if (outcome.kind === "receipt") return <ReceiptView receipt={outcome.receipt} feedback={outcome.feedback} t={t} />;
  const key =
    outcome.kind === "not_sent" ? "domain.cl.state.notSent"
      : outcome.kind === "pending_sync" ? "domain.cl.state.pendingSync"
        : outcome.kind === "stale_binding" ? "domain.cl.ts.stale"
          : outcome.kind === "recorded" ? "domain.cl.ts.recordedNoReceipt"
            : "domain.cl.state.retriable";
  return (
    <View testID={`cl-outcome-${outcome.kind}`} accessibilityLiveRegion="polite" style={s.row}>
      <Text style={s.body}>{t(key)}</Text>
      {outcome.kind === "error" ? <Btn testID="cl-retry" label={t("domain.cl.retry")} onPress={onRetry} /> : null}
    </View>
  );
}

function PromptText({ text, understanding, testID }: { text: string; understanding: TaskUnderstanding | null; testID?: string }) {
  return (
    <Text style={s.problem} testID={testID}>
      {promptPieces(text, understanding).map((p, i) => (
        <Text key={i} style={p.demand ? s.mark : p.question ? s.strong : undefined}>
          {p.text}
        </Text>
      ))}
    </Text>
  );
}

const isReadSupport = (x: SupportDescriptor) => x.category === "read_aloud" || x.category === "repeat";

export function TaskSupports({ ctx, taskRef, supports, readText, lang, t }: {
  ctx: DomainTaskCtx; taskRef: TaskRef; supports: readonly SupportDescriptor[]; readText: string; lang: string | null; t: T;
}) {
  const [served, setServed] = React.useState<Array<{ id: string; text: string }>>([]);
  const [pending, setPending] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const allowRead = readAloudPermitted(ctx.step) && !!ctx.readAloud;
  const list = supports.filter((x) => (isReadSupport(x) ? allowRead : true));
  if (!list.length) return null;
  const ask = async (x: SupportDescriptor) => {
    const binding = bindingOf(taskRef, ctx.task?.planVersion ?? null);
    const request = ctx.task?.requestSupport;
    setNote(null);
    let outcome: Awaited<ReturnType<NonNullable<typeof request>>> | null = null;
    if (binding && request) {
      setPending(x.id);
      outcome = await request({ stepId: taskRef.stepId, supportId: x.id, binding });
      setPending(null);
    }
    if (isReadSupport(x)) {
      ctx.readAloud?.(readText, { ...(lang ? { lang } : {}), scope: "stimulus" });
      return;
    }
    if (!outcome || outcome.kind !== "served") {
      setNote(t(outcome?.kind === "stale" ? "domain.cl.ts.stale" : "domain.cl.supports.unavailable"));
      return;
    }
    const content = outcome.served.support.content;
    if (content) setServed((m) => (m.some((y) => y.id === x.id) ? m : [...m, { id: x.id, text: content }]));
  };
  return (
    <View testID="cl-supports" accessibilityLabel={t("domain.cl.supports.aria")} style={s.card}>
      <View style={s.row}>
        {list.map((x) => (
          <Btn key={x.id} testID={`cl-support-${x.id}`} label={x.label} disabled={pending === x.id} onPress={() => void ask(x)} />
        ))}
      </View>
      {served.map((x) => (
        <Text key={x.id} testID={`cl-support-served-${x.id}`} style={s.support}>{x.text}</Text>
      ))}
      {note ? <Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text> : null}
      <Text style={s.note}>{t("domain.cl.supports.noted")}</Text>
    </View>
  );
}

function Choices({ legend, options, value, onChange, testID }: {
  legend: string; options: ReadonlyArray<{ id: string; text: string }>; value: string | undefined; onChange: (id: string) => void; testID: string;
}) {
  return (
    <View testID={testID}>
      <ChoiceTiles
        legend={legend}
        options={options.map((option) => ({ value: option.id, label: option.text }))}
        value={value ?? ""}
        testIDPrefix={testID}
        onChange={(next) => onChange(typeof next === "string" ? next : next[0] ?? "")}
      />
    </View>
  );
}

function Field({ label, value, onChange, numeric, multiline, editable, testID }: {
  label: string; value: string; onChange: (v: string) => void; numeric?: boolean; multiline?: boolean; editable?: boolean; testID?: string;
}) {
  const props = {
    testID,
    label,
    accessibilityLabel: label,
    value,
    onChangeText: onChange,
    keyboardType: numeric ? "decimal-pad" as const : "default" as const,
    editable: editable ?? true,
    style: [s.input, multiline && s.ta, editable === false && s.dim],
  };
  return multiline ? <DomainTextArea {...props} /> : <DomainTextField {...props} />;
}

/* ---------------- NOVA-WP@v1 ---------------- */

export function WordProblemSurface(props: Props) {
  const task = React.useMemo(() => parseWordProblemStep(props.step), [props.step]);
  if (!task) return <ContentUnavailable t={props.t} />;
  return <WordProblemWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={props} t={props.t} task={task} />;
}

function WordProblemWorkspace({ ctx, t, task }: { ctx: DomainTaskCtx; t: T; task: TaskStep<WordProblemPayload> }) {
  const p = task.payload;
  const stages = p.stages;
  const id = task.ref.stepId;
  const draft = useTaskDraft<{ response: WpWork }>(ctx, task.ref);
  const start = draft.initialStage ?? task.binding?.entryStage ?? stages[0];
  const [stage, setStage] = React.useState(() => Math.max(0, stages.indexOf(start as (typeof stages)[number])));
  const [work, setWork] = React.useState<WpWork>(() => draft.initial?.response ?? {});
  const { busy, outcome, submit, retry } = useTaskSubmit(ctx, task.ref, draft.clear);
  const current = stages[stage]!;
  const last = stage === stages.length - 1;
  const units = p.units ?? [];

  React.useEffect(() => {
    const next = outcome?.kind === "receipt" ? outcome.receipt.nextStage : null;
    if (next && stages.includes(next)) setStage(stages.indexOf(next));
  }, [outcome, stages]);

  const update = (patch: WpWork) => {
    const n = { ...work, ...patch };
    setWork(n);
    draft.save({ response: n }, current);
  };
  const go = (i: number) => {
    setStage(i);
    draft.save({ response: work }, stages[i] ?? null);
    AccessibilityInfo.announceForAccessibility?.(t(`domain.cl.ts.wp.stage.${stages[i]}`));
  };
  const understanding = p.problem.text === ctx.step.prompt ? task.understanding : null;
  const setFacts = (f: NonNullable<WpWork["facts"]>) => update({ facts: { ...work.facts, ...f } });
  const unitPicker = (value: string | null | undefined, onChange: (u: string | null) => void, testID: string) =>
    units.length ? (
      <Choices
        legend={t("domain.cl.wp.unit")}
        testID={testID}
        options={units.map((u) => ({ id: u, text: u }))}
        value={value ?? undefined}
        onChange={(u) => onChange(u === value ? null : u)}
      />
    ) : null;

  let body: React.ReactNode = null;
  if (current === "understand") {
    body = (
      <>
        {p.questionChoices?.length ? (
          <Choices legend={t("domain.cl.wp.prompt.understand")} testID="cl-wp-question" options={p.questionChoices} value={work.understand?.choiceId}
            onChange={(c) => update({ understand: { ...work.understand, choiceId: c } })} />
        ) : null}
        <Text style={s.label}>{t("domain.cl.wp.questionPart")}</Text>
        <View style={s.col}>
          {p.problem.segments.map((seg) => (
            <Btn key={seg.id} testID={`cl-wp-seg-${seg.id}`} role="checkbox" selected={(work.understand?.segmentIds ?? []).includes(seg.id)} label={seg.text}
              onPress={() => update({ understand: { ...work.understand, segmentIds: toggle(work.understand?.segmentIds, seg.id) } })} />
          ))}
        </View>
      </>
    );
  } else if (current === "facts") {
    body = (
      <>
        <Text style={s.label}>{t("domain.cl.ts.wp.factsPrompt")}</Text>
        {p.problem.segments.map((seg) => {
          const q = (work.facts?.quantities ?? []).find((x) => x.segmentId === seg.id);
          const setQ = (value: number | null, unit: string | null | undefined) => {
            const rest = (work.facts?.quantities ?? []).filter((x) => x.segmentId !== seg.id);
            setFacts({ quantities: value == null ? rest : [...rest, { segmentId: seg.id, value, ...(unit ? { unit } : {}) }] });
          };
          return (
            <View key={seg.id} style={s.original}>
              <Text style={s.body}>{seg.text}</Text>
              <Field testID={`cl-wp-qty-${seg.id}`} label={t("domain.cl.ts.wp.number")} numeric value={q?.value != null ? String(q.value) : ""} onChange={(v) => setQ(num(v), q?.unit)} />
              {unitPicker(q?.unit, (u) => setQ(q?.value ?? null, u), `cl-wp-qty-unit-${seg.id}`)}
              <Btn testID={`cl-wp-irrelevant-${seg.id}`} role="checkbox" selected={(work.facts?.irrelevantSegmentIds ?? []).includes(seg.id)} label={t("domain.cl.ts.wp.notNeeded")}
                onPress={() => setFacts({ irrelevantSegmentIds: toggle(work.facts?.irrelevantSegmentIds, seg.id) })} />
            </View>
          );
        })}
        {p.allowNotEnoughInfo ? (
          <Btn testID="cl-wp-missing" role="checkbox" selected={!!work.facts?.missingInfo} label={t("domain.cl.wp.notEnoughInfo")} onPress={() => setFacts({ missingInfo: !work.facts?.missingInfo })} />
        ) : null}
      </>
    );
  } else if (current === "represent") {
    const rep = work.represent;
    body = (
      <>
        <Choices legend={t("domain.cl.ts.wp.representPrompt")} testID="cl-wp-rep" options={p.representations.map((r) => ({ id: r, text: t(`domain.cl.ts.wp.rep.${r}`) }))}
          value={rep?.kind} onChange={(k) => update({ represent: { kind: k as RepresentationKind } })} />
        {rep?.kind === "equation" ? (
          <Field testID="cl-wp-equations" multiline label={t("domain.cl.ts.wp.equations")} value={(rep.equations ?? []).join("\n")}
            onChange={(v) => update({ represent: { ...rep, equations: v.split("\n").filter((l) => l.trim()).slice(0, 4) } })} />
        ) : rep?.kind === "bar_model" ? (
          <>
            <Choices legend={t("domain.cl.ts.wp.barKind")} testID="cl-wp-bar" options={BAR_KINDS.map((k) => ({ id: k, text: t(`domain.cl.ts.wp.bar.${k}`) }))}
              value={rep.bar?.kind} onChange={(k) => update({ represent: { ...rep, bar: emptyBar(k as Bar["kind"]) } })} />
            {rep.bar
              ? BAR_FIELDS[rep.bar.kind].map(({ field: f, key: fk }) => (
                  <Field key={f} testID={`cl-wp-bar-${f}`} numeric label={t(`domain.cl.ts.wp.barField.${fk}`)}
                    value={getBarField(rep.bar!, f) != null ? String(getBarField(rep.bar!, f)) : ""}
                    onChange={(v) => update({ represent: { ...rep, bar: setBarField(rep.bar!, f, num(v)) } })} />
                ))
              : null}
          </>
        ) : rep ? (
          <Text style={s.note}>{t("domain.cl.ts.wp.repOwn")}</Text>
        ) : null}
      </>
    );
  } else if (current === "strategy") {
    body = p.strategyChoices?.length ? (
      <Choices legend={t("domain.cl.wp.strategy")} testID="cl-wp-strategy" options={p.strategyChoices} value={work.strategy?.choiceId} onChange={(c) => update({ strategy: { choiceId: c } })} />
    ) : null;
  } else if (current === "solve") {
    const sv = work.solve ?? {};
    body = (
      <>
        <Field testID="cl-wp-answer" numeric editable={!sv.notEnoughInfo} label={t("domain.cl.wp.answer")} value={sv.value != null ? String(sv.value) : ""}
          onChange={(v) => update({ solve: { ...sv, value: num(v) } })} />
        {unitPicker(sv.unit, (u) => update({ solve: { ...sv, unit: u } }), "cl-wp-unit")}
        {p.allowNotEnoughInfo ? (
          <Btn testID="cl-wp-not-enough" role="checkbox" selected={!!sv.notEnoughInfo} label={t("domain.cl.wp.notEnoughInfo")}
            onPress={() => update({ solve: { ...sv, notEnoughInfo: !sv.notEnoughInfo, ...(!sv.notEnoughInfo ? { value: null } : {}) } })} />
        ) : null}
      </>
    );
  } else if (current === "check") {
    const c = work.check ?? {};
    body = (
      <>
        {p.checkChoices?.length ? (
          <Choices legend={t("domain.cl.wp.prompt.check")} testID="cl-wp-check" options={p.checkChoices} value={c.choiceId} onChange={(x) => update({ check: { ...c, choiceId: x } })} />
        ) : null}
        <Field testID="cl-wp-explain" multiline label={t("domain.cl.wp.explain")} value={c.explanation?.text ?? ""}
          onChange={(text) => {
            const { explanation: _drop, ...rest } = c;
            update({ check: text.trim() ? { ...rest, explanation: { text } } : rest });
          }} />
      </>
    );
  }

  return (
    <View testID="cl-word-problem" style={s.card}>
      <View style={s.original}>
        <Text style={s.label}>{t("domain.cl.wp.original")}</Text>
        <PromptText testID="cl-wp-original" text={p.problem.text} understanding={understanding} />
      </View>
      <TaskSupports ctx={ctx} taskRef={task.ref} supports={p.supports} readText={p.problem.text} lang={p.language.instruction} t={t} />
      <View accessibilityLabel={t("domain.cl.wp.stagesAria")} style={s.row}>
        {stages.map((st, i) => (
          <Btn key={st} testID={`cl-wp-stage-${st}`} selected={i === stage} label={`${i + 1}. ${t(`domain.cl.ts.wp.stage.${st}`)}`} onPress={() => go(i)} />
        ))}
      </View>
      <Text accessibilityRole="header" style={s.prompt}>{t(`domain.cl.ts.wp.stage.${current}`)}</Text>
      {body}
      <View style={s.row}>
        {stage > 0 ? <Btn testID="cl-wp-back" label={t("domain.cl.ts.back")} onPress={() => go(stage - 1)} /> : null}
        {last ? (
          <Btn testID={`cl-wp-send-${id}`} primary disabled={busy} label={t("domain.cl.check")}
            onPress={() => void submit({ ...work, method: typedMethod(work), presentationId: "original" })} />
        ) : (
          <Btn testID="cl-wp-next" primary label={t("domain.cl.ts.next")} onPress={() => go(stage + 1)} />
        )}
      </View>
      <DraftNote state={draft.state} t={t} />
      <TaskOutcomeView busy={busy} outcome={outcome} onRetry={retry} t={t} />
    </View>
  );
}

/* ---------------- LANG-SENT@v1 / LANG-TENSE@v1 ---------------- */

export function ComposerEditor({ state, dispatch, bank, canTokens, canText, t }: {
  state: ComposerState; dispatch: React.Dispatch<ComposerAction>; bank: readonly SentenceToken[]; canTokens: boolean; canText: boolean; t: T;
}) {
  const placed = new Set(state.tokens.map((x) => x.instanceId));
  const typed = state.method === "text" || !canTokens;
  const total = state.tokens.length;
  const say = (msg: string) => AccessibilityInfo.announceForAccessibility?.(msg);
  return (
    <View>
      {canTokens && canText ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("domain.cl.composer.methodAria")} style={s.row}>
          <Btn testID="cl-composer-chips" role="radio" selected={!typed} label={t("domain.cl.composer.method.chips")} onPress={() => dispatch({ type: "setMethod", method: "tokens" })} />
          <Btn testID="cl-composer-typed" role="radio" selected={typed} label={t("domain.cl.composer.method.typed")} onPress={() => dispatch({ type: "setMethod", method: "text" })} />
        </View>
      ) : null}
      {typed ? (
        <Field testID="cl-composer-text" multiline label={t("domain.cl.composer.yourSentence")} value={state.text} onChange={(text) => dispatch({ type: "setText", text })} />
      ) : (
        <>
          <Text style={s.label}>{t("domain.cl.composer.yourSentence")}</Text>
          <View testID="cl-composer-line" accessibilityLabel={t("domain.cl.composer.yourSentence")} style={s.line}>
            {total === 0 ? <Text style={s.note}>{t("domain.cl.composer.empty")}</Text> : null}
            {state.tokens.map((tok, i) => (
              <View key={tok.instanceId} style={s.row} accessibilityLabel={t("domain.cl.composer.tokenAria", { word: tok.text, n: i + 1, total })}>
                <Text style={s.pillOn}>{tok.text}</Text>
                <Btn testID={`cl-composer-earlier-${tok.instanceId}`} disabled={i === 0} label={t("domain.cl.composer.earlier")}
                  onPress={() => { dispatch({ type: "move", instanceId: tok.instanceId, to: i - 1 }); say(t("domain.cl.composer.moved", { word: tok.text, n: i, total })); }} />
                <Btn testID={`cl-composer-later-${tok.instanceId}`} disabled={i === total - 1} label={t("domain.cl.composer.later")}
                  onPress={() => { dispatch({ type: "move", instanceId: tok.instanceId, to: i + 1 }); say(t("domain.cl.composer.moved", { word: tok.text, n: i + 2, total })); }} />
                <Btn testID={`cl-composer-remove-${tok.instanceId}`} label={t("domain.cl.remove")} onPress={() => dispatch({ type: "remove", instanceId: tok.instanceId })} />
              </View>
            ))}
          </View>
          <View testID="cl-composer-bank" accessibilityLabel={t("domain.cl.composer.bank")} style={s.row}>
            {bank.map((b) => (
              <Btn key={b.id} testID={`cl-bank-${b.id}`} disabled={placed.has(b.id)} label={b.text}
                onPress={() => { dispatch({ type: "add", token: b }); say(t("domain.cl.composer.added", { word: b.text, n: total + 1 })); }} />
            ))}
          </View>
        </>
      )}
      <View style={s.row}>
        <Btn testID="cl-composer-undo" disabled={state.history.length === 0} label={t("domain.cl.composer.undo")} onPress={() => dispatch({ type: "undo" })} />
        <Btn testID="cl-composer-clear" label={t("domain.cl.composer.clear")} onPress={() => dispatch({ type: "clear" })} />
      </View>
    </View>
  );
}

type LangDraft = { composer?: ComposerDraft; choiceId?: string; connectiveId?: string; slots?: Record<string, string> };

export function SentenceBuilderSurface(props: Props) {
  const task = React.useMemo(() => parseSentenceStep(props.step), [props.step]);
  if (!task) return <ContentUnavailable t={props.t} />;
  return <LanguageWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={props} t={props.t} task={task} />;
}

export function TenseTimeSurface(props: Props) {
  const task = React.useMemo(() => parseTenseStep(props.step), [props.step]);
  if (!task) return <ContentUnavailable t={props.t} />;
  return <LanguageWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={props} t={props.t} task={task} />;
}

function LanguageWorkspace({ ctx, t, task }: { ctx: DomainTaskCtx; t: T; task: TaskStep<SentencePayload | TensePayload> }) {
  const p = task.payload;
  const tense = p.family === "tense" ? p : null;
  const bank = p.tokens ?? [];
  const methods = p.responseMethods;
  const draft = useTaskDraft<LangDraft>(ctx, task.ref);
  const init = draft.initial;
  const [composer, dispatch] = React.useReducer(composerReducer, undefined, () => initialComposer(init?.composer ?? null, bank));
  const [choiceId, setChoiceId] = React.useState<string | undefined>(init?.choiceId);
  const [connectiveId, setConnectiveId] = React.useState<string | undefined>(init?.connectiveId);
  const [slots, setSlots] = React.useState<Record<string, string>>(init?.slots ?? {});
  const { busy, outcome, submit, retry } = useTaskSubmit(ctx, task.ref, draft.clear);
  const first = React.useRef(true);
  const { save } = draft;
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    save({ composer: composerDraft(composer), ...(choiceId ? { choiceId } : {}), ...(connectiveId ? { connectiveId } : {}), slots });
  }, [composer, choiceId, connectiveId, slots, save]);

  const canTokens = bank.length > 0 && (methods.includes("tokens") || methods.includes("aac"));
  const canText = methods.includes("text");
  const isChoice = !!p.choices?.length && methods.includes("choice");
  const slotIds = (p.frame?.parts ?? []).flatMap((x) => (x.kind === "slot" ? [x.id] : []));
  const isFrame = slotIds.length > 0 && !isChoice;
  const canSend = isChoice ? !!choiceId : isFrame ? slotIds.every((x) => (slots[x] ?? "").trim()) : !isComposerEmpty(composer);
  const send = () => {
    const extra = p.connectives?.length && connectiveId ? { connectiveId } : {};
    const value = isChoice
      ? { method: "choice" as const, choiceId, ...extra }
      : isFrame
        ? { method: "text" as const, slots, ...extra }
        : { ...composerResponse(composer, methods.includes("tokens") ? "tokens" : "aac"), ...extra };
    void submit(value);
  };
  const understanding = p.prompt === ctx.step.prompt ? task.understanding : null;
  const readText = [p.prompt, p.stimulus.text].filter(Boolean).join(" ");

  return (
    <View testID={tense ? "cl-tense" : "cl-sentence"} style={s.card}>
      <PromptText text={p.prompt} understanding={understanding} />
      {p.stimulus.imageRef && p.stimulus.alt ? <Text style={s.body}>{t("domain.cl.imageDescribed", { alt: p.stimulus.alt })}</Text> : null}
      {p.stimulus.text ? <Text style={s.body}>{p.stimulus.text}</Text> : null}
      {p.model ? (
        <Text testID="cl-model" style={s.original}>
          <Text style={s.strong}>{t("domain.cl.ts.model")} </Text>
          {p.model.text}
        </Text>
      ) : null}
      {tense?.time.cue ? (
        <Text style={s.body}>
          <Text style={s.strong}>{t("domain.cl.tense.timeClue")} </Text>
          {tense.time.cue}
        </Text>
      ) : null}
      {tense?.time.timeline?.length ? (
        <View accessibilityLabel={t("domain.cl.tense.timelineAria")} style={s.row}>
          {tense.time.timeline.map((m) => (
            <Text key={m.id} style={m.when === tense.target.reference ? s.pillOn : s.pill}>
              {m.label}
              {m.when === tense.target.reference ? ` ${t("domain.cl.tense.eventHere")}` : ""}
            </Text>
          ))}
        </View>
      ) : null}
      <TaskSupports ctx={ctx} taskRef={task.ref} supports={p.supports} readText={readText} lang={p.language.instruction} t={t} />
      {p.clauses?.length ? (
        <View accessibilityLabel={t("domain.cl.clausesAria")}>
          {p.clauses.map((c) => <Text key={c.id} style={s.body}>{c.text}</Text>)}
        </View>
      ) : null}
      {p.connectives?.length ? (
        <Choices legend={t("domain.cl.ts.connective")} testID="cl-connective" options={p.connectives} value={connectiveId} onChange={setConnectiveId} />
      ) : null}
      {isChoice ? (
        <Choices legend={t("domain.cl.tense.choose")} testID="cl-choice" options={p.choices!} value={choiceId} onChange={setChoiceId} />
      ) : isFrame ? (
        <View accessibilityLabel={t("domain.cl.frameAria")} style={s.row}>
          {p.frame!.parts.map((part, i) =>
            part.kind === "text" ? (
              <Text key={i} style={s.body}>{part.text}</Text>
            ) : (
              <TextInput
                key={part.id}
                testID={`cl-slot-${part.id}`}
                accessibilityLabel={t(`domain.cl.ts.guide.${part.guide ?? "blank"}`)}
                placeholder={t(`domain.cl.ts.guide.${part.guide ?? "blank"}`)}
                value={slots[part.id] ?? ""}
                onChangeText={(v) => setSlots((m) => ({ ...m, [part.id]: v }))}
                style={[s.input, s.slot]}
              />
            ),
          )}
        </View>
      ) : canTokens || canText ? (
        <ComposerEditor state={composer} dispatch={dispatch} bank={bank} canTokens={canTokens} canText={canText} t={t} />
      ) : (
        <Text style={s.note}>{t("domain.cl.ts.noMethod")}</Text>
      )}
      <Btn testID="cl-send" primary disabled={busy || !canSend} label={t("domain.cl.check")} onPress={send} />
      <DraftNote state={draft.state} t={t} />
      <TaskOutcomeView busy={busy} outcome={outcome} onRetry={retry} t={t} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.slateSurface, padding: 14, gap: 6 },
  original: { borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorderStrong, backgroundColor: TC.card, padding: 10, gap: 4 },
  problem: { fontWeight: "700", color: TC.warmInk, marginTop: 4 },
  mark: { backgroundColor: TC.warnWashAmber, textDecorationLine: "underline", textDecorationStyle: "dotted" },
  strong: { fontWeight: "800" },
  prompt: { fontWeight: "800", color: TC.warmInk, marginTop: 6 },
  body: { color: TC.slateInk2 },
  note: { fontWeight: "700", color: TC.warmInkSoft, marginTop: 4 },
  label: { fontWeight: "700", color: TC.warmInkSoft, marginTop: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6, alignItems: "center" },
  col: { gap: 6, marginTop: 4 },
  line: { borderWidth: 1, borderStyle: "dashed", borderColor: TC.slateBorderStrong, borderRadius: 10, backgroundColor: TC.card, padding: 6 },
  input: { borderWidth: 1, borderColor: TC.slateBorderStrong, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: TC.card, color: TC.warmInk },
  ta: { textAlignVertical: "top" },
  slot: { minWidth: 110 },
  btn: { marginTop: 10, alignSelf: "flex-start", borderRadius: 999, backgroundColor: TC.slateInkMid, paddingHorizontal: 16, paddingVertical: 10, justifyContent: "center" },
  btnTxt: { color: TC.white, fontWeight: "800", },
  chip: { borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorderStrong, backgroundColor: TC.card, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center" },
  chipTxt: { fontWeight: "700", color: TC.slateInk2 },
  chipOn: { borderRadius: 10, borderWidth: 2, borderColor: TC.slateInkMid, backgroundColor: TC.slateInkMid, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center" },
  chipOnTxt: { fontWeight: "800", color: TC.white },
  pill: { borderRadius: 999, backgroundColor: TC.slateBorder, paddingHorizontal: 10, paddingVertical: 4, fontWeight: "800", color: TC.slateInk2 },
  pillOn: { borderRadius: 999, backgroundColor: TC.slateInkMid, paddingHorizontal: 10, paddingVertical: 4, fontWeight: "800", color: TC.white },
  support: { marginTop: 6, borderRadius: 8, backgroundColor: TC.infoWashSky, padding: 8, color: TC.infoInkSky },
  receipt: { marginTop: 8, borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.card, padding: 10, gap: 4 },
  dim: { opacity: 0.45 },
});
