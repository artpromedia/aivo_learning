import * as React from "react";
import { X } from "lucide-react";
import type { EvidenceRef, ProvenanceLabel } from "@aivo/iep-contracts";
import { getEvidencePreview, type EvidencePreviewWire } from "@/lib/api/iepCanonical";
import { Pill } from "./Pill";
import { PROVENANCE_META } from "./tokens";
import { CITATION_CAVEAT } from "./AgentResponseCard";

/**
 * Right-rail evidence drawer (03-agent-spec.md three-panel layout, 312px on
 * desktop). Each citation resolves through the AUTHORIZED evidence-preview
 * route (`GET /api/iep/evidence/:kind/:id`) into a real dated excerpt with
 * the source's facts — never a fabricated summary. Wire truth: the preview
 * carries no navigable deep-link href, so "Open source" opens the resolved
 * source facts (title, location, date, version) inline. Honest states:
 * loading / denied / unavailable / error-with-retry. Closes on Escape and
 * restores focus to the invoking citation button
 * (06-accessibility-localization.md dialog rule).
 */
export function EvidenceDrawer({
  cites,
  learnerId,
  provenance,
  onClose,
  restoreFocusRef,
}: {
  cites: EvidenceRef[] | null;
  /** Scope for the authorized preview resolution. */
  learnerId?: string;
  /** The provenance label of the answer segment these citations back, when known. */
  provenance?: ProvenanceLabel | null;
  onClose: () => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    if (cites) headingRef.current?.focus();
  }, [cites]);

  React.useEffect(() => {
    if (!cites) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        restoreFocusRef?.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [cites, onClose, restoreFocusRef]);

  if (!cites) {
    return (
      <aside aria-label="Evidence" className="hidden w-full p-3.5 text-[12.5px] text-muted lg:block">
        Select a citation to see its evidence here.
      </aside>
    );
  }

  return (
    <aside aria-label="Evidence" role="region" className="flex h-full flex-col gap-3 border-l border-default bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <h2 ref={headingRef} tabIndex={-1} className="text-[13px] font-extrabold text-ink outline-none">
          Evidence
        </h2>
        <button
          type="button"
          aria-label="Close evidence drawer"
          className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
          onClick={() => {
            onClose();
            restoreFocusRef?.current?.focus();
          }}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <ul className="space-y-2">
        {cites.map((c, i) => (
          <li key={`${c.kind}-${c.evidenceId}-${i}`}>
            <DrawerEvidenceItem cite={c} learnerId={learnerId} provenance={provenance ?? null} />
          </li>
        ))}
      </ul>
      <p className="text-[12px] leading-relaxed text-muted">{CITATION_CAVEAT}</p>
    </aside>
  );
}

type PreviewState =
  | { phase: "no_learner" }
  | { phase: "loading" }
  | { phase: "loaded"; preview: EvidencePreviewWire }
  | { phase: "denied" }
  | { phase: "error" };

/**
 * One citation card: date + provenance pill + excerpt, with an explicit
 * "Open source" disclosure for the source's full resolved facts
 * (IMPLEMENTATION-MAP fidelity check 2).
 */
