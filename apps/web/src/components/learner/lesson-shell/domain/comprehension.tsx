"use client";

/**
 * task-support@v1 surfaces (Claude's backend contract:
 * docs/learning-experience/task-support-handoff.md §16):
 *
 *  - WordProblemSurface   — NOVA-WP@v1 staged workspace (understand → facts →
 *                           represent → strategy → solve → check), original
 *                           wording always visible, server anchors highlighted.
 *  - SentenceBuilderSurface / TenseTimeSurface — LANG-SENT@v1 / LANG-TENSE@v1:
 *                           chip-instance composer, frames, clauses, choices,
 *                           typed alternative; tense time cue + timeline.
 *  - TaskSupports         — only the supports the item declares, each requested
 *                           through POST task-support (the server classifies it).
 *  - TaskOutcomeView      — the server's evidence receipt, or the truthful
 *                           pending / stale / recorded state.
 *
 * Nothing here grades, and a pending offline submission is never a result.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type {
  SentencePayload,
  SentenceToken,
  SupportDescriptor,
  TaskDraftRecord,
  TaskEvidenceReceipt,
  TaskUnderstanding,
  TensePayload,
  WordProblemPayload,
} from "@aivo/lesson-shell";
import type { DomainTaskCtx } from "./index";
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
  composerReducer,
  composerResponse,
  composerDraft,
  initialComposer,
  isComposerEmpty,
  type ComposerAction,
  type ComposerDraft,
  type ComposerState,
} from "@/lib/comprehension-language/composer";
import { classifyTaskOutcome, learnerDimensions, type TaskOutcome } from "@/lib/comprehension-language/receipt";
import { BAR_FIELDS, BAR_KINDS, emptyBar, getBarField, num, setBarField, typedMethod, type Bar, type WpWork } from "@/lib/comprehension-language/wordProblem";
import { browserDraftStore, clearDraft, loadDraft, saveLocalDraft, type DraftStore, type LoadedDraft } from "@/lib/comprehension-language/drafts";

const btn =
  "rounded-full bg-slate-700 px-4 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";
const ghost =
  "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-extrabold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";
const card = "rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3";
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500";
const chip = (on: boolean) =>
  `rounded-lg border px-3 py-1.5 text-[14px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-40 ${
    on ? "border-slate-700 bg-slate-700 text-white" : "border-slate-300 bg-white text-slate-800"
  }`;
const legendCls = "text-[13px] font-extrabold text-slate-800";

/* ------------------------------------------------------------------ */
/* shared plumbing                                                      */
/* ------------------------------------------------------------------ */

function ContentUnavailable() {
  const t = useTranslations("domain.cl");
  return (
    <p role="status" className={card}>
      {t("contentUnavailable")}
    </p>
  );
}

type ShownDraft = "saved" | "local" | "conflict";
type DraftState = "idle" | ShownDraft;

/** Server draft wins; a local copy bridges offline. Saves are debounced PUTs with baseRevision. */
function useTaskDraft<D extends Record<string, unknown>>(ctx: DomainTaskCtx, ref: TaskRef) {
  const store = React.useMemo<DraftStore>(() => browserDraftStore(), []);
  const pv = ctx.task?.planVersion ?? null;
  const [loaded] = React.useState<LoadedDraft | null>(() => loadDraft(store, ref, pv, ctx.task?.resume?.drafts?.[ref.stepId]));
  const revision = React.useRef(loaded?.revision ?? 0);
  const [state, setState] = React.useState<DraftState>("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDraft = ctx.task?.saveDraft;
  const save = React.useCallback(
    (draft: D, stage: TaskDraftRecord["stage"] = null) => {
      saveLocalDraft(store, ref, pv, { draft, stage, revision: revision.current });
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
    [store, ref, pv, saveDraft],
  );
  React.useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const clear = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    clearDraft(store, ref, pv);
  }, [store, ref, pv]);
  return { initial: (loaded?.draft ?? null) as D | null, initialStage: loaded?.stage ?? null, state, save, clear };
}

