"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

/**
 * Right-side slide-over drawer used for tenant / learner / record detail.
 * Close on backdrop click or Esc (wire Esc in the parent or a shared hook).
 */
export function Drawer({
  open,
  onClose,
  width = 560,
  children,
}: {
  open: boolean;
  onClose: () => void;
  width?: number;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="fixed inset-y-0 right-0 z-[96] overflow-y-auto bg-white shadow-2xl"
        style={{ width: `min(${width}px, 100%)` }}
        role="dialog"
        aria-modal="true"
      >
        {children}
      </div>
    </>
  );
}

export function DrawerHeader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="sticky top-0 z-[2] flex items-start gap-3 border-b border-plane-100 bg-white px-[22px] py-[18px]">
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-plane-100 bg-white text-slate-400 hover:bg-plane-100 hover:text-slate-600">
        <X className="h-[17px] w-[17px]" />
      </button>
    </div>
  );
}

export function DrawerSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-400">{title}</div>
      {children}
    </div>
  );
}

/** Read-only key/value list used inside drawers. */
export function FieldList({ rows }: { rows: { k: string; v: ReactNode }[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-plane-100">
      {rows.map((r) => (
        <div key={r.k} className="flex items-center justify-between gap-4 border-b border-plane-50 px-[15px] py-3 last:border-b-0">
          <span className="text-[13px] font-semibold text-slate-500">{r.k}</span>
          <span className="text-right text-[13px] font-bold text-ink">{r.v}</span>
        </div>
      ))}
    </div>
  );
}
