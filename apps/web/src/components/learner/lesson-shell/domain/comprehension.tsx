"use client";

/**
 * Comprehension & language surfaces (comprehension-language/v1, proposed —
 * docs/comprehension-language/frontend-consumer-contract.md):
 *
 *  - TaskSupportBar     — permitted "what is it asking?" / read-aloud /
 *                         repeat / vocabulary / visual-model supports, only
 *                         those the server declares AND this client can serve.
 *  - WordProblemSurface — staged understand → show → solve → check workspace
 *                         that keeps the original question visible.
 *  - SentenceBuilderSurface — token-instance composer (repeats, insert,
 *                         reorder, undo, typed alternative) per demand.
 *  - TenseTimeSurface   — time cue + timeline; recognition vs production.
 *  - ComponentOutcome   — the server receipt per component, or the truthful
 *                         pending / stale / unavailable state.
 *
 * Nothing here grades: every verdict is the server's `componentResults`.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { DomainTaskCtx } from "./index";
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
  composerText,
  initialComposer,
  isComposerEmpty,
  type ComposerState,
} from "@/lib/comprehension-language/composer";
import { classifyError, classifyOutcome, type ClOutcome, type ComponentReceipt } from "@/lib/comprehension-language/receipt";
import { browserDraftStore, clearDraft, loadDraft, saveDraft, type DraftStore } from "@/lib/comprehension-language/drafts";

const btn =
  "rounded-full bg-slate-700 px-4 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";
const ghost =
  "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-extrabold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";
const card = "rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3";
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500";
const chip = (on: boolean) =>
  `rounded-lg border px-3 py-1.5 text-[14px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 ${
    on ? "border-slate-700 bg-slate-700 text-white" : "border-slate-300 bg-white text-slate-800"
  }`;

/* ------------------------------------------------------------------ */
/* shared plumbing                                                      */
/* ------------------------------------------------------------------ */