function DraftNote({ state }: { state: DraftState }) {
  const tt = useTranslations("domain.cl.ts");
  const shown: ShownDraft | null = state === "idle" ? null : state;
  if (!shown) return null;
  return (
    <p role="status" className="mt-1 text-[12px] text-slate-500">
      {tt(`draft.${shown}`)}
    </p>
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
      // Bound to the CURRENT plan version: after a stale refusal the shell
      // re-read the session, so a resend carries a fresh binding.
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

const STATUS_GLYPH: Record<string, string> = { demonstrated: "✓", not_demonstrated: "↻", uncertain: "?" };

function ReceiptView({ receipt, feedback }: { receipt: TaskEvidenceReceipt; feedback: string | null }) {
  const t = useTranslations("domain.cl");
  const tt = useTranslations("domain.cl.ts");
  const headline = receipt.clarification ? tt(`clarification.${receipt.clarification.reason}`) : tt(`result.${receipt.result}`);
  const rows = learnerDimensions(receipt);
  return (
    <div role="status" aria-live="polite" className={card}>
      <p className="text-[14px] font-extrabold text-slate-800">{headline}</p>
      {feedback ? <p className="mt-1 text-[14px] text-slate-700">{feedback}</p> : null}
      {rows.length ? (
        <ul className="mt-2 space-y-1 text-[13px] text-slate-700">
          {rows.map((d) => (
            <li key={d.dimension}>
              <span aria-hidden="true">{STATUS_GLYPH[d.status] ?? "·"} </span>
              <span className="font-bold">{tt.has(`dimension.${d.dimension}`) ? tt(`dimension.${d.dimension}`) : t("dimension.other")}</span>
              {": "}
              {tt(`status.${d.status}`)}
              {d.independence !== "independent" ? ` · ${tt("withHelp")}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function TaskOutcomeView({ busy, outcome, onRetry }: { busy: boolean; outcome: TaskOutcome | null; onRetry: () => void }) {
  const t = useTranslations("domain.cl");
  const tt = useTranslations("domain.cl.ts");
  if (busy) {
    return (
      <p role="status" aria-live="polite" className="mt-2 text-[13px] text-slate-600">
        {t("state.submitting")}
      </p>
    );
  }
  if (!outcome) return null;
  if (outcome.kind === "receipt") return <ReceiptView receipt={outcome.receipt} feedback={outcome.feedback} />;
  const body =
    outcome.kind === "not_sent"
      ? t("state.notSent")
      : outcome.kind === "pending_sync"
        ? t("state.pendingSync")
        : outcome.kind === "stale_binding"
          ? tt("stale")
          : outcome.kind === "recorded"
            ? tt("recordedNoReceipt")
            : t("state.retriable");
  return (
    <div role="status" aria-live="polite" className={`${card} mt-2 text-[13px] text-slate-700`}>
      {body}
      {outcome.kind === "error" ? (
        <button type="button" className={`${ghost} ms-2`} onClick={onRetry}>
          {t("retry")}
        </button>
      ) : null}
    </div>
  );
}

/** The ORIGINAL wording, with the server's anchors marked (never rewritten). */
function PromptText({ text, understanding }: { text: string; understanding: TaskUnderstanding | null }) {
  const pieces = promptPieces(text, understanding);
  return (
    <p className="text-[16px] leading-relaxed text-slate-900">
      {pieces.map((p, i) =>
        p.demand ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 text-slate-900 underline decoration-dotted underline-offset-4">
            {p.text}
          </mark>
        ) : p.question ? (
          <strong key={i}>{p.text}</strong>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        ),
      )}
    </p>
  );
}

const isReadSupport = (s: SupportDescriptor) => s.category === "read_aloud" || s.category === "repeat";

/**
 * The item's declared supports, labelled with the server's own copy. Each is
 * requested through POST task-support; the server classifies and records it.
 * Read-aloud is access: it is spoken even when the route is unavailable, and
 * never offered when the construct is reading (`readAloud: "not_permitted"`).
 */
export function TaskSupports({
  ctx,
  taskRef,
  supports,
  readText,
  lang,
}: {
  ctx: DomainTaskCtx;
  taskRef: TaskRef;
  supports: readonly SupportDescriptor[];
  readText: string;
  lang: string | null;
}) {
  const t = useTranslations("domain.cl");
  const tt = useTranslations("domain.cl.ts");
  const [served, setServed] = React.useState<Array<{ id: string; text: string }>>([]);
  const [pending, setPending] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const allowRead = readAloudPermitted(ctx.step) && !!ctx.readAloud;
  const list = supports.filter((s) => (isReadSupport(s) ? allowRead : true));
  if (!list.length) return null;
  const ask = async (s: SupportDescriptor) => {
    const binding = bindingOf(taskRef, ctx.task?.planVersion ?? null);
    const request = ctx.task?.requestSupport;
    setNote(null);
    let outcome: Awaited<ReturnType<NonNullable<typeof request>>> | null = null;
    if (binding && request) {
      setPending(s.id);
      outcome = await request({ stepId: taskRef.stepId, supportId: s.id, binding });
      setPending(null);
    }
    if (isReadSupport(s)) {
      ctx.readAloud?.(readText, lang ? { lang } : undefined);
      return;
    }
    if (!outcome || outcome.kind !== "served") {
      setNote(outcome?.kind === "stale" ? tt("stale") : t("supports.unavailable"));
      return;
    }
    const content = outcome.served.support.content;
    if (content) setServed((m) => (m.some((x) => x.id === s.id) ? m : [...m, { id: s.id, text: content }]));
  };
  return (
    <div className={`${card} mt-3`} role="group" aria-label={t("supports.aria")}>
      <div className="flex flex-wrap gap-2">
        {list.map((s) => (
          <button key={s.id} type="button" className={ghost} disabled={pending === s.id} onClick={() => void ask(s)}>
            {s.label}
          </button>
        ))}
      </div>
      {served.map((s) => (
        <p key={s.id} className="mt-2 text-[14px] text-slate-800">
          {s.text}
        </p>
      ))}
      {note ? (
        <p role="status" className="mt-1 text-[12px] text-slate-600">
          {note}
        </p>
      ) : null}
      <p className="mt-1 text-[11px] text-slate-500">{t("supports.noted")}</p>
    </div>
  );
}

function Choices({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: ReadonlyArray<{ id: string; text: string }>;
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset className="mt-2">
      <legend className={legendCls}>{legend}</legend>
      <div className="mt-1 flex flex-col gap-1">
        {options.map((o) => (
          <label key={o.id} className="flex items-center gap-2 text-[14px] text-slate-800">
            <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} />
            {o.text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}


/* ------------------------------------------------------------------ */
/* NOVA-WP@v1                                                           */
/* ------------------------------------------------------------------ */


export function WordProblemSurface(ctx: DomainTaskCtx) {
  const task = React.useMemo(() => parseWordProblemStep(ctx.step), [ctx.step]);
  if (!task) return <ContentUnavailable />;
  return <WordProblemWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={ctx} task={task} />;
}

function WordProblemWorkspace({ ctx, task }: { ctx: DomainTaskCtx; task: TaskStep<WordProblemPayload> }) {
  const t = useTranslations("domain.cl");
  const tt = useTranslations("domain.cl.ts");
  const p = task.payload;
  const stages = p.stages;
  const draft = useTaskDraft<{ response: WpWork }>(ctx, task.ref);
  const start = draft.initialStage ?? task.binding?.entryStage ?? stages[0];
  const [stage, setStage] = React.useState(() => Math.max(0, stages.indexOf(start as (typeof stages)[number])));
  const [work, setWork] = React.useState<WpWork>(() => draft.initial?.response ?? {});
  const { busy, outcome, submit, retry } = useTaskSubmit(ctx, task.ref, draft.clear);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const current = stages[stage]!;
  const last = stage === stages.length - 1;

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
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  const understanding = p.problem.text === ctx.step.prompt ? task.understanding : null;
  const qty = new Map((work.facts?.quantities ?? []).map((q) => [q.segmentId, q]));
  const irrelevant = new Set(work.facts?.irrelevantSegmentIds ?? []);
  const setFacts = (f: NonNullable<WpWork["facts"]>) => update({ facts: { ...work.facts, ...f } });
  const unitSelect = (value: string | null | undefined, onChange: (u: string | null) => void, label: string) =>
    (p.units ?? []).length ? (
      <label className="block">
        <span className="sr-only">{label}</span>
        <select className={input} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{t("wp.pickUnit")}</option>
          {(p.units ?? []).map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  let body: React.ReactNode = null;
  if (current === "understand") {
    const segs = new Set(work.understand?.segmentIds ?? []);
    body = (
      <>
        {p.questionChoices?.length ? (
          <Choices
            legend={t("wp.prompt.understand")}
            name={`${task.ref.stepId}-q`}
            options={p.questionChoices}
            value={work.understand?.choiceId}
            onChange={(id) => update({ understand: { ...work.understand, choiceId: id } })}
          />
        ) : null}
        <fieldset className="mt-3">
          <legend className={legendCls}>{t("wp.questionPart")}</legend>
          <div className="mt-1 flex flex-col gap-1">
            {p.problem.segments.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  checked={segs.has(s.id)}
                  onChange={() => {
                    const n = new Set(segs);
                    if (n.has(s.id)) n.delete(s.id);
                    else n.add(s.id);
                    update({ understand: { ...work.understand, segmentIds: [...n] } });
                  }}
                />
                {s.text}
              </label>
            ))}
          </div>
        </fieldset>
      </>
    );
  } else if (current === "facts") {
    body = (
      <fieldset className="mt-2">
        <legend className={legendCls}>{tt("wp.factsPrompt")}</legend>
        <div className="mt-1 space-y-2">
          {p.problem.segments.map((s) => {
            const q = qty.get(s.id);
            const setQ = (value: number | null, unit: string | null | undefined) => {
              const rest = (work.facts?.quantities ?? []).filter((x) => x.segmentId !== s.id);
              setFacts({ quantities: value == null ? rest : [...rest, { segmentId: s.id, value, ...(unit ? { unit } : {}) }] });
            };
            return (
              <div key={s.id} className="rounded-lg border border-slate-200 bg-white p-2">
                <p className="text-[14px] text-slate-800">{s.text}</p>
                <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-[12px] font-bold text-slate-600">{tt("wp.number")}</span>
                    <input className={input} inputMode="decimal" value={q?.value ?? ""} onChange={(e) => setQ(num(e.target.value), q?.unit)} />
                  </label>
                  {unitSelect(q?.unit, (u) => setQ(q?.value ?? null, u), t("wp.unit"))}
                  <label className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={irrelevant.has(s.id)}
                      onChange={() => {
                        const n = new Set(irrelevant);
                        if (n.has(s.id)) n.delete(s.id);
                        else n.add(s.id);
                        setFacts({ irrelevantSegmentIds: [...n] });
                      }}
                    />
                    {tt("wp.notNeeded")}
                  </label>
                </div>
              </div>
            );
          })}
        </div>
        {p.allowNotEnoughInfo ? (
          <label className="mt-2 flex items-center gap-2 text-[14px]">
            <input type="checkbox" checked={!!work.facts?.missingInfo} onChange={(e) => setFacts({ missingInfo: e.target.checked })} />
            {t("wp.notEnoughInfo")}
          </label>
        ) : null}
      </fieldset>
    );
  } else if (current === "represent") {
    const rep = work.represent;
    body = (
      <>
        <Choices
          legend={tt("wp.representPrompt")}
          name={`${task.ref.stepId}-rep`}
          options={p.representations.map((r) => ({ id: r, text: tt(`wp.rep.${r}`) }))}
          value={rep?.kind}
          onChange={(k) => update({ represent: { kind: k as NonNullable<WpWork["represent"]>["kind"] } })}
        />
        {rep?.kind === "equation" ? (
          <label className="mt-2 block">
            <span className={legendCls}>{tt("wp.equations")}</span>
            <textarea
              className={input}
              rows={2}
              value={(rep.equations ?? []).join("\n")}
              onChange={(e) => update({ represent: { ...rep, equations: e.target.value.split("\n").filter((l) => l.trim()).slice(0, 4) } })}
            />
          </label>
        ) : rep?.kind === "bar_model" ? (
          <div className="mt-2">
            <Choices
              legend={tt("wp.barKind")}
              name={`${task.ref.stepId}-bar`}
              options={BAR_KINDS.map((k) => ({ id: k, text: tt(`wp.bar.${k}`) }))}
              value={rep.bar?.kind}
              onChange={(k) => update({ represent: { ...rep, bar: emptyBar(k as Bar["kind"]) } })}
            />
            {rep.bar ? (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {BAR_FIELDS[rep.bar.kind].map(({ field: f, key: fk }) => (
                  <label key={f} className="block">
                    <span className="text-[12px] font-bold text-slate-600">{tt(`wp.barField.${fk}`)}</span>
                    <input
                      className={input}
                      inputMode="decimal"
                      value={getBarField(rep.bar!, f) ?? ""}
                      onChange={(e) => update({ represent: { ...rep, bar: setBarField(rep.bar!, f, num(e.target.value)) } })}
                    />
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        ) : rep ? (
          <p className="mt-2 text-[13px] text-slate-600">{tt("wp.repOwn")}</p>
        ) : null}
      </>
    );
  } else if (current === "strategy") {
    body = p.strategyChoices?.length ? (
      <Choices
        legend={t("wp.strategy")}
        name={`${task.ref.stepId}-st`}
        options={p.strategyChoices}
        value={work.strategy?.choiceId}
        onChange={(id) => update({ strategy: { choiceId: id } })}
      />
    ) : null;
  } else if (current === "solve") {
    const s = work.solve ?? {};
    body = (
      <fieldset className="mt-2">
        <legend className={legendCls}>{t("wp.prompt.solve")}</legend>
        <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="text-[12px] font-bold text-slate-600">{t("wp.answer")}</span>
            <input className={input} inputMode="decimal" value={s.value ?? ""} disabled={!!s.notEnoughInfo} onChange={(e) => update({ solve: { ...s, value: num(e.target.value) } })} />
          </label>
          {unitSelect(s.unit, (u) => update({ solve: { ...s, unit: u } }), t("wp.unit"))}
        </div>
        {p.allowNotEnoughInfo ? (
          <label className="mt-2 flex items-center gap-2 text-[14px]">
            <input type="checkbox" checked={!!s.notEnoughInfo} onChange={(e) => update({ solve: { ...s, notEnoughInfo: e.target.checked, ...(e.target.checked ? { value: null } : {}) } })} />
            {t("wp.notEnoughInfo")}
          </label>
        ) : null}
      </fieldset>
    );
  } else if (current === "check") {
    const c = work.check ?? {};
    body = (
      <>
        {p.checkChoices?.length ? (
          <Choices legend={t("wp.prompt.check")} name={`${task.ref.stepId}-c`} options={p.checkChoices} value={c.choiceId} onChange={(id) => update({ check: { ...c, choiceId: id } })} />
        ) : null}
        <label className="mt-2 block">
          <span className={legendCls}>{t("wp.explain")}</span>
          <textarea
            className={input}
            rows={2}
            value={c.explanation?.text ?? ""}
            onChange={(e) => {
              const text = e.target.value;
              const { explanation: _drop, ...rest } = c;
              update({ check: text.trim() ? { ...rest, explanation: { text } } : rest });
            }}
          />
        </label>
      </>
    );
  }

  return (
    <section className="mt-3 space-y-3" aria-label={t("wp.original")}>
      <div className={card}>
        <p className="text-[12px] font-extrabold uppercase tracking-wide text-slate-500">{t("wp.original")}</p>
        <PromptText text={p.problem.text} understanding={understanding} />
      </div>
      <TaskSupports ctx={ctx} taskRef={task.ref} supports={p.supports} readText={p.problem.text} lang={p.language.instruction} />
      <nav aria-label={t("wp.stagesAria")}>
        <ol className="flex flex-wrap gap-2">
          {stages.map((s, i) => (
            <li key={s}>
              <button type="button" className={chip(i === stage)} aria-current={i === stage ? "step" : undefined} onClick={() => go(i)}>
                {i + 1}. {tt(`wp.stage.${s}`)}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className={card}>
        <h3 ref={headingRef} tabIndex={-1} className="rounded text-[15px] font-extrabold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          {tt(`wp.stage.${current}`)}
        </h3>
        {body}
        <div className="mt-3 flex flex-wrap gap-2">
          {stage > 0 ? (
            <button type="button" className={ghost} onClick={() => go(stage - 1)}>
              {tt("back")}
            </button>
          ) : null}
          {last ? (
            <button type="button" className={btn} disabled={busy} onClick={() => void submit({ ...work, method: typedMethod(work), presentationId: "original" })}>
              {t("check")}
            </button>
          ) : (
            <button type="button" className={btn} onClick={() => go(stage + 1)}>
              {tt("next")}
            </button>
          )}
        </div>
        <DraftNote state={draft.state} />
      </div>
      <TaskOutcomeView busy={busy} outcome={outcome} onRetry={retry} />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* LANG-SENT@v1 / LANG-TENSE@v1                                         */
/* ------------------------------------------------------------------ */

export function ComposerEditor({
  state,
  dispatch,
  bank,
  canTokens,
  canText,
}: {
  state: ComposerState;
  dispatch: React.Dispatch<ComposerAction>;
  bank: readonly SentenceToken[];
  canTokens: boolean;
  canText: boolean;
}) {
  const t = useTranslations("domain.cl.composer");
  const tRoot = useTranslations("domain.cl");
  const [announce, setAnnounce] = React.useState("");
  const placed = new Set(state.tokens.map((x) => x.instanceId));
  const typed = state.method === "text" || !canTokens;
  const total = state.tokens.length;
  return (
    <div className="mt-3">
      {canTokens && canText ? (
        <div role="radiogroup" aria-label={t("methodAria")} className="flex flex-wrap gap-2">
          <button type="button" role="radio" aria-checked={!typed} className={chip(!typed)} onClick={() => dispatch({ type: "setMethod", method: "tokens" })}>
            {t("method.chips")}
          </button>
          <button type="button" role="radio" aria-checked={typed} className={chip(typed)} onClick={() => dispatch({ type: "setMethod", method: "text" })}>
            {t("method.typed")}
          </button>
        </div>
      ) : null}
      {typed ? (
        <label className="mt-2 block">
          <span className={legendCls}>{t("yourSentence")}</span>
          <textarea className={input} rows={2} value={state.text} onChange={(e) => dispatch({ type: "setText", text: e.target.value })} />
        </label>
      ) : (
        <>
          <p className={`${legendCls} mt-2`}>{t("yourSentence")}</p>
          <ol aria-label={t("yourSentence")} className="mt-1 flex min-h-[44px] flex-wrap gap-2 rounded-lg border border-dashed border-slate-300 bg-white p-2">
            {total === 0 ? (
              <li className="text-[13px] text-slate-500">{t("empty")}</li>
            ) : (
              state.tokens.map((tok, i) => (
                <li key={tok.instanceId} className="flex items-center gap-1" aria-label={t("tokenAria", { word: tok.text, n: i + 1, total })}>
                  <span className={chip(true)}>{tok.text}</span>
                  <span role="group" aria-label={t("tokenTools")} className="flex gap-1">
                    <button
                      type="button"
                      className={ghost}
                      disabled={i === 0}
                      onClick={() => {
                        dispatch({ type: "move", instanceId: tok.instanceId, to: i - 1 });
                        setAnnounce(t("moved", { word: tok.text, n: i, total }));
                      }}
                    >
                      {t("earlier")}
                    </button>
                    <button
                      type="button"
                      className={ghost}
                      disabled={i === total - 1}
                      onClick={() => {
                        dispatch({ type: "move", instanceId: tok.instanceId, to: i + 1 });
                        setAnnounce(t("moved", { word: tok.text, n: i + 2, total }));
                      }}
                    >
                      {t("later")}
                    </button>
                    <button type="button" className={ghost} onClick={() => dispatch({ type: "remove", instanceId: tok.instanceId })}>
                      {tRoot("remove")}
                    </button>
                  </span>
                </li>
              ))
            )}
          </ol>
          <div role="group" aria-label={t("bank")} className="mt-2 flex flex-wrap gap-2">
            {bank.map((b) => (
              <button
                key={b.id}
                type="button"
                className={chip(false)}
                disabled={placed.has(b.id)}
                onClick={() => {
                  dispatch({ type: "add", token: b });
                  setAnnounce(t("added", { word: b.text, n: total + 1 }));
                }}
              >
                {b.text}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={ghost} disabled={state.history.length === 0} onClick={() => dispatch({ type: "undo" })}>
          {t("undo")}
        </button>
        <button type="button" className={ghost} onClick={() => dispatch({ type: "clear" })}>
          {t("clear")}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

type LangDraft = { composer?: ComposerDraft; choiceId?: string; connectiveId?: string; slots?: Record<string, string> };

export function SentenceBuilderSurface(ctx: DomainTaskCtx) {
  const task = React.useMemo(() => parseSentenceStep(ctx.step), [ctx.step]);
  if (!task) return <ContentUnavailable />;
  return <LanguageWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={ctx} task={task} />;
}

export function TenseTimeSurface(ctx: DomainTaskCtx) {
  const task = React.useMemo(() => parseTenseStep(ctx.step), [ctx.step]);
  if (!task) return <ContentUnavailable />;
  return <LanguageWorkspace key={`${task.ref.itemKey}@${task.ref.itemVersion}`} ctx={ctx} task={task} />;
}

function LanguageWorkspace({ ctx, task }: { ctx: DomainTaskCtx; task: TaskStep<SentencePayload | TensePayload> }) {
  const t = useTranslations("domain.cl");
  const tt = useTranslations("domain.cl.ts");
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
  const canSend = isChoice ? !!choiceId : isFrame ? slotIds.every((id) => (slots[id] ?? "").trim()) : !isComposerEmpty(composer);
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
    <section className="mt-3 space-y-3">
      <div className={card}>
        <PromptText text={p.prompt} understanding={understanding} />
        {p.stimulus.imageRef && p.stimulus.alt ? <p className="mt-2 text-[14px] text-slate-700">{t("imageDescribed", { alt: p.stimulus.alt })}</p> : null}
        {p.stimulus.text ? <p className="mt-2 text-[14px] text-slate-700">{p.stimulus.text}</p> : null}
        {p.model ? (
          <p className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[14px]">
            <span className="font-extrabold">{tt("model")} </span>
            {p.model.text}
          </p>
        ) : null}
        {tense ? (
          <div className="mt-2">
            {tense.time.cue ? (
              <p className="text-[14px]">
                <span className="font-extrabold">{t("tense.timeClue")} </span>
                {tense.time.cue}
              </p>
            ) : null}
            {tense.time.timeline?.length ? (
              <ol aria-label={t("tense.timelineAria")} className="mt-1 flex flex-wrap gap-2">
                {tense.time.timeline.map((m) => (
                  <li key={m.id} className={`${chip(m.when === tense.target.reference)} cursor-default`}>
                    {m.label}
                    {m.when === tense.target.reference ? <span className="sr-only"> {t("tense.eventHere")}</span> : null}
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : null}
      </div>
      <TaskSupports ctx={ctx} taskRef={task.ref} supports={p.supports} readText={readText} lang={p.language.instruction} />
      <div className={card}>
        {p.clauses?.length ? (
          <ul aria-label={t("clausesAria")} className="space-y-1 text-[14px]">
            {p.clauses.map((c) => (
              <li key={c.id}>{c.text}</li>
            ))}
          </ul>
        ) : null}
        {p.connectives?.length ? (
          <Choices legend={tt("connective")} name={`${task.ref.stepId}-conn`} options={p.connectives} value={connectiveId} onChange={setConnectiveId} />
        ) : null}
        {isChoice ? (
          <Choices legend={t("tense.choose")} name={`${task.ref.stepId}-ch`} options={p.choices!} value={choiceId} onChange={setChoiceId} />
        ) : isFrame ? (
          <div role="group" aria-label={t("frameAria")} className="mt-2 flex flex-wrap items-center gap-2 text-[15px]">
            {p.frame!.parts.map((part, i) =>
              part.kind === "text" ? (
                <span key={i}>{part.text}</span>
              ) : (
                <label key={part.id} className="inline-block">
                  <span className="sr-only">{tt(`guide.${part.guide ?? "blank"}`)}</span>
                  <input
                    className={`${input} w-32`}
                    placeholder={tt(`guide.${part.guide ?? "blank"}`)}
                    value={slots[part.id] ?? ""}
                    onChange={(e) => setSlots((s) => ({ ...s, [part.id]: e.target.value }))}
                  />
                </label>
              ),
            )}
          </div>
        ) : canTokens || canText ? (
          <ComposerEditor state={composer} dispatch={dispatch} bank={bank} canTokens={canTokens} canText={canText} />
        ) : (
          <p className="text-[13px] text-slate-600">{tt("noMethod")}</p>
        )}
        <div className="mt-3">
          <button type="button" className={btn} disabled={busy || !canSend} onClick={send}>
            {t("check")}
          </button>
        </div>
        <DraftNote state={draft.state} />
      </div>
      <TaskOutcomeView busy={busy} outcome={outcome} onRetry={retry} />
    </section>
  );
}
