"use client";

/**
 * Reusable inline "Help me write" panel for parent and teacher IEP editors.
 *
 * Guarantees:
 *  - Suggestion-only: NEVER sends, signs, consents, or approves anything.
 *  - Manual writing always works even when the writing-assist endpoint or model
 *    is unavailable.
 *  - Preserves original nonempty text on replacement and provides one-click Undo.
 *  - Guards against late responses overwriting subsequent typing or crossing
 *    learner/purpose boundaries (`learnerId`, `purpose`, monotonic `reqSeq`,
 *    and `typingSeq`).
 *  - Clearly labels non-generative/zero-evidence templates as a starter (never
 *    "personalized").
 */
import * as React from "react";
import Link from "next/link";
import { Sparkles, RotateCcw, Check, Pencil, X, AlertTriangle, ExternalLink } from "lucide-react";
import {
  newClientRequestId,
  requestWritingAssist,
  type WritingAssistMode,
  type WritingAssistPurpose,
  type WritingAssistResponseWire,
} from "@/lib/api/iepCanonical";

export interface WritingAssistPanelProps {
  learnerId: string;
  purpose: WritingAssistPurpose;
  /** Who will see what the user submits — shown explicitly beside the field. */
  recipientLabel: string;
  /** Current text inside the bound textarea/input. */
  currentText: string;
  /** Callback to insert or undo wording into the bound editor. */
  onApplyText: (nextText: string) => void;
  /** Optional callback to move focus back to the bound editor after "Edit" or "Use this wording". */
  onFocusEditor?: () => void;
  sectionKey?: string;
  threadRequestId?: string;
  baseVersionId?: string | null;
  language?: string;
  disabled?: boolean;
  /** Optional custom test-id prefix. */
  testIdPrefix?: string;
}

