/**
 * Comprehension & language surfaces — native parity with web
 * components/learner/lesson-shell/domain/comprehension.tsx. Same pure
 * contract/composer/receipt modules (apps/web/src/lib/comprehension-language
 * via `@/`), same copy (domain.cl.*). Every control is a Pressable/TextInput,
 * so tap, switch access and hardware keyboards all reach it; nothing is
 * drag-only and nothing grades client-side.
 */
import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet, AccessibilityInfo } from "react-native";
import type { DomainTaskCtx } from "./lessonShellDomain";
import { C as TC } from "@mobile/theme";
import {
  parseSentence,
  parseTense,
  parseWordProblem,
  responseEnvelope,
  type BankToken,
  type ComposerSnapshot,
  type SupportKind,
  type TaskIdentity,
  type TaskSupport,
  type WpStageId,
  type WpWork,
} from "@/lib/comprehension-language/contract";
import {
  composerReducer,
  composerSnapshot,
  initialComposer,
  isComposerEmpty,
  type ComposerAction,
  type ComposerState,
} from "@/lib/comprehension-language/composer";
import { classifyError, classifyOutcome, type ClOutcome, type ComponentReceipt } from "@/lib/comprehension-language/receipt";
import { clearDraft, loadDraft, memoryDraftStore, saveDraft } from "@/lib/comprehension-language/drafts";

type T = (k: string, v?: Record<string, string | number>) => string;
type Props = DomainTaskCtx & { t: T };

/** App-lifetime draft store: bridges a remount/resume; the server's
 *  savedWork is the cross-device truth and always wins. */
const drafts = memoryDraftStore();

function useSubmit(onRespond: DomainTaskCtx["onRespond"], task: TaskIdentity | null) {
  const [state, setState] = React.useState<{ busy: boolean; outcome: ClOutcome | null }>({ busy: false, outcome: null });
  const last = React.useRef<unknown>(null);
  const inFlight = React.useRef(false);
  const send = React.useCallback(
    async (value: unknown) => {
      if (inFlight.current) return;
      inFlight.current = true;
      last.current = value;
      setState({ busy: true, outcome: null });
      try {
        const result = await onRespond(value);
        setState({ busy: false, outcome: classifyOutcome(result, task ?? undefined) });
      } catch (err) {
        setState({ busy: false, outcome: classifyError(err) });
      } finally {
        inFlight.current = false;
      }
    },
    [onRespond, task],
  );
  const retry = React.useCallback(() => {
    if (last.current != null) void send(last.current);
  }, [send]);
  return { ...state, send, retry };
}

function Btn({ label, onPress, disabled, testID, primary, selected, a11yLabel, role }: {
  label: string; onPress: () => void; disabled?: boolean; testID?: string; primary?: boolean; selected?: boolean; a11yLabel?: string; role?: "button" | "radio" | "togglebutton";
}) {
  const r = role ?? "button";
  return (
    <Pressable
      testID={testID}
      accessibilityRole={r}
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled), ...(r === "radio" ? { checked: Boolean(selected) } : r === "togglebutton" ? { selected: Boolean(selected) } : {}) }}
      disabled={disabled}
      onPress={onPress}
      style={[primary ? s.btn : selected ? s.chipOn : s.chip, disabled && s.dim]}
    >
      <Text style={primary ? s.btnTxt : selected ? s.chipOnTxt : s.chipTxt}>{label}</Text>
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

const KNOWN_DIMENSIONS = new Set(["comprehension", "relationship", "representation", "strategy", "calculation", "interpretation", "reasonableness", "meaning", "word_order", "agreement", "punctuation", "tense_form", "tense_meaning", "detail"]);
const STATUS_ICON: Record<string, string> = { demonstrated: "✓", not_yet: "↻", uncertain: "?", unscored: "–", needs_review: "👀" };

