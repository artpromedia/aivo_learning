"use client";

import * as React from "react";
import { Check, Info, AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";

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

const toneStyles: Record<ToastTone, string> = {
  default: "bg-ink text-white",
  success: "bg-emerald-600 text-white",
  error: "bg-red-600 text-white",
};

const toneIcon: Record<ToastTone, React.ReactNode> = {
  default: <Info className="size-4" aria-hidden />,
  success: <Check className="size-4" aria-hidden />,
  error: <AlertCircle className="size-4" aria-hidden />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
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
            className={cn(
              "pointer-events-auto flex items-center gap-2.5 rounded-md border border-default px-5 py-3 text-sm font-bold animate-pop-in motion-reduce:animate-none",
              toneStyles[t.tone],
            )}
          >
            {toneIcon[t.tone]}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