export function WritingAssistPanel({
  learnerId,
  purpose,
  recipientLabel,
  currentText,
  onApplyText,
  onFocusEditor,
  sectionKey,
  threadRequestId,
  baseVersionId,
  language,
  disabled = false,
  testIdPrefix = "writing-assist",
}: WritingAssistPanelProps) {
  const [busyMode, setBusyMode] = React.useState<WritingAssistMode | null>(null);
  const [suggestion, setSuggestion] = React.useState<WritingAssistResponseWire | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [previousText, setPreviousText] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string>("");
  const [staleResponseNotice, setStaleResponseNotice] = React.useState(false);

  const scopeRef = React.useRef({ learnerId, purpose, sectionKey: sectionKey ?? "" });
  const reqSeqRef = React.useRef(0);
  const typingSeqRef = React.useRef(0);
  const lastTextRef = React.useRef(currentText);

  // Track user edits so a late-arriving response never overwrites newer typing.
  React.useEffect(() => {
    if (currentText !== lastTextRef.current) {
      lastTextRef.current = currentText;
      typingSeqRef.current += 1;
    }
  }, [currentText]);

  // Isolate drafts/suggestions completely across learners, sections, and purposes.
  React.useEffect(() => {
    scopeRef.current = { learnerId, purpose, sectionKey: sectionKey ?? "" };
    reqSeqRef.current += 1;
    setBusyMode(null);
    setSuggestion(null);
    setError(null);
    setPreviousText(null);
    setStaleResponseNotice(false);
    setStatusMessage("");
  }, [learnerId, purpose, sectionKey, threadRequestId]);

  const runAssist = async (mode: WritingAssistMode) => {
    if (disabled || busyMode) return;
    const seq = ++reqSeqRef.current;
    const startedTypingSeq = typingSeqRef.current;
    const snapLearner = learnerId;
    const snapPurpose = purpose;
    const snapSection = sectionKey ?? "";

    setBusyMode(mode);
    setError(null);
    setStaleResponseNotice(false);
    setStatusMessage(mode === "make_clearer" ? "Checking clearer wording…" : "Drafting suggested wording…");

    const res = await requestWritingAssist(learnerId, {
      purpose,
      mode,
      currentText,
      sectionKey,
      threadRequestId,
      ...(baseVersionId ? { baseVersionId } : {}),
      ...(language ? { language } : {}),
      requestId: newClientRequestId("wa"),
    });

    // Drop stale response if learner/purpose/section changed or a newer request started.
    if (
      reqSeqRef.current !== seq ||
      scopeRef.current.learnerId !== snapLearner ||
      scopeRef.current.purpose !== snapPurpose ||
      scopeRef.current.sectionKey !== snapSection
    ) {
      return;
    }

    setBusyMode(null);

    if (res.status === "success" && res.data) {
      setSuggestion(res.data);
      if (typingSeqRef.current !== startedTypingSeq) {
        setStaleResponseNotice(true);
      }
      setStatusMessage("Suggested wording is ready to review. Nothing was sent.");
    } else {
      setError(
        "Writing help is temporarily unavailable. Your text is safe — you can keep writing and submit manually.",
      );
      setStatusMessage("Writing help unavailable. You can continue writing manually.");
    }
  };

  const applySuggestion = (focusAfter: boolean) => {
    if (!suggestion) return;
    if (currentText.trim().length > 0 && previousText === null) {
      setPreviousText(currentText);
    }
    lastTextRef.current = suggestion.proposedWording;
    onApplyText(suggestion.proposedWording);
    setStaleResponseNotice(false);
    setStatusMessage("Inserted suggested wording into your draft. Nothing has been sent.");
    if (focusAfter) onFocusEditor?.();
  };

  const undoReplace = () => {
    if (previousText === null) return;
    const restored = previousText;
    setPreviousText(null);
    lastTextRef.current = restored;
    onApplyText(restored);
    setStatusMessage("Restored your earlier wording.");
    onFocusEditor?.();
  };

  const dismiss = () => {
    setSuggestion(null);
    setError(null);
    setStaleResponseNotice(false);
    setStatusMessage("Dismissed writing suggestion.");
  };

  return (
    <div
      className="mt-2.5 rounded-lg border border-default bg-surface/60 p-3"
      data-testid={testIdPrefix}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </span>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-strong">
          Recipient &amp; visibility: <strong className="text-ink">{recipientLabel}</strong>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || busyMode !== null}
            onClick={() => void runAssist("help_write")}
            data-testid={`${testIdPrefix}-help-write`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3 text-xs font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            <Sparkles className="size-3.5 text-action" aria-hidden />
            {busyMode === "help_write" ? "Drafting…" : "Help me write"}
          </button>
          {currentText.trim().length > 0 && (
            <button
              type="button"
              disabled={disabled || busyMode !== null}
              onClick={() => void runAssist("make_clearer")}
              data-testid={`${testIdPrefix}-make-clearer`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3 text-xs font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {busyMode === "make_clearer" ? "Refining…" : "Make this clearer"}
            </button>
          )}
          {previousText !== null && (
            <button
              type="button"
              onClick={undoReplace}
              data-testid={`${testIdPrefix}-undo`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-default bg-card px-3 text-xs font-bold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <RotateCcw className="size-3.5" aria-hidden /> Undo
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}

      {suggestion && (
        <div
          className="mt-3 rounded-md border border-default bg-card p-3.5"
          data-testid={`${testIdPrefix}-suggestion`}
          data-source-kind={suggestion.sourceKind}
          data-personalized={suggestion.personalized ? "true" : "false"}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-subtle bg-surface px-2 py-0.5 text-xs font-bold text-ink">
              {suggestion.sourceKind === "starter"
                ? "Starter (not personalized)"
                : suggestion.sourceKind === "evidence_grounded_starter"
                  ? "Evidence-grounded starter"
                  : "Suggested wording"}
            </span>
            <button
              type="button"
              onClick={dismiss}
              data-testid={`${testIdPrefix}-dismiss`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2.5 text-xs font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              <X className="size-3.5" aria-hidden /> Dismiss
            </button>
          </div>

          {staleResponseNotice && (
            <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950">
              You typed while this suggestion was loading, so your draft was not changed. Choose &ldquo;Use this wording&rdquo; only if you want to replace it.
            </p>
          )}

          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink" data-testid={`${testIdPrefix}-wording`}>
            {suggestion.proposedWording}
          </p>

          {suggestion.references.length > 0 && (
            <div className="mt-2.5 border-t border-subtle pt-2">
              <div className="text-xs font-bold text-muted-strong">Linked records used</div>
              <ul className="mt-1 space-y-1">
                {suggestion.references.map((ref) => (
                  <li key={ref.id} className="text-xs text-ink-2">
                    <span className="font-semibold text-ink">{ref.label}</span>
                    {ref.date ? ` (${ref.date})` : ""} ·{" "}
                    <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-muted-strong">
                      {ref.visibility}
                    </span>
                    <span className="block text-muted">{ref.excerpt}</span>
                    {ref.href && (
                      <Link
                        href={ref.href}
                        className="inline-flex items-center gap-1 font-semibold text-action underline underline-offset-2"
                      >
                        Open source <ExternalLink className="size-3" aria-hidden />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {suggestion.missingEvidence.length > 0 && (
            <div className="mt-2 rounded-md border border-subtle bg-surface px-2.5 py-2 text-xs text-ink-2">
              <strong className="text-ink">Missing or unrecorded evidence: </strong>
              {suggestion.missingEvidence.join(" ")}
            </div>
          )}

          {suggestion.disagreements.length > 0 && (
            <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
              <strong>Attributed differences noted: </strong>
              {suggestion.disagreements.join(" ")}
            </div>
          )}

          <p className="mt-2 text-xs text-muted">{suggestion.disclaimer}</p>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applySuggestion(false)}
              data-testid={`${testIdPrefix}-use`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-4 text-xs font-bold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Check className="size-3.5" aria-hidden /> Use this wording
            </button>
            <button
              type="button"
              onClick={() => applySuggestion(true)}
              data-testid={`${testIdPrefix}-edit`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3.5 text-xs font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Pencil className="size-3.5" aria-hidden /> Edit
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