export function ComponentOutcome({ busy, outcome, onRetry, t }: { busy: boolean; outcome: ClOutcome | null; onRetry: () => void; t: T }) {
  if (busy) return <Text testID="cl-outcome-submitting" accessibilityLiveRegion="polite" style={s.note}>{t("domain.cl.state.submitting")}</Text>;
  if (!outcome) return null;
  if (outcome.kind === "confirmed") return <ReceiptView receipt={outcome.receipt} t={t} />;
  const key =
    outcome.kind === "pending_sync" ? "pendingSync"
      : outcome.kind === "not_sent" ? "notSent"
        : outcome.kind === "stale_plan" ? "stalePlan"
          : outcome.kind === "recorded"
            ? outcome.reason === "scorer_unavailable" ? "scorerUnavailable" : outcome.reason === "needs_review" ? "needsReview" : "recorded"
            : outcome.retriable ? "retriable" : "unavailable";
  return (
    <View testID={`cl-outcome-${outcome.kind}`} accessibilityLiveRegion="polite" style={s.row}>
      <Text style={s.body}>{t(`domain.cl.state.${key}`)}</Text>
      {outcome.kind === "error" && outcome.retriable ? <Btn testID="cl-retry" label={t("domain.cl.retry")} onPress={onRetry} /> : null}
    </View>
  );
}

