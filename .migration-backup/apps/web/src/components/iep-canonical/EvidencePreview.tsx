"use client";

/**
 * D05 `EvidencePreview` (R19, 2026-09-17 recheck).
 *
 * The typed recommendation review used to render every evidence citation as
 * "Source preview not available in this build". This is the readable,
 * AUTHORIZED preview: an on-demand disclosure per citation that fetches the
 * cited record's real facts (title, bounded excerpt, location, date,
 * version) through the new iep-svc resolver, and renders the honest state
 * vocabulary — available / redacted / denied / unavailable — without ever
 * fabricating a title or an excerpt, and without any arbitrary URL fetch.
 */
import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getEvidencePreview, type EvidencePreviewWire } from "@/lib/api/iepCanonical";

type FetchState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "loaded"; preview: EvidencePreviewWire }
  | { phase: "denied" }
  | { phase: "error"; message: string };

const STATE_CHIPS: Record<string, { glyph: string; label: string; className: string }> = {
  available: { glyph: "●", label: "Available", className: "bg-emerald-50 text-emerald-800" },
  redacted: { glyph: "◐", label: "Redacted", className: "bg-amber-50 text-amber-800" },
  unavailable: { glyph: "◌", label: "Unavailable", className: "bg-stone-100 text-stone-600" },
  denied: { glyph: "⚠", label: "Not permitted", className: "bg-rose-50 text-rose-800" },
};

/** Reviewed copy for the non-available states, keyed by the wire state. */
const STATE_WHY: Record<string, string> = {
  redacted: "The content is withheld for this viewer under the record's redaction rules.",
  unavailable: "The cited record cannot be resolved into a readable preview yet.",
};

function StateChip({ state }: { state: keyof typeof STATE_CHIPS }) {
  const chip = STATE_CHIPS[state];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${chip.className}`}
    >
      {/* Symbol + word, never color alone. */}
      <span aria-hidden>{chip.glyph}</span> {chip.label}
    </span>
  );
}

export function EvidencePreview({
  kind,
  evidenceId,
  learnerId,
  anchor,
  kindLabel,
}: {
  kind: string;
  evidenceId: string;
  learnerId: string;
  anchor?: string;
  kindLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [fetch, setFetch] = React.useState<FetchState>({ phase: "idle" });
  const detailId = React.useId();
  // B13: responses are sequence-guarded — a stale response for a previous
  // learner/evidence identity is discarded instead of rendering under the
  // new one, and switching identity resets the disclosure.
  const seqRef = React.useRef(0);

  React.useEffect(() => {
    seqRef.current += 1;
    setOpen(false);
    setFetch({ phase: "idle" });
    // The citation identity changed — nothing loaded belongs to it anymore.
  }, [kind, evidenceId, learnerId]);

  /**
   * B13: the EXPLICIT load function. The audited Retry re-invoked toggle()
   * against a stale `open` closure, which closed the drawer and never
   * issued the advertised retry. Load never touches `open`.
   */
  async function load() {
    const seq = ++seqRef.current;
    setFetch({ phase: "loading" });
    const result = await getEvidencePreview(kind, evidenceId, learnerId);
    if (seq !== seqRef.current) return; // superseded by a newer identity/request
    if (result.status === "success" && result.data) {
      setFetch({ phase: "loaded", preview: result.data });
    } else if (result.error?.code === "SVC_403") {
      // The resolver refused this viewer — an honest denied state, distinct
      // from a transient failure (no retry offered for it).
      setFetch({ phase: "denied" });
    } else {
      setFetch({ phase: "error", message: "The evidence preview could not be loaded." });
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && fetch.phase !== "loaded" && fetch.phase !== "loading") void load();
  }

  return (
    <div className="rounded-md border border-default bg-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left"
        onClick={() => toggle()}
      >
        {open ? (
          <ChevronDown className="size-4 flex-none text-muted" aria-hidden />
        ) : (
          <ChevronRight className="size-4 flex-none text-muted" aria-hidden />
        )}
        <span className="text-xs font-bold text-ink">{kindLabel}</span>
        {anchor ? <span className="text-xs text-muted">· {anchor}</span> : null}
        {fetch.phase === "loaded" ? <StateChip state={fetch.preview.state} /> : null}
        {fetch.phase === "denied" ? <StateChip state="denied" /> : null}
      </button>
      {open && (
        <div id={detailId} className="border-t border-default px-3 py-2.5">
          {fetch.phase === "loading" && (
            <p role="status" className="text-xs font-bold text-muted">
              Loading evidence…
            </p>
          )}
          {fetch.phase === "denied" && (
            <p className="text-xs text-ink-2">
              You don&apos;t have permission to view this evidence. The citation itself remains part
              of the record.
            </p>
          )}
          {fetch.phase === "error" && (
            <div className="flex items-center gap-2.5">
              <p className="text-xs text-ink-2">The evidence preview could not be loaded.</p>
              <button
                type="button"
                className="rounded-md border border-default px-2.5 py-1 text-xs font-bold text-ink-2"
                onClick={() => void load()}
              >
                Try again
              </button>
            </div>
          )}
          {fetch.phase === "loaded" && (
            <dl className="space-y-1 text-xs text-ink-2">
              {fetch.preview.title && (
                <div>
                  <dt className="inline font-bold text-ink">Source: </dt>
                  <dd className="inline">{fetch.preview.title}</dd>
                </div>
              )}
              {fetch.preview.excerpt && (
                <div>
                  <dt className="sr-only">Excerpt</dt>
                  <dd className="rounded-md bg-surface px-2.5 py-2 italic">
                    “{fetch.preview.excerpt}”
                  </dd>
                </div>
              )}
              {fetch.preview.location && (
                <div>
                  <dt className="inline font-bold text-ink">Location: </dt>
                  <dd className="inline">{fetch.preview.location}</dd>
                </div>
              )}
              {fetch.preview.observedAt && (
                <div>
                  <dt className="inline font-bold text-ink">Date: </dt>
                  <dd className="inline">
                    {new Date(fetch.preview.observedAt).toLocaleDateString()}
                  </dd>
                </div>
              )}
              {fetch.preview.version && (
                <div>
                  <dt className="inline font-bold text-ink">Version: </dt>
                  <dd className="inline">{fetch.preview.version}</dd>
                </div>
              )}
              {STATE_WHY[fetch.preview.state] && (
                <div>
                  <dt className="inline font-bold text-ink">Why: </dt>
                  <dd className="inline">{STATE_WHY[fetch.preview.state]}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
