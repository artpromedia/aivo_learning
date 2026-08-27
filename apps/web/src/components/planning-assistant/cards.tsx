"use client";

/**
 * Planning Assistant — action, question, checklist and diff cards
 * (WS13 Slice 0).
 *
 * Every assistant response renders as exactly ONE action-card kind:
 * info · proposal · persisted · approvalRequired · refusal · failure.
 * "persisted" is only reachable with a server receipt; refusals are typed
 * and honest; nothing here ever fakes success.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AssistantSourceBadge, PersistedReceipt } from "./authority";

export type AssistantActionKind =
  | "info"
  | "proposal"
  | "persisted"
  | "approvalRequired"
  | "refusal"
  | "failure";

export const ASSISTANT_ACTION_KINDS: readonly AssistantActionKind[] = [
  "info",
  "proposal",
  "persisted",
  "approvalRequired",
  "refusal",
  "failure",
];

const KIND_FRAME: Record<AssistantActionKind, string> = {
  info: "border-slate-200 bg-white",
  proposal: "border-violet-200 bg-violet-50/50",
  persisted: "border-emerald-200 bg-white",
  approvalRequired: "border-cyan-200 bg-cyan-50/40",
  refusal: "border-amber-200 bg-amber-50/60",
  failure: "border-red-200 bg-red-50/60",
};

export function AssistantActionCard({
  kind,
  title,
  body,
  receipt,
  children,
}: {
  kind: AssistantActionKind;
  title: string;
  body?: string | null;
  /** REQUIRED for kind="persisted" — no receipt, no success card. */
  receipt?: { version: string | number; at: string; changedCount?: number; href?: string };
  children?: React.ReactNode;
}) {
  const t = useTranslations("assistant.shared.actionCard");
  if (kind === "persisted" && !receipt) {
    // Structural guard: a persisted card without a server receipt is a
    // contract violation — render it as a failure instead of lying.
    kind = "failure";
    body = t("missingReceipt");
  }
  return (
    <section
      data-testid="assistant-action-card"
      data-kind={kind}
      className={`rounded-2xl border p-4 ${KIND_FRAME[kind]}`}
    >
      <header className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <AssistantSourceBadge
          authority={kind === "persisted" ? "human" : kind === "approvalRequired" ? "verified" : "ai"}
        />
      </header>
      {body ? <p className="text-sm text-slate-700">{body}</p> : null}
      {kind === "persisted" && receipt ? (
        <div className="mt-2">
          <PersistedReceipt {...receipt} />
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A structured question — controls first, chat second. */
export function AssistantQuestionCard({
  question,
  options,
  resolved,
  onAnswer,
}: {
  question: string;
  options?: string[];
  resolved?: string | null;
  onAnswer: (answer: string) => void;
}) {
  const t = useTranslations("assistant.shared.question");
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState(!resolved);
  if (resolved && !open) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <span className="truncate text-slate-600">
          {question} — <span className="font-semibold text-emerald-700">{resolved}</span>
        </span>
        <button
          type="button"
          className="shrink-0 font-semibold text-violet-700 underline"
          onClick={() => setOpen(true)}
        >
          {t("change")}
        </button>
      </div>
    );
  }
  return (
    <fieldset
      data-testid="assistant-question"
      className="rounded-2xl border border-violet-200 bg-white p-4"
    >
      <legend className="text-sm font-bold text-slate-900">{question}</legend>
      {options && options.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              className="min-h-11 rounded-full border border-violet-300 px-4 py-1.5 text-sm font-semibold text-violet-800 hover:bg-violet-50"
              onClick={() => onAnswer(option)}
            >
              {option}
            </button>
          ))}
        </div>
      ) : (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) onAnswer(text.trim());
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={question}
            className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-11 rounded-full bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700"
          >
            {t("answer")}
          </button>
        </form>
      )}
    </fieldset>
  );
}

export type FactStatusValue =
  | "present"
  | "inferred_needs_confirmation"
  | "missing"
  | "conflicting"
  | "invalid"
  | "not_applicable";

const FACT_AUTHORITY: Record<FactStatusValue, React.ComponentProps<typeof AssistantSourceBadge>["authority"]> = {
  present: "verified",
  inferred_needs_confirmation: "inferred",
  missing: "missing",
  conflicting: "conflict",
  invalid: "conflict",
  not_applicable: "human",
};

/** The deterministic completeness verdict — server facts, never model claims. */
export function MissingInformationChecklist({
  facts,
}: {
  facts: Array<{ fact: string; status: FactStatusValue; detail: string | null }>;
}) {
  const t = useTranslations("assistant.shared.facts");
  return (
    <ul data-testid="missing-info-checklist" className="flex flex-col gap-1.5">
      {facts.map((f) => (
        <li
          key={f.fact}
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-3 py-1.5 text-sm"
        >
          <span className="font-medium text-slate-800">{t(f.fact)}</span>
          <span className="flex items-center gap-2">
            {f.detail ? <span className="max-w-56 truncate text-xs text-slate-500">{f.detail}</span> : null}
            <AssistantSourceBadge authority={FACT_AUTHORITY[f.status]} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A proposed change set awaiting the HUMAN's explicit Apply. Rendering is
 * from the SERVER's diff; the buttons are the only path forward.
 */
export function ProposalDiff({
  summary,
  entries,
  applying,
  onApply,
  onDiscard,
}: {
  summary: string;
  entries: Array<{ label: string; value: string }>;
  applying?: boolean;
  onApply: () => void;
  onDiscard?: () => void;
}) {
  const t = useTranslations("assistant.shared.proposal");
  return (
    <section
      data-testid="proposal-diff"
      className="rounded-2xl border border-violet-200 bg-white p-4"
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">{t("title")}</h3>
        <AssistantSourceBadge authority="ai" />
      </header>
      <p className="text-sm text-slate-700">{summary}</p>
      {entries.length > 0 ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
          {entries.map((e) => (
            <div key={e.label} className="flex items-baseline gap-1.5">
              <dt className="text-slate-500">{e.label}</dt>
              <dd className="font-semibold text-slate-800">{e.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={applying}
          onClick={onApply}
          className="min-h-11 rounded-full bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
        >
          {applying ? t("applying") : t("apply")}
        </button>
        {onDiscard ? (
          <button
            type="button"
            disabled={applying}
            onClick={onDiscard}
            className="min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t("discard")}
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-slate-500">{t("nothingUntilApply")}</p>
    </section>
  );
}