function ReceiptView({ receipt, t }: { receipt: ComponentReceipt; t: T }) {
  return (
    <View testID="cl-outcome-confirmed" accessibilityLiveRegion="polite" style={s.receipt}>
      {receipt.dimensions.map((d) => (
        <Text key={d.dimension} testID={`cl-dim-${d.dimension}-${d.status}`} style={s.body}>
          {STATUS_ICON[d.status]} {KNOWN_DIMENSIONS.has(d.dimension) ? t(`domain.cl.dimension.${d.dimension}`) : t("domain.cl.dimension.other")}: {t(`domain.cl.status.${d.status}`)}
          {d.evidence !== "unscored" ? ` · ${t(`domain.cl.evidence.${d.evidence}`)}` : ""}
          {d.message ? `\n${d.message}` : ""}
        </Text>
      ))}
      {receipt.revisionFocus ? (
        <View testID="cl-revision-focus" style={s.revision}>
          <Text style={s.label}>{t("domain.cl.revision.title")}</Text>
          <Text style={s.body}>{receipt.revisionFocus.note}</Text>
          {receipt.revisionFocus.suggestion ? <Text style={s.note}>{t("domain.cl.revision.idea")} “{receipt.revisionFocus.suggestion}”</Text> : null}
          <Text style={s.note}>{t("domain.cl.revision.yourTurn")}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function TaskSupportBar({ support, readText, lang, readAloud, requestSupport, t }: {
  support: TaskSupport; readText: string; lang?: string | null; t: T;
  readAloud?: (text: string, opts?: { lang?: string }) => void;
  requestSupport?: (kind: SupportKind) => Promise<{ text: string } | null>;
}) {
  const [shown, setShown] = React.useState<{ state: "loading" | "ready" | "unavailable"; text: string | null } | null>(null);
  const offered = support.supports.filter((x) => (x.kind === "read_aloud" || x.kind === "repeat" ? Boolean(readAloud) && readText.length > 0 : Boolean(requestSupport)));
  if (offered.length === 0 && !support.framing) return null;
  const use = async (kind: SupportKind) => {
    if (kind === "read_aloud" || kind === "repeat") return readAloud?.(readText, lang ? { lang } : undefined);
    setShown({ state: "loading", text: null });
    try {
      const r = await requestSupport!(kind);
      setShown(r ? { state: "ready", text: r.text } : { state: "unavailable", text: null });
    } catch {
      setShown({ state: "unavailable", text: null });
    }
  };
  return (
    <View testID="cl-support-bar" accessibilityLabel={t("domain.cl.supports.aria")} style={{ marginBottom: 8 }}>
      {support.framing ? <Text style={s.body}>{support.framing}</Text> : null}
      <View style={s.row}>
        {offered.map((x) => (
          <Btn key={x.kind} testID={`cl-support-${x.kind}`} label={t(`domain.cl.supports.${x.kind}`)} onPress={() => void use(x.kind)} />
        ))}
      </View>
      {offered.some((x) => x.countsAs !== "access") ? <Text style={s.note}>{t("domain.cl.supports.noted")}</Text> : null}
      {shown ? (
        <Text testID="cl-support-content" accessibilityLiveRegion="polite" style={s.support}>
          {shown.state === "loading" ? t("domain.cl.state.submitting") : shown.state === "unavailable" ? t("domain.cl.supports.unavailable") : shown.text}
        </Text>
      ) : null}
    </View>
  );
}

/* ---------------- word problems ---------------- */

const RELATIONS = ["part_whole", "compare", "equal_groups"] as const;

export function WordProblemSurface({ step, onRespond, t }: Props) {
  const p = React.useMemo(() => parseWordProblem(step.domainTask?.payload), [step.domainTask?.payload]);
  const [work, setWork] = React.useState<WpWork>(() => (p ? loadDraft<WpWork>(drafts, p.task, p.savedWork) ?? {} : {}));
  const [stages, setStages] = React.useState(p?.stages ?? []);
  const submit = useSubmit(onRespond, p?.task ?? null);
  React.useEffect(() => { if (p) saveDraft(drafts, p.task, work); }, [p, work]);
  const outcome = submit.outcome;
  React.useEffect(() => {
    if (outcome?.kind === "confirmed" && outcome.receipt.stages?.length) {
      setStages(outcome.receipt.stages);
      AccessibilityInfo.announceForAccessibility?.(t("domain.cl.wp.stagesAria"));
    }
  }, [outcome, t]);
  if (!p) return <ContentUnavailable t={t} />;
  const stage: WpStageId = (stages.find((x) => x.status === "current") ?? stages.find((x) => x.status === "upcoming") ?? stages[stages.length - 1]!).id;
  const finished = stages.every((x) => x.status === "done" || x.status === "skipped");
  if (finished) clearDraft(drafts, p.task);
  const u = work.understand ?? { questionAnchorId: null, factAnchorIds: [], notEnoughInfo: false };
  const sh = work.show ?? { relation: null, parts: [] };
  const so = work.solve ?? { strategyId: null, value: "", unit: null };
  const ch = work.check ?? { makesSense: null, explanation: "" };
  const patch = <K extends keyof WpWork>(k: K, v: WpWork[K]) => setWork((w) => ({ ...w, [k]: v }));
  const current = stage === "understand" ? u : stage === "show" ? sh : stage === "solve" ? so : ch;
  const canSubmit = stage === "understand" ? u.notEnoughInfo || u.questionAnchorId != null : stage === "show" ? sh.parts.length >= 2 && sh.relation != null : stage === "solve" ? so.value.trim().length > 0 : ch.makesSense != null;
  const rtl = p.problem.language.dir === "rtl";
  return (
    <View testID="cl-word-problem" style={[s.card, rtl && s.rtl]}>
      <View style={s.original}>
        <Text style={s.label}>{t("domain.cl.wp.original")}</Text>
        <Text testID="cl-wp-original" style={s.problem}>{p.problem.text}</Text>
      </View>
      <View style={s.row} accessibilityLabel={t("domain.cl.wp.stagesAria")}>
        {stages.map((x, i) => (
          <Text key={x.id} testID={`cl-wp-pill-${x.id}-${x.status}`} style={x.id === stage && !finished ? s.pillOn : s.pill}>
            {i + 1}. {t(`domain.cl.wp.stage.${x.id}`)}{x.status === "done" ? ` ✓ ${t("domain.cl.wp.done")}` : x.status === "skipped" ? ` – ${t("domain.cl.wp.skipped")}` : ""}
          </Text>
        ))}
      </View>
      {finished ? (
        <Text testID="cl-wp-finished" style={s.body}>{t("domain.cl.wp.finished")}</Text>
      ) : (
        <View testID={`cl-wp-stage-${stage}`}>
          <Text accessibilityRole="header" style={s.prompt}>{t(`domain.cl.wp.prompt.${stage}`)}</Text>
          {stage === "understand" ? (
            <>
              <Text style={s.label}>{t("domain.cl.wp.questionPart")}</Text>
              <View style={s.row} accessibilityRole="radiogroup">
                {p.problem.anchors.map((a) => (
                  <Btn key={a.id} testID={`cl-wp-q-${a.id}`} role="radio" selected={u.questionAnchorId === a.id} label={a.text} onPress={() => patch("understand", { ...u, questionAnchorId: a.id, notEnoughInfo: false })} />
                ))}
              </View>
              <Text style={s.label}>{t("domain.cl.wp.factsNeeded")}</Text>
              <View style={s.row}>
                {p.problem.anchors.map((a) => {
                  const on = u.factAnchorIds.includes(a.id);
                  return <Btn key={a.id} testID={`cl-wp-fact-${a.id}`} role="togglebutton" selected={on} label={`${on ? "✓ " : ""}${a.text}`} onPress={() => patch("understand", { ...u, factAnchorIds: on ? u.factAnchorIds.filter((x) => x !== a.id) : [...u.factAnchorIds, a.id] })} />;
                })}
              </View>
              {p.allowNotEnoughInfo ? (
                <Btn role="togglebutton" selected={u.notEnoughInfo} label={t("domain.cl.wp.notEnoughInfo")} onPress={() => patch("understand", { ...u, notEnoughInfo: !u.notEnoughInfo })} />
              ) : null}
            </>
          ) : null}
          {stage === "show" ? (
            p.representation ? (
              <>
                <Text style={s.label}>{t("domain.cl.wp.relation")}</Text>
                <View style={s.row} accessibilityRole="radiogroup">
                  {RELATIONS.map((r) => <Btn key={r} role="radio" selected={sh.relation === r} label={t(`domain.cl.wp.rel.${r}`)} onPress={() => patch("show", { ...sh, relation: r })} />)}
                </View>
                {sh.parts.map((part, i) => (
                  <View key={part.id} style={s.row} testID="cl-wp-part">
                    <TextInput accessibilityLabel={t("domain.cl.wp.partLabel", { n: i + 1 })} style={[s.input, { flex: 1 }]} value={part.label} onChangeText={(v) => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, label: v } : x)) })} />
                    <TextInput accessibilityLabel={t("domain.cl.wp.partValue", { n: i + 1 })} editable={!part.unknown} keyboardType="decimal-pad" style={[s.input, { width: 90 }]} value={part.unknown ? "" : part.value} onChangeText={(v) => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, value: v } : x)) })} />
                    <Btn role="togglebutton" selected={part.unknown} label={t("domain.cl.wp.unknown")} onPress={() => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, unknown: !x.unknown } : x)) })} />
                    <Btn a11yLabel={t("domain.cl.wp.removePart", { n: i + 1 })} label={t("domain.cl.remove")} onPress={() => patch("show", { ...sh, parts: sh.parts.filter((x) => x.id !== part.id) })} />
                  </View>
                ))}
                <Btn testID="cl-wp-add-part" disabled={sh.parts.length >= p.representation.maxParts} label={t("domain.cl.wp.addPart")} onPress={() => patch("show", { ...sh, parts: [...sh.parts, { id: `part-${Date.now().toString(36)}-${sh.parts.length}`, label: "", value: "", unknown: false }] })} />
              </>
            ) : <Text style={s.body}>{t("domain.cl.wp.noRepresentation")}</Text>
          ) : null}
          {stage === "solve" ? (
            <>
              {p.strategies.length > 0 ? (
                <>
                  <Text style={s.label}>{t("domain.cl.wp.strategy")}</Text>
                  <View style={s.row} accessibilityRole="radiogroup">
                    {p.strategies.map((x) => <Btn key={x.id} role="radio" selected={so.strategyId === x.id} label={x.label} onPress={() => patch("solve", { ...so, strategyId: x.id })} />)}
                  </View>
                </>
              ) : null}
              <View style={s.row} accessibilityLabel={t("domain.cl.wp.answerGroup")}>
                <TextInput testID="cl-wp-answer" accessibilityLabel={t("domain.cl.wp.answer")} keyboardType="decimal-pad" style={[s.input, { width: 110 }]} value={so.value} onChangeText={(v) => patch("solve", { ...so, value: v })} />
                {p.unitOptions.map((un) => <Btn key={un} role="radio" selected={so.unit === un} label={un} onPress={() => patch("solve", { ...so, unit: un })} />)}
              </View>
            </>
          ) : null}
          {stage === "check" ? (
            <>
              <View style={s.row} accessibilityRole="radiogroup">
                {(["yes", "no"] as const).map((v) => <Btn key={v} role="radio" selected={ch.makesSense === v} label={t(`domain.cl.wp.sense.${v}`)} onPress={() => patch("check", { ...ch, makesSense: v })} />)}
              </View>
              <TextInput accessibilityLabel={t("domain.cl.wp.explain")} multiline style={[s.input, s.ta]} value={ch.explanation} onChangeText={(v) => patch("check", { ...ch, explanation: v })} />
            </>
          ) : null}
          <Btn primary testID="cl-wp-submit" disabled={!canSubmit || submit.busy} label={t("domain.cl.wp.saveStage")} onPress={() => void submit.send(responseEnvelope(p.task, { stage, work: { [stage]: current } }))} />
        </View>
      )}
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} t={t} />
    </View>
  );
}

