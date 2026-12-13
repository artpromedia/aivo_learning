"use client";

import * as React from "react";
import { Check, Info, AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export type ToastTone = "default" | "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, opts?: { tone?: ToastTone; duration?: number }) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a <ToastProvider>");
  return ctx;
}

const toneIcon: Record<ToastTone, React.ReactNode> = {
  default: <Info className="size-4" aria-hidden />,
  success: <Check className="size-4" aria-hidden />,
  error: <AlertCircle className="size-4" aria-hidden />,
};

export function ToastProvider({
  children,
  sizeRegister,
}: RegisterProps & { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const idRef = React.useRef(0);

  const toast = React.useCallback<ToastContextValue["toast"]>((message, opts) => {
    const id = ++idRef.current;
    const tone = opts?.tone ?? "default";
    setItems((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, opts?.duration ?? 2600);
  }, []);

  const value = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[9999] flex flex-col items-center gap-2 px-4"
        role="status"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            data-primitive="Toast"
            data-primitive-register={sizeRegister}
            data-tone={t.tone}
            className={cn(styles.primitive, styles.toast)}
          >
            {toneIcon[t.tone]}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