function DrawerEvidenceItem({
  cite,
  learnerId,
  provenance,
}: {
  cite: EvidenceRef;
  learnerId?: string;
  provenance: ProvenanceLabel | null;
}) {
  const [state, setState] = React.useState<PreviewState>(learnerId ? { phase: "loading" } : { phase: "no_learner" });
  const [sourceOpen, setSourceOpen] = React.useState(false);
  const detailId = React.useId();
  const seqRef = React.useRef(0);

  const load = React.useCallback(async () => {
    if (!learnerId) return;
    const seq = ++seqRef.current;
    setState({ phase: "loading" });
    const result = await getEvidencePreview(cite.kind, cite.evidenceId, learnerId);
    if (seq !== seqRef.current) return;
    if (result.status === "success" && result.data) setState({ phase: "loaded", preview: result.data });
    else if (result.error?.code === "SVC_403") setState({ phase: "denied" });
    else setState({ phase: "error" });
  }, [cite.kind, cite.evidenceId, learnerId]);

  React.useEffect(() => {
    setSourceOpen(false);
    void load();
  }, [load]);

  const loaded = state.phase === "loaded" ? state.preview : null;

  return (
    <div className="rounded-input border border-default bg-card p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {provenance && <Pill visual={PROVENANCE_META[provenance]} />}
        <span className="text-[12px] font-extrabold text-ink-2">{cite.kind.replace(/_/g, " ")}</span>
        {loaded?.observedAt && (
          <span className="ml-auto text-[11.5px] font-semibold text-muted">
            {new Date(loaded.observedAt).toLocaleDateString()}
          </span>
        )}
      </div>

      {state.phase === "loading" && (
        <p role="status" className="mt-1.5 text-[12px] font-bold text-muted">
          Loading evidence…
        </p>
      )}
      {state.phase === "denied" && (
        <p className="mt-1.5 text-[12px] text-ink-2">
          You don&apos;t have permission to view this evidence. The citation itself remains part of the record.
        </p>
      )}
      {state.phase === "no_learner" && (
        <p className="mt-1.5 text-[12px] text-muted">Evidence preview is unavailable in this view.</p>
      )}
      {state.phase === "error" && (
        <div className="mt-1.5 flex items-center gap-2.5">
          <p className="text-[12px] text-ink-2">The evidence preview could not be loaded.</p>
          <button
            type="button"
            className="min-h-[32px] rounded-[8px] border border-default px-2.5 py-1 text-[11.5px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            onClick={() => void load()}
          >
            Try again
          </button>
        </div>
      )}

      {loaded && (
        <>
          {loaded.excerpt ? (
            <p className="mt-1.5 rounded-[8px] bg-surface px-2.5 py-2 text-[12.5px] italic leading-relaxed text-ink-2">
              “{loaded.excerpt}”
            </p>
          ) : (
            <p className="mt-1.5 text-[12px] text-muted">
              {loaded.state === "redacted"
                ? "Excerpt withheld (redacted)."
                : loaded.state === "unavailable"
                  ? "No excerpt is available for this source."
                  : "This source carries no excerpt."}
              {loaded.reason ? ` ${loaded.reason}` : ""}
            </p>
          )}
          <button
            type="button"
            aria-expanded={sourceOpen}
            aria-controls={detailId}
            className="mt-1.5 inline-flex min-h-[44px] items-center text-[12px] font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
            onClick={() => setSourceOpen((v) => !v)}
          >
            Open source
          </button>
          {sourceOpen && (
            <dl id={detailId} className="mt-1 space-y-1 border-t border-default pt-2 text-[12px] text-ink-2">
              {loaded.title && (
                <div>
                  <dt className="inline font-extrabold text-ink">Source: </dt>
                  <dd className="inline">{loaded.title}</dd>
                </div>
              )}
              {loaded.location && (
                <div>
                  <dt className="inline font-extrabold text-ink">Location: </dt>
                  <dd className="inline">{loaded.location}</dd>
                </div>
              )}
              {loaded.version && (
                <div>
                  <dt className="inline font-extrabold text-ink">Version: </dt>
                  <dd className="inline">{loaded.version}</dd>
                </div>
              )}
              {cite.anchor && (
                <div>
                  <dt className="inline font-extrabold text-ink">Anchor: </dt>
                  <dd className="inline">{cite.anchor}</dd>
                </div>
              )}
              <div>
                <dt className="inline font-extrabold text-ink">Record id: </dt>
                <dd className="inline break-all font-mono text-[11px] text-muted">{cite.evidenceId}</dd>
              </div>
            </dl>
          )}
        </>
      )}
    </div>
  );
}