/* ---------------- sentence composer ---------------- */

export function ComposerEditor({ bank, allowTyping, state, dispatch, dir, t }: {
  bank: BankToken[]; allowTyping: boolean; state: ComposerState; dispatch: React.Dispatch<ComposerAction>; dir: "ltr" | "rtl"; t: T;
}) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const sel = selected ? state.tokens.findIndex((x) => x.instanceId === selected) : -1;
  React.useEffect(() => { if (selected && sel < 0) setSelected(null); }, [selected, sel]);
  const insertAt = sel >= 0 ? sel + 1 : state.tokens.length;
  const move = (d: number) => {
    if (sel < 0 || !selected) return;
    const to = sel + d;
    if (to < 0 || to >= state.tokens.length) return;
    dispatch({ type: "move", instanceId: selected, to });
    AccessibilityInfo.announceForAccessibility?.(t("domain.cl.composer.moved", { word: state.tokens[sel]!.text, n: to + 1, total: state.tokens.length }));
  };
  const typing = (allowTyping && state.method === "typed") || bank.length === 0;
  return (
    <View testID="cl-composer" style={dir === "rtl" ? s.rtl : undefined}>
      {allowTyping && bank.length > 0 ? (
        <View style={s.row} accessibilityRole="radiogroup" accessibilityLabel={t("domain.cl.composer.methodAria")}>
          {(["chips", "typed"] as const).map((m) => <Btn key={m} role="radio" selected={state.method === m} label={t(`domain.cl.composer.method.${m}`)} onPress={() => dispatch({ type: "setMethod", method: m })} />)}
        </View>
      ) : null}
      <Text style={s.label}>{t("domain.cl.composer.yourSentence")}</Text>
      {typing ? (
        <TextInput testID="cl-composer-text" accessibilityLabel={t("domain.cl.composer.yourSentence")} multiline style={[s.input, s.ta, dir === "rtl" && { textAlign: "right" }]} value={state.text} onChangeText={(v) => dispatch({ type: "setText", text: v })} />
      ) : (
        <>
          <View testID="cl-composer-line" style={[s.row, s.line]}>
            {state.tokens.length === 0 ? <Text style={s.note}>{t("domain.cl.composer.empty")}</Text> : null}
            {state.tokens.map((tok, i) => (
              <Btn key={tok.instanceId} testID={`cl-token-${tok.instanceId}`} role="togglebutton" selected={selected === tok.instanceId} label={tok.text} a11yLabel={t("domain.cl.composer.tokenAria", { word: tok.text, n: i + 1, total: state.tokens.length })} onPress={() => setSelected((x) => (x === tok.instanceId ? null : tok.instanceId))} />
            ))}
          </View>
          {sel >= 0 ? (
            <View style={s.row} accessibilityLabel={t("domain.cl.composer.tokenTools")}>
              <Btn testID="cl-token-earlier" disabled={sel === 0} label={t("domain.cl.composer.earlier")} onPress={() => move(-1)} />
              <Btn testID="cl-token-later" disabled={sel === state.tokens.length - 1} label={t("domain.cl.composer.later")} onPress={() => move(1)} />
              <Btn testID="cl-token-remove" label={t("domain.cl.remove")} onPress={() => dispatch({ type: "remove", instanceId: selected! })} />
            </View>
          ) : null}
          <Text style={s.label}>{sel >= 0 ? t("domain.cl.composer.bankAfter", { word: state.tokens[sel]!.text }) : t("domain.cl.composer.bank")}</Text>
          <View style={s.row} testID="cl-composer-bank">
            {bank.map((b) => <Btn key={b.tokenId} testID={`cl-bank-${b.tokenId}`} label={b.text} onPress={() => dispatch({ type: "add", token: b, at: insertAt })} />)}
          </View>
        </>
      )}
      <View style={s.row}>
        <Btn testID="cl-composer-undo" disabled={state.history.length === 0} label={t("domain.cl.composer.undo")} onPress={() => dispatch({ type: "undo" })} />
        <Btn disabled={isComposerEmpty(state)} label={t("domain.cl.composer.clear")} onPress={() => dispatch({ type: "clear" })} />
      </View>
    </View>
  );
}

