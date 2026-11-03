"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";

/**
 * Right-side slide-over drawer used for tenant / learner / record detail.
 * Overlay behaviour rides the shared primitive (@aivo/overlay-kit): focus
 * capture + trap + restoration, Escape → onClose, body scroll lock, and an
 * inert page behind — no more "wire Esc in the parent".
 */
export function Drawer({
  open,
  onClose,
  width = 560,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  width?: number;
  /** Accessible dialog name (pass the record's title where available). */
  label?: string;
  children: ReactNode;
}) {
  const panelRef = useFocusTrap<HTMLDivElement>({ active: open, onClose });
  const t = useTranslations("platformB.common.drawer");
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        className="fixed inset-y-0 right-0 z-[96] overflow-y-auto bg-white shadow-2xl"
        style={{ width: `min(${width}px, 100%)` }}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? t("details")}
      >
        {children}
      </div>
    </>
  );
}

export function DrawerHeader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const t = useTranslations("platformB.common.drawer");
  return (
    <div className="sticky top-0 z-[2] flex items-start gap-3 border-b border-plane-100 bg-white px-[22px] py-[18px]">
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onClose} aria-label={t("close")} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-plane-100 bg-white text-slate-500 hover:bg-plane-100 hover:text-slate-600">
        <X className="h-[17px] w-[17px]" />
      </button>
    </div>
  );
}

export function DrawerSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 text-xs font-extrabold text-slate-500">{title}</div>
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
          <span className="text-sm font-semibold text-slate-500">{r.k}</span>
          <span className="text-right text-sm font-bold text-ink">{r.v}</span>
        </div>
      ))}
    </div>
  );
}