/** Submit through the shared hook and classify ONLY what the server sent. */
function useSubmit(onRespond: DomainTaskCtx["onRespond"], task: TaskIdentity | null) {
  const [state, setState] = React.useState<{ busy: boolean; outcome: ClOutcome | null }>({ busy: false, outcome: null });
  const last = React.useRef<unknown>(null);
  const inFlight = React.useRef(false);
  const send = React.useCallback(
    async (value: unknown) => {
      // Duplicate clicks while a send is on the wire are dropped (T20); the
      // hook's attempt key also dedupes server-side.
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

function useDraftStore(): DraftStore {
  return React.useMemo(() => browserDraftStore(), []);
}

function ContentUnavailable() {
  const t = useTranslations("domain.cl");
  return (
    <div data-testid="cl-content-unavailable" role="status" className={card}>
      <p className="text-[13px] font-bold text-slate-700">{t("contentUnavailable")}</p>
    </div>
  );
}

const STATUS_ICON: Record<string, string> = { demonstrated: "✓", not_yet: "↻", uncertain: "?", unscored: "–", needs_review: "👀" };

export function ComponentOutcome({ busy, outcome, onRetry }: { busy: boolean; outcome: ClOutcome | null; onRetry: () => void }) {
  const t = useTranslations("domain.cl");
  if (busy) {
    return (
      <p data-testid="cl-outcome" data-state="submitting" role="status" className="mt-2 text-[13px] font-bold text-slate-600">
        {t("state.submitting")}
      </p>
    );
  }
  if (!outcome) return null;
  if (outcome.kind === "confirmed") return <ReceiptView receipt={outcome.receipt} />;
  const msg =
    outcome.kind === "pending_sync"
      ? t("state.pendingSync")
      : outcome.kind === "not_sent"
        ? t("state.notSent")
        : outcome.kind === "stale_plan"
          ? t("state.stalePlan")
          : outcome.kind === "recorded"
            ? outcome.reason === "scorer_unavailable"
              ? t("state.scorerUnavailable")
              : outcome.reason === "needs_review"
                ? t("state.needsReview")
                : t("state.recorded")
            : outcome.retriable
              ? t("state.retriable")
              : t("state.unavailable");
  return (
    <div data-testid="cl-outcome" data-state={outcome.kind} role="status" className="mt-2 flex flex-wrap items-center gap-2">
      <p className="text-[13px] font-bold text-slate-700">{msg}</p>
      {outcome.kind === "error" && outcome.retriable ? (
        <button type="button" className={ghost} onClick={onRetry} data-testid="cl-retry">
          {t("retry")}
        </button>
      ) : null}
    </div>
  );
}

const KNOWN_DIMENSIONS = new Set([
  "comprehension",
  "relationship",
  "representation",
  "strategy",
  "calculation",
  "interpretation",
  "reasonableness",
  "meaning",
  "word_order",
  "agreement",
  "punctuation",
  "tense_form",
  "tense_meaning",
  "detail",
]);
const KNOWN_EVIDENCE = new Set(["recognition", "reconstruction", "combining", "cued", "independent", "transfer", "unscored"]);

function ReceiptView({ receipt }: { receipt: ComponentReceipt }) {
  const t = useTranslations("domain.cl");
  return (
    <div data-testid="cl-outcome" data-state="confirmed" role="status" className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
      <ul className="flex flex-col gap-1">
        {receipt.dimensions.map((d) => (
          <li key={d.dimension} data-dimension={d.dimension} data-status={d.status} className="text-[13px] text-slate-800">
            <span aria-hidden="true" className="me-1 font-extrabold">
              {STATUS_ICON[d.status]}
            </span>
            <span className="font-extrabold">{KNOWN_DIMENSIONS.has(d.dimension) ? t(`dimension.${d.dimension}`) : t("dimension.other")}</span>
            {": "}
            <span className="font-bold">{t(`status.${d.status}`)}</span>
            {KNOWN_EVIDENCE.has(d.evidence) && d.evidence !== "unscored" ? (
              <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-600">{t(`evidence.${d.evidence}`)}</span>
            ) : null}
            {d.message ? <span className="block text-[12px] text-slate-600">{d.message}</span> : null}
          </li>
        ))}
      </ul>
      {receipt.revisionFocus ? (
        <div data-testid="cl-revision-focus" className="mt-2 rounded-md bg-amber-50 px-3 py-2">
          <p className="text-[12px] font-extrabold text-amber-900">{t("revision.title")}</p>
          <p className="text-[13px] text-amber-900">{receipt.revisionFocus.note}</p>
          {receipt.revisionFocus.suggestion ? (
            <p className="mt-1 text-[12px] text-amber-900">
              {t("revision.idea")} <q>{receipt.revisionFocus.suggestion}</q>
            </p>
          ) : null}
          <p className="mt-1 text-[11px] font-bold text-amber-800">{t("revision.yourTurn")}</p>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* task supports                                                         */
/* ------------------------------------------------------------------ */

export interface SupportContent {
  text: string;
}

export function TaskSupportBar({
  support,
  readText,
  lang,
  readAloud,
  requestSupport,
}: {
  support: TaskSupport;
  /** The original question/task text, read verbatim (access support). */
  readText: string;
  lang?: string | null;
  readAloud?: (text: string, opts?: { lang?: string }) => void;
  /** Server-recorded support request; absent = content supports are not offered. */
  requestSupport?: (kind: SupportKind) => Promise<SupportContent | null>;
}) {
  const t = useTranslations("domain.cl");
  const [shown, setShown] = React.useState<{ kind: SupportKind; text: string | null; state: "loading" | "ready" | "unavailable" } | null>(null);
  const offered = support.supports.filter((s) =>
    s.kind === "read_aloud" || s.kind === "repeat" ? Boolean(readAloud) && readText.length > 0 : Boolean(requestSupport),
  );
  if (offered.length === 0 && !support.framing) return null;
  const use = async (kind: SupportKind) => {
    if (kind === "read_aloud" || kind === "repeat") {
      readAloud?.(readText, lang ? { lang } : undefined);
      return;
    }
    setShown({ kind, text: null, state: "loading" });
    try {
      const res = await requestSupport!(kind);
      setShown(res ? { kind, text: res.text, state: "ready" } : { kind, text: null, state: "unavailable" });
    } catch {
      setShown({ kind, text: null, state: "unavailable" });
    }
  };
  return (
    <section data-testid="cl-support-bar" aria-label={t("supports.aria")} className="mb-2">
      {support.framing ? <p className="mb-1 text-[13px] font-bold text-slate-700">{support.framing}</p> : null}
      {offered.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {offered.map((s) => (
            <button
              key={s.kind}
              type="button"
              className={ghost}
              data-support={s.kind}
              aria-describedby={s.countsAs === "access" ? undefined : "cl-support-noted"}
              onClick={() => void use(s.kind)}
            >
              {t(`supports.${s.kind}`)}
            </button>
          ))}
        </div>
      ) : null}
      {offered.some((s) => s.countsAs !== "access") ? (
        <p id="cl-support-noted" className="mt-1 text-[11px] font-bold text-slate-500">
          {t("supports.noted")}
        </p>
      ) : null}
      <div aria-live="polite">
        {shown ? (
          <div data-testid="cl-support-content" data-state={shown.state} className="mt-2 rounded-md bg-sky-50 px-3 py-2 text-[13px] text-sky-900">
            {shown.state === "loading" ? t("state.submitting") : shown.state === "unavailable" ? t("supports.unavailable") : shown.text}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* word problems                                                         */
/* ------------------------------------------------------------------ */

const RELATIONS = ["part_whole", "compare", "equal_groups"] as const;

function currentStageOf(stages: Array<{ id: WpStageId; status: string }>): WpStageId {
  return (stages.find((s) => s.status === "current") ?? stages.find((s) => s.status === "upcoming") ?? stages[stages.length - 1]!).id;
}

export function WordProblemSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain.cl");
  const p = React.useMemo(() => parseWordProblem(step.domainTask?.payload), [step.domainTask?.payload]);
  const store = useDraftStore();
  const [work, setWork] = React.useState<WpWork>(() => (p ? loadDraft<WpWork>(store, p.task, p.savedWork) ?? {} : {}));
  const [stages, setStages] = React.useState(p?.stages ?? []);
  const submit = useSubmit(onRespond, p?.task ?? null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    if (p) saveDraft(store, p.task, work);
  }, [p, store, work]);

  // The server owns stage progression: advance only on a confirmed receipt.
  const outcome = submit.outcome;
  React.useEffect(() => {
    if (outcome?.kind === "confirmed" && outcome.receipt.stages?.length) {
      setStages(outcome.receipt.stages);
      headingRef.current?.focus();
    }
  }, [outcome]);

  if (!p) return <ContentUnavailable />;
  const stage = currentStageOf(stages);
  const anchors = p.problem.anchors;
  const u = work.understand ?? { questionAnchorId: null, factAnchorIds: [], notEnoughInfo: false };
  const sh = work.show ?? { relation: null, parts: [] };
  const so = work.solve ?? { strategyId: null, value: "", unit: null };
  const ch = work.check ?? { makesSense: null, explanation: "" };
  const patch = <K extends keyof WpWork>(k: K, v: WpWork[K]) => setWork((w) => ({ ...w, [k]: v }));
  const canSubmit =
    stage === "understand"
      ? u.notEnoughInfo || u.questionAnchorId != null
      : stage === "show"
        ? sh.parts.length >= 2 && sh.relation != null
        : stage === "solve"
          ? so.value.trim().length > 0
          : ch.makesSense != null;
  const onSubmit = () => {
    void submit.send(responseEnvelope(p.task, { stage, work: { [stage]: work[stage] ?? (stage === "understand" ? u : stage === "show" ? sh : stage === "solve" ? so : ch) } }));
  };
  const finished = stages.every((s) => s.status === "done" || s.status === "skipped");
  if (finished) clearDraft(store, p.task);

  return (
    <div data-testid="cl-word-problem" className={card} dir={p.problem.language.dir}>
      <figure className="rounded-lg border border-slate-300 bg-white px-3 py-2">
        <figcaption className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{t("wp.original")}</figcaption>
        <blockquote data-testid="cl-wp-original" lang={p.problem.language.targetLanguage ?? undefined} className="mt-1 text-[15px] font-bold text-slate-900">
          {p.problem.text}
        </blockquote>
      </figure>

      <ol className="mt-3 flex flex-wrap gap-2" aria-label={t("wp.stagesAria")}>
        {stages.map((s, i) => (
          <li
            key={s.id}
            data-stage={s.id}
            data-status={s.status}
            aria-current={s.id === stage && !finished ? "step" : undefined}
            className={`rounded-full px-3 py-1 text-[12px] font-extrabold ${s.id === stage && !finished ? "bg-slate-700 text-white" : "bg-slate-100 text-slate-600"}`}
          >
            {i + 1}. {t(`wp.stage.${s.id}`)}
            {s.status === "done" ? ` ✓ ${t("wp.done")}` : s.status === "skipped" ? ` – ${t("wp.skipped")}` : ""}
          </li>
        ))}
      </ol>

      {finished ? (
        <p data-testid="cl-wp-finished" className="mt-3 text-[13px] font-bold text-slate-700">{t("wp.finished")}</p>
      ) : (
        <fieldset className="mt-3" data-testid={`cl-wp-stage-${stage}`} disabled={submit.busy}>
          <legend>
            <h3 ref={headingRef} tabIndex={-1} className="text-[14px] font-extrabold text-slate-800 focus:outline-none">
              {t(`wp.prompt.${stage}`)}
            </h3>
          </legend>

          {stage === "understand" ? (
            <div className="mt-2 flex flex-col gap-3">
              <div role="radiogroup" aria-label={t("wp.questionPart")}>
                <p className="text-[12px] font-bold text-slate-600">{t("wp.questionPart")}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {anchors.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={u.questionAnchorId === a.id}
                      className={chip(u.questionAnchorId === a.id)}
                      onClick={() => patch("understand", { ...u, questionAnchorId: a.id, notEnoughInfo: false })}
                    >
                      {a.text}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[12px] font-bold text-slate-600" id="cl-wp-facts">{t("wp.factsNeeded")}</p>
                <div className="mt-1 flex flex-wrap gap-2" role="group" aria-labelledby="cl-wp-facts">
                  {anchors.map((a) => {
                    const on = u.factAnchorIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={on}
                        className={chip(on)}
                        onClick={() =>
                          patch("understand", { ...u, factAnchorIds: on ? u.factAnchorIds.filter((x) => x !== a.id) : [...u.factAnchorIds, a.id] })
                        }
                      >
                        {on ? "✓ " : ""}
                        {a.text}
                      </button>
                    );
                  })}
                </div>
              </div>
              {p.allowNotEnoughInfo ? (
                <label className="flex items-center gap-2 text-[13px] font-bold text-slate-700">
                  <input type="checkbox" checked={u.notEnoughInfo} onChange={(e) => patch("understand", { ...u, notEnoughInfo: e.target.checked })} />
                  {t("wp.notEnoughInfo")}
                </label>
              ) : null}
            </div>
          ) : null}

          {stage === "show" ? (
            p.representation ? (
              <div className="mt-2 flex flex-col gap-3">
                <div role="radiogroup" aria-label={t("wp.relation")}>
                  <p className="text-[12px] font-bold text-slate-600">{t("wp.relation")}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {RELATIONS.map((r) => (
                      <button key={r} type="button" role="radio" aria-checked={sh.relation === r} className={chip(sh.relation === r)} onClick={() => patch("show", { ...sh, relation: r })}>
                        {t(`wp.rel.${r}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <ul className="flex flex-col gap-2" aria-label={t("wp.parts")}>
                  {sh.parts.map((part, i) => (
                    <li key={part.id} className="flex flex-wrap items-end gap-2" data-testid="cl-wp-part">
                      <label className="flex-1">
                        <span className="text-[11px] font-bold text-slate-600">{t("wp.partLabel", { n: i + 1 })}</span>
                        <input className={input} value={part.label} onChange={(e) => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, label: e.target.value } : x)) })} />
                      </label>
                      <label className="w-28">
                        <span className="text-[11px] font-bold text-slate-600">{t("wp.partValue", { n: i + 1 })}</span>
                        <input
                          className={input}
                          inputMode="decimal"
                          value={part.unknown ? "" : part.value}
                          disabled={part.unknown}
                          onChange={(e) => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, value: e.target.value } : x)) })}
                        />
                      </label>
                      <label className="flex items-center gap-1 pb-2 text-[12px] font-bold text-slate-700">
                        <input type="checkbox" checked={part.unknown} onChange={(e) => patch("show", { ...sh, parts: sh.parts.map((x) => (x.id === part.id ? { ...x, unknown: e.target.checked } : x)) })} />
                        {t("wp.unknown")}
                      </label>
                      <button type="button" className={ghost} aria-label={t("wp.removePart", { n: i + 1 })} onClick={() => patch("show", { ...sh, parts: sh.parts.filter((x) => x.id !== part.id) })}>
                        {t("remove")}
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={`${ghost} self-start`}
                  disabled={sh.parts.length >= p.representation.maxParts}
                  onClick={() => patch("show", { ...sh, parts: [...sh.parts, { id: `part-${Date.now().toString(36)}-${sh.parts.length}`, label: "", value: "", unknown: false }] })}
                >
                  {t("wp.addPart")}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[13px] font-bold text-slate-600">{t("wp.noRepresentation")}</p>
            )
          ) : null}

          {stage === "solve" ? (
            <div className="mt-2 flex flex-col gap-3">
              {p.strategies.length > 0 ? (
                <div role="radiogroup" aria-label={t("wp.strategy")}>
                  <p className="text-[12px] font-bold text-slate-600">{t("wp.strategy")}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {p.strategies.map((s) => (
                      <button key={s.id} type="button" role="radio" aria-checked={so.strategyId === s.id} className={chip(so.strategyId === s.id)} onClick={() => patch("solve", { ...so, strategyId: s.id })}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {/* Quantity and unit stay together in one group. */}
              <div role="group" aria-label={t("wp.answerGroup")} className="flex flex-wrap items-end gap-2">
                <label className="w-36">
                  <span className="text-[12px] font-bold text-slate-600">{t("wp.answer")}</span>
                  <input data-testid="cl-wp-answer" className={input} inputMode="decimal" value={so.value} onChange={(e) => patch("solve", { ...so, value: e.target.value })} />
                </label>
                {p.unitOptions.length > 0 ? (
                  <label className="w-40">
                    <span className="text-[12px] font-bold text-slate-600">{t("wp.unit")}</span>
                    <select className={input} value={so.unit ?? ""} onChange={(e) => patch("solve", { ...so, unit: e.target.value || null })}>
                      <option value="">{t("wp.pickUnit")}</option>
                      {p.unitOptions.map((u2) => (
                        <option key={u2} value={u2}>
                          {u2}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            </div>
          ) : null}

          {stage === "check" ? (
            <div className="mt-2 flex flex-col gap-3">
              <div role="radiogroup" aria-label={t("wp.makesSense")}>
                <p className="text-[12px] font-bold text-slate-600">{t("wp.makesSense")}</p>
                <div className="mt-1 flex gap-2">
                  {(["yes", "no"] as const).map((v) => (
                    <button key={v} type="button" role="radio" aria-checked={ch.makesSense === v} className={chip(ch.makesSense === v)} onClick={() => patch("check", { ...ch, makesSense: v })}>
                      {t(`wp.sense.${v}`)}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                <span className="text-[12px] font-bold text-slate-600">{t("wp.explain")}</span>
                <textarea className={`${input} mt-1 min-h-16`} value={ch.explanation} onChange={(e) => patch("check", { ...ch, explanation: e.target.value })} />
              </label>
            </div>
          ) : null}

          <button type="button" className={`${btn} mt-3`} disabled={!canSubmit || submit.busy} onClick={onSubmit} data-testid="cl-wp-submit">
            {t("wp.saveStage")}
          </button>
        </fieldset>
      )}
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* sentence composer                                                     */
/* ------------------------------------------------------------------ */

export function ComposerEditor({
  bank,
  allowTyping,
  state,
  dispatch,
  dir,
  lang,
  label,
}: {
  bank: BankToken[];
  allowTyping: boolean;
  state: ComposerState;
  dispatch: React.Dispatch<Parameters<typeof composerReducer>[1]>;
  dir: "ltr" | "rtl";
  lang?: string | null;
  label: string;
}) {
  const t = useTranslations("domain.cl");
  const [selected, setSelected] = React.useState<string | null>(null);
  const tokenRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const [announce, setAnnounce] = React.useState("");
  const sel = selected ? state.tokens.findIndex((x) => x.instanceId === selected) : -1;
  const insertAt = sel >= 0 ? sel + 1 : state.tokens.length;
  const textId = React.useId();

  React.useEffect(() => {
    if (selected && !state.tokens.some((x) => x.instanceId === selected)) setSelected(null);
  }, [selected, state.tokens]);

  const move = (delta: number) => {
    if (sel < 0 || !selected) return;
    const to = sel + delta;
    if (to < 0 || to >= state.tokens.length) return;
    dispatch({ type: "move", instanceId: selected, to });
    setAnnounce(t("composer.moved", { word: state.tokens[sel]!.text, n: to + 1, total: state.tokens.length }));
    requestAnimationFrame(() => tokenRefs.current.get(selected)?.focus());
  };

  const typing = allowTyping && state.method === "typed";
  return (
    <div data-testid="cl-composer" dir={dir} lang={lang ?? undefined}>
      {allowTyping && bank.length > 0 ? (
        <div role="radiogroup" aria-label={t("composer.methodAria")} className="mb-2 flex gap-2">
          {(["chips", "typed"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={state.method === m} className={chip(state.method === m)} onClick={() => dispatch({ type: "setMethod", method: m })}>
              {t(`composer.method.${m}`)}
            </button>
          ))}
        </div>
      ) : null}

      {typing || bank.length === 0 ? (
        <label htmlFor={textId} className="block">
          <span className="text-[12px] font-bold text-slate-600">{label}</span>
          <textarea id={textId} data-testid="cl-composer-text" dir={dir} className={`${input} mt-1 min-h-16`} value={state.text} onChange={(e) => dispatch({ type: "setText", text: e.target.value })} />
        </label>
      ) : (
        <>
          <p className="text-[12px] font-bold text-slate-600" id={`${textId}-l`}>
            {label}
          </p>
          <ol data-testid="cl-composer-line" aria-labelledby={`${textId}-l`} className="mt-1 flex min-h-12 flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-slate-400 bg-white px-2 py-2">
            {state.tokens.length === 0 ? <li className="text-[13px] text-slate-400">{t("composer.empty")}</li> : null}
            {state.tokens.map((tok, i) => (
              <li key={tok.instanceId}>
                <button
                  ref={(el) => {
                    if (el) tokenRefs.current.set(tok.instanceId, el);
                    else tokenRefs.current.delete(tok.instanceId);
                  }}
                  type="button"
                  data-instance={tok.instanceId}
                  aria-pressed={selected === tok.instanceId}
                  aria-label={t("composer.tokenAria", { word: tok.text, n: i + 1, total: state.tokens.length })}
                  className={chip(selected === tok.instanceId)}
                  onClick={() => setSelected((s) => (s === tok.instanceId ? null : tok.instanceId))}
                  onKeyDown={(e) => {
                    if (selected !== tok.instanceId) return;
                    const fwd = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
                    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
                    if (e.key === fwd || e.key === back) {
                      e.preventDefault();
                      move(e.key === fwd ? 1 : -1);
                    } else if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      dispatch({ type: "remove", instanceId: tok.instanceId });
                    }
                  }}
                >
                  {tok.text}
                </button>
              </li>
            ))}
          </ol>
          {sel >= 0 ? (
            <div role="toolbar" aria-label={t("composer.tokenTools")} className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={ghost} disabled={sel === 0} onClick={() => move(-1)}>{t("composer.earlier")}</button>
              <button type="button" className={ghost} disabled={sel === state.tokens.length - 1} onClick={() => move(1)}>{t("composer.later")}</button>
              <button type="button" className={ghost} onClick={() => dispatch({ type: "remove", instanceId: selected! })}>{t("remove")}</button>
            </div>
          ) : null}
          <p className="mt-2 text-[12px] font-bold text-slate-600" id={`${textId}-b`}>
            {sel >= 0 ? t("composer.bankAfter", { word: state.tokens[sel]!.text }) : t("composer.bank")}
          </p>
          <div role="group" aria-labelledby={`${textId}-b`} className="mt-1 flex flex-wrap gap-1.5" data-testid="cl-composer-bank">
            {bank.map((b) => (
              <button
                key={b.tokenId}
                type="button"
                data-token={b.tokenId}
                className={chip(false)}
                onClick={() => {
                  dispatch({ type: "add", token: b, at: insertAt });
                  setAnnounce(t("composer.added", { word: b.text, n: insertAt + 1 }));
                }}
              >
                {b.text}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" className={ghost} disabled={state.history.length === 0} onClick={() => dispatch({ type: "undo" })} data-testid="cl-composer-undo">
          {t("composer.undo")}
        </button>
        <button type="button" className={ghost} disabled={isComposerEmpty(state)} onClick={() => dispatch({ type: "clear" })}>
          {t("composer.clear")}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

function useComposerDraft(task: TaskIdentity | null, saved: ComposerSnapshot | null) {
  const store = useDraftStore();
  const [state, dispatch] = React.useReducer(composerReducer, null, () =>
    initialComposer(task ? loadDraft<ComposerSnapshot>(store, task, saved) : null),
  );
  React.useEffect(() => {
    if (task) saveDraft(store, task, composerSnapshot(state));
  }, [store, task, state]);
  return [state, dispatch] as const;
}

export function SentenceBuilderSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain.cl");
  const p = React.useMemo(() => parseSentence(step.domainTask?.payload), [step.domainTask?.payload]);
  const [state, dispatch] = useComposerDraft(p?.task ?? null, p?.savedWork ?? null);
  const submit = useSubmit(onRespond, p?.task ?? null);
  const [submitted, setSubmitted] = React.useState<string | null>(null);
  if (!p) return <ContentUnavailable />;
  const onSubmit = () => {
    const snap = composerSnapshot(state);
    setSubmitted(snap.text);
    void submit.send(responseEnvelope(p.task, snap));
  };
  return (
    <div data-testid="cl-sentence" data-demand={p.demand} className={card} dir={p.language.dir}>
      <p data-testid="cl-sentence-demand" className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
        {t(`demand.${p.demand}`)}
      </p>
      {p.prompt ? <p className="mt-1 text-[14px] font-extrabold text-slate-800">{p.prompt}</p> : null}
      {p.stimulus?.text ? <p className="mt-1 text-[14px] text-slate-800">{p.stimulus.text}</p> : null}
      {p.stimulus?.imageAlt ? <p className="mt-1 text-[12px] italic text-slate-600">{t("imageDescribed", { alt: p.stimulus.imageAlt })}</p> : null}
      {p.model ? (
        <p data-testid="cl-sentence-model" lang={p.language.targetLanguage ?? undefined} className="mt-2 rounded-md bg-white px-3 py-2 text-[15px] font-bold text-slate-900">
          {p.model}
        </p>
      ) : null}
      {p.clauses.length > 0 ? (
        <ul aria-label={t("clausesAria")} className="mt-2 flex flex-col gap-1">
          {p.clauses.map((c, i) => (
            <li key={i} className="rounded-md bg-white px-3 py-1.5 text-[14px] text-slate-900">{c}</li>
          ))}
        </ul>
      ) : null}
      {p.frame.length > 0 ? (
        <ul aria-label={t("frameAria")} className="mt-2 flex flex-wrap gap-2" data-testid="cl-sentence-frame">
          {p.frame.map((f) => (
            <li key={f.id} data-role={f.role} className="rounded-md border border-dashed border-slate-400 px-2 py-1 text-[12px] font-bold text-slate-600">{f.label}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3">
        <ComposerEditor bank={p.bank} allowTyping={p.allowTyping} state={state} dispatch={dispatch} dir={p.language.dir} lang={p.language.responseLanguage} label={t("composer.yourSentence")} />
      </div>
      <button type="button" className={`${btn} mt-3`} disabled={isComposerEmpty(state) || submit.busy} onClick={onSubmit} data-testid="cl-sentence-submit">
        {t("check")}
      </button>
      {submitted && submit.outcome?.kind === "confirmed" && submit.outcome.receipt.revisionFocus ? (
        <p data-testid="cl-sentence-original" className="mt-2 text-[12px] text-slate-600">
          {t("revision.yourDraft")} <q>{submitted}</q>
        </p>
      ) : null}
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* tense & time                                                          */
/* ------------------------------------------------------------------ */

export function TenseTimeSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain.cl");
  const p = React.useMemo(() => parseTense(step.domainTask?.payload), [step.domainTask?.payload]);
  const [mode, setMode] = React.useState<"select" | "build" | "type">(() => p?.savedWork?.mode ?? p?.responseModes[0] ?? "select");
  const [choiceId, setChoiceId] = React.useState<string | null>(p?.savedWork?.choiceId ?? null);
  const [state, dispatch] = useComposerDraft(p?.task ?? null, p?.savedWork?.composer ?? null);
  const submit = useSubmit(onRespond, p?.task ?? null);
  React.useEffect(() => {
    if (mode === "type" && state.method !== "typed") dispatch({ type: "setMethod", method: "typed" });
    if (mode === "build" && state.method !== "chips") dispatch({ type: "setMethod", method: "chips" });
  }, [mode, state.method, dispatch]);
  if (!p) return <ContentUnavailable />;
  const empty = mode === "select" ? choiceId == null : isComposerEmpty(state);
  const onSubmit = () => {
    void submit.send(
      responseEnvelope(p.task, mode === "select" ? { mode, choiceId, composer: null } : { mode, choiceId: null, composer: composerSnapshot(state) }),
    );
  };
  const markerIdx = p.timeline ? p.timeline.points.findIndex((x) => x.id === p.timeline!.markerId) : -1;
  return (
    <div data-testid="cl-tense" data-demand={p.demand} className={card} dir={p.language.dir}>
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{t(`tense.demand.${p.demand}`)}</p>
      <p className="mt-1 text-[14px] font-bold text-slate-800" lang={p.language.targetLanguage ?? undefined}>{p.scenario}</p>
      <p data-testid="cl-tense-cue" className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[13px] text-indigo-900">
        <span className="font-extrabold">{t("tense.timeClue")}</span>
        <span lang={p.language.targetLanguage ?? undefined}>{p.timeCue.text}</span>
        <span className="font-bold">({p.timeCue.label})</span>
      </p>
      {p.timeline ? (
        <ol data-testid="cl-tense-timeline" aria-label={t("tense.timelineAria")} className="mt-2 flex items-center gap-1">
          {p.timeline.points.map((pt, i) => (
            <li
              key={pt.id}
              aria-current={i === markerIdx ? "true" : undefined}
              className={`flex-1 rounded-md border px-2 py-1 text-center text-[12px] font-bold ${i === markerIdx ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {i === markerIdx ? "● " : ""}
              {pt.label}
              {i === markerIdx ? <span className="sr-only"> {t("tense.eventHere")}</span> : null}
            </li>
          ))}
        </ol>
      ) : null}
      {p.stem ? <p className="mt-2 text-[14px] text-slate-800" lang={p.language.targetLanguage ?? undefined}>{p.stem}</p> : null}

      {p.responseModes.length > 1 ? (
        <div role="radiogroup" aria-label={t("composer.methodAria")} className="mt-2 flex gap-2">
          {p.responseModes.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={chip(mode === m)} onClick={() => setMode(m)}>
              {t(`tense.mode.${m}`)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-2">
        {mode === "select" ? (
          <div role="radiogroup" aria-label={t("tense.choose")} className="flex flex-wrap gap-2">
            {p.choices.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={choiceId === c.id} lang={p.language.targetLanguage ?? undefined} className={chip(choiceId === c.id)} onClick={() => setChoiceId(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
        ) : (
          <ComposerEditor bank={mode === "build" ? p.bank : []} allowTyping={false} state={state} dispatch={dispatch} dir={p.language.dir} lang={p.language.responseLanguage} label={t("composer.yourSentence")} />
        )}
      </div>
      <button type="button" className={`${btn} mt-3`} disabled={empty || submit.busy} onClick={onSubmit} data-testid="cl-tense-submit">
        {t("check")}
      </button>
      <ComponentOutcome busy={submit.busy} outcome={submit.outcome} onRetry={submit.retry} />
    </div>
  );
}
