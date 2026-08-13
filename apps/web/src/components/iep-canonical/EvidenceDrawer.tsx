import * as React from "react";
import { X } from "lucide-react";
import type { EvidenceRef } from "@aivo/iep-contracts";

/**
 * Right-rail evidence drawer (03-agent-spec.md three-panel layout, 312px on
 * desktop). This wave's agent turn only carries `EvidenceRef` (id + kind +
 * optional anchor) — iep-svc ships no standalone `GET /api/evidence/:id`
 * citation-detail route yet (that's the separate, unbuilt Evidence Map
 * screen), so the drawer renders exactly the reference metadata the turn
 * response actually returned. No excerpt is fabricated. Closes on Escape
 * and restores focus to the invoking citation button
 * (06-accessibility-localization.md dialog rule).
 */
export function EvidenceDrawer({
  cites,
  onClose,
  restoreFocusRef,
}: {
  cites: EvidenceRef[] | null;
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
      <aside aria-label="Evidence" className="hidden w-full text-[12.5px] text-muted lg:block">
        Select a citation to see its evidence reference here.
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
          className="rounded-full p-1 text-muted hover:bg-card"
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
          <li key={i} className="rounded-input border border-default bg-card p-2.5">
            <div className="text-[12px] font-extrabold text-ink-2">{c.kind.replace(/_/g, " ")}</div>
            <div className="mt-0.5 break-all font-mono text-[11px] text-muted">{c.evidenceId}</div>
            {c.anchor && <div className="mt-0.5 text-[11px] text-muted">Anchor: {c.anchor}</div>}
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted">
        Full citation detail (excerpt, author, quality, lineage) is served by the Evidence Map, a
        separate screen not built in this wave.
      </p>
    </aside>
  );
}