function useComposerDraft(task: TaskIdentity | null, saved: ComposerSnapshot | null) {
  const [state, dispatch] = React.useReducer(composerReducer, null, () => initialComposer(task ? loadDraft<ComposerSnapshot>(drafts, task, saved) : null));
  React.useEffect(() => { if (task) saveDraft(drafts, task, composerSnapshot(state)); }, [task, state]);
  return [state, dispatch] as const;
}

export function SentenceBuilderSurface({ step, onRespond, t }: Props) {
  const p = React.useMemo(() => parseSentence(step.domainTask?.payload), [step.domainTask?.payload]);
  const [state, dispatch] = useComposerDraft(p?.task ?? null, p?.savedWork ?? null);
  const submit = useSubmit(onRespond, p?.task ?? null);
  const [submitted, setSubmitted] = React.useState<string | null>(null);
  if (!p) return <ContentUnavailable t={t} />;
  return (
    <View testID="cl-sentence" style={[s.card, p.language.dir === "rtl" && s.rtl]}>
      <Text testID="cl-sentence-demand" style={s.label}>{t(`domain.cl.demand.${p.demand}`)}</Text>
      {p.prompt ? <Text style={s.prompt}>{p.prompt}</Text> : null}
      {p.stimulus?.text ? <Text style={s.body}>{p.stimulus.text}</Text> : null}
      {p.stimulus?.imageAlt ? <Text style={s.note}>{t("domain.cl.imageDescribed", { alt: p.stimulus.imageAlt })}</Text> : null}
      {p.model ? <Text testID="cl-sentence-model" style={s.problem}>{p.model}</Text> : null}
      {p.clauses.map((c, i) => <Text key={i} style={s.body}>{c}</Text>)}
      {p.frame.length > 0 ? (
        <View style={s.row} testID="cl-sentence-frame" accessibilityLabel={t("domain.cl.frameAria")}>
          {p.frame.map((f) => <Text key={f.id} style={s.pill}>{f.label}</Text>)}
        </View>
      ) : null}
      <ComposerEditor bank={p.bank} allowTyping={p.allowTyping} state={state} dispatch={dispatch} dir={p.language.dir} t={t} />
      <Btn primary testID="cl-sentence-submit" disabled={isComposerEmpty(state) || submit.busy} label={t("domain.cl.check")} onPress={() => {
        const snap = composerSnapshot(state);
        setSubmitted(snap.text);
        void submit.send(responseEnvelope(p.task, snap));
      }} />
      {submitted && submit.outcome?.kind === "confirmed" && submit.outcome.receipt.revisionFocus ? (
        <Text testID="cl-sentence-original" style={s.note}>{t("domain.cl.revision.yourDraft")} “{submitted}”</Text>
      ) : null}
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} t={t} />
    </View>
  );
}

