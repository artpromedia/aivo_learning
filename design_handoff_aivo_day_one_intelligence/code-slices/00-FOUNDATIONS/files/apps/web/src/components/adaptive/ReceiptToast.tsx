'use client';
// Durable operation-receipt toast. Every privileged/async mutation surfaces one.
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { OperationReceipt } from '@aivo/adaptive-states';

interface ToastState { message: string; receipt?: OperationReceipt }
const ReceiptToastContext = createContext<{ show: (t: ToastState) => void } | null>(null);

export function useReceiptToast() {
  const ctx = useContext(ReceiptToastContext);
  if (!ctx) throw new Error('useReceiptToast must be used inside <ReceiptToastProvider>');
  return ctx;
}

export function ReceiptToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((t: ToastState) => {
    setToast(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ReceiptToastContext.Provider value={value}>
      {children}
      {toast ? (
        <div role="status" aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-[13px] font-extrabold text-white shadow-2xl motion-reduce:transition-none">
          <span aria-hidden className="text-emerald-400">✓</span>
          <span>{toast.message}</span>
          {toast.receipt ? <span className="text-slate-400">· {toast.receipt.id}</span> : null}
        </div>
      ) : null}
    </ReceiptToastContext.Provider>
  );
}
