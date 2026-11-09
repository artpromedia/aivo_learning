"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { BadgeCheck, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, type ButtonProps } from "@/components/primitives";
import {
  canIntel,
  requiresCaption,
  type IntelCapability,
  type IntelRole,
  type IntelRoleTranslator,
} from "@/lib/rbac/intel";
import { cn } from "@/lib/cn";

/**
 * Role-gated action (design RBAC rule): a control the operator's intel role
 * may not use stays VISIBLE at reduced opacity with a tooltip naming the
 * required roles — actions are never hidden. The gate here is UX only; every
 * mutation is re-authorized (and, for destructive ones, step-up-checked)
 * server-side.
 */
export function GatedButton(
  props: ButtonProps & { role: IntelRole; capability: IntelCapability },
) {
  const { role, capability, disabled, className, ...rest } = props;
  const allowed = canIntel(role, capability);
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  return (
    <span title={allowed ? undefined : requiresCaption(capability, roleT)} className="inline-flex">
      <Button
        {...(rest as ButtonProps)}
        disabled={disabled || !allowed}
        className={cn(className, !allowed && "opacity-45")}
      >
        {!allowed ? <Lock className="mr-1.5 h-3.5 w-3.5" aria-hidden /> : null}
        {props.children}
      </Button>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Receipt toasts (design principle 9)
// ---------------------------------------------------------------------------

export interface IntelReceipt {
  action: string;
  target: string;
  receiptId: string;
  atUtc: string;
  actor: string;
}

interface ReceiptContextValue {
  push: (r: IntelReceipt) => void;
}

const ReceiptContext = createContext<ReceiptContextValue | null>(null);

export function useIntelReceipts(): ReceiptContextValue {
  const ctx = useContext(ReceiptContext);
  if (!ctx) throw new Error("useIntelReceipts must be used inside <IntelReceiptHost>");
  return ctx;
}

/**
 * Bottom-right operation-receipt toast host. Every mutation that lands pushes
 * one receipt: action, target, receipt id, UTC timestamp, actor — "Confirmed
 * by the audit service · delivery status rides on this receipt, not on a
 * blanket claim."
 */
export function IntelReceiptHost({ children }: { children: ReactNode }) {
  const t = useTranslations("platformB.intel.receipt");
  const [receipts, setReceipts] = useState<(IntelReceipt & { key: number })[]>([]);
  const push = useCallback((r: IntelReceipt) => {
    const key = Date.now() + Math.random();
    setReceipts((prev) => [...prev.slice(-2), { ...r, key }]);
    setTimeout(() => setReceipts((prev) => prev.filter((x) => x.key !== key)), 9000);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ReceiptContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[120] flex w-[360px] max-w-[calc(100vw-40px)] flex-col gap-2.5">
        {receipts.map((r) => (
          <div
            key={r.key}
            role="status"
            className="pointer-events-auto rounded-2xl border border-plane-200 bg-white p-4 shadow-[0_20px_25px_-5px_rgba(15,23,42,0.12)]"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-ink">{t("title")}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <BadgeCheck className="h-3 w-3" aria-hidden /> {t("recorded")}
              </span>
            </div>
            <div className="mt-1.5 text-sm font-bold text-slate-700">{r.action}</div>
            <div className="text-xs font-semibold text-slate-500">{r.target}</div>
            <div className="mt-1.5 font-mono text-xs font-bold text-slate-500">
              {r.receiptId} · {r.atUtc} · {r.actor}
            </div>
            <div className="mt-1.5 border-t border-plane-100 pt-1.5 text-xs font-semibold leading-snug text-slate-500">
              {t("confirmedBy")}
            </div>
          </div>
        ))}
      </div>
    </ReceiptContext.Provider>
  );
}