/* ---------------- tense & time ---------------- */

export function TenseTimeSurface({ step, onRespond, t }: Props) {
  const p = React.useMemo(() => parseTense(step.domainTask?.payload), [step.domainTask?.payload]);
  const [mode, setMode] = React.useState<"select" | "build" | "type">(() => p?.savedWork?.mode ?? p?.responseModes[0] ?? "select");
  const [choiceId, setChoiceId] = React.useState<string | null>(p?.savedWork?.choiceId ?? null);
  const [state, dispatch] = useComposerDraft(p?.task ?? null, p?.savedWork?.composer ?? null);
  const submit = useSubmit(onRespond, p?.task ?? null);
  React.useEffect(() => {
    if (mode === "type" && state.method !== "typed") dispatch({ type: "setMethod", method: "typed" });
    if (mode === "build" && state.method !== "chips") dispatch({ type: "setMethod", method: "chips" });
  }, [mode, state.method]);
  if (!p) return <ContentUnavailable t={t} />;
  const empty = mode === "select" ? choiceId == null : isComposerEmpty(state);
  const markerIdx = p.timeline ? p.timeline.points.findIndex((x) => x.id === p.timeline!.markerId) : -1;
  return (
    <View testID="cl-tense" style={[s.card, p.language.dir === "rtl" && s.rtl]}>
      <Text style={s.label}>{t(`domain.cl.tense.demand.${p.demand}`)}</Text>
      <Text style={s.prompt}>{p.scenario}</Text>
      <Text testID="cl-tense-cue" style={s.support}>{t("domain.cl.tense.timeClue")} {p.timeCue.text} ({p.timeCue.label})</Text>
      {p.timeline ? (
        <View testID="cl-tense-timeline" style={s.row} accessibilityLabel={t("domain.cl.tense.timelineAria")}>
          {p.timeline.points.map((pt, i) => (
            <Text key={pt.id} testID={i === markerIdx ? "cl-tense-marker" : undefined} style={i === markerIdx ? s.pillOn : s.pill} accessibilityLabel={i === markerIdx ? `${pt.label} ${t("domain.cl.tense.eventHere")}` : pt.label}>
              {i === markerIdx ? "● " : ""}{pt.label}
            </Text>
          ))}
        </View>
      ) : null}
      {p.stem ? <Text style={s.body}>{p.stem}</Text> : null}
      {p.responseModes.length > 1 ? (
        <View style={s.row} accessibilityRole="radiogroup" accessibilityLabel={t("domain.cl.composer.methodAria")}>
          {p.responseModes.map((m) => <Btn key={m} role="radio" selected={mode === m} label={t(`domain.cl.tense.mode.${m}`)} onPress={() => setMode(m)} />)}
        </View>
      ) : null}
      {mode === "select" ? (
        <View style={s.row} accessibilityRole="radiogroup" accessibilityLabel={t("domain.cl.tense.choose")}>
          {p.choices.map((c) => <Btn key={c.id} testID={`cl-tense-choice-${c.id}`} role="radio" selected={choiceId === c.id} label={c.label} onPress={() => setChoiceId(c.id)} />)}
        </View>
      ) : (
        <ComposerEditor bank={mode === "build" ? p.bank : []} allowTyping={false} state={state} dispatch={dispatch} dir={p.language.dir} t={t} />
      )}
      <Btn primary testID="cl-tense-submit" disabled={empty || submit.busy} label={t("domain.cl.check")} onPress={() => void submit.send(responseEnvelope(p.task, mode === "select" ? { mode, choiceId, composer: null } : { mode, choiceId: null, composer: composerSnapshot(state) }))} />
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} t={t} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.slateSurface, padding: 14, gap: 6 },
  rtl: { direction: "rtl" },
  original: { borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorderStrong, backgroundColor: "#fff", padding: 10 },
  problem: { fontSize: 15, fontWeight: "700", color: TC.warmInk, marginTop: 4 },
  prompt: { fontSize: 14, fontWeight: "800", color: TC.warmInk, marginTop: 6 },
  body: { fontSize: 13, color: TC.slateInk2 },
  note: { fontSize: 12, fontWeight: "700", color: TC.warmInkSoft, marginTop: 4 },
  label: { fontSize: 12, fontWeight: "700", color: TC.warmInkSoft, marginTop: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6, alignItems: "center" },
  line: { minHeight: 48, borderWidth: 1, borderStyle: "dashed", borderColor: TC.slateBorderStrong, borderRadius: 10, backgroundColor: "#fff", padding: 6 },
  input: { borderWidth: 1, borderColor: TC.slateBorderStrong, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, backgroundColor: "#fff", color: TC.warmInk },
  ta: { minHeight: 56, textAlignVertical: "top" },
  btn: { marginTop: 10, alignSelf: "flex-start", borderRadius: 999, backgroundColor: TC.slateInkMid, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: "center" },
  btnTxt: { color: "#fff", fontWeight: "800", fontSize: 13 },
  chip: { borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorderStrong, backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: "center" },
  chipTxt: { fontSize: 14, fontWeight: "700", color: TC.slateInk2 },
  chipOn: { borderRadius: 10, borderWidth: 2, borderColor: TC.slateInkMid, backgroundColor: TC.slateInkMid, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: "center" },
  chipOnTxt: { fontSize: 14, fontWeight: "800", color: "#fff" },
  pill: { borderRadius: 999, backgroundColor: TC.slateBorder, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: "800", color: TC.slateInk2 },
  pillOn: { borderRadius: 999, backgroundColor: TC.slateInkMid, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: "800", color: "#fff" },
  support: { marginTop: 6, borderRadius: 8, backgroundColor: TC.infoWashSky, padding: 8, fontSize: 13, color: TC.infoInkSky },
  receipt: { marginTop: 8, borderRadius: 10, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: "#fff", padding: 10, gap: 4 },
  revision: { marginTop: 6, borderRadius: 8, backgroundColor: TC.warnWashAmber, padding: 8 },
  dim: { opacity: 0.45 },
});
