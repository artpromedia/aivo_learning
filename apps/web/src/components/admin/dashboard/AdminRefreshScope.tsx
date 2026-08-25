"use client";

/**
 * ONE shared refresh state for the whole dashboard (WS-G): the toolbar
 * refresh button and every incident retry control ride the same pending
 * flag, so a retry press disables ALL retry surfaces page-wide (no click
 * storms) and everyone shows the same "checking" state.
 *
 * The underlying mechanism is `router.refresh()` inside a React
 * transition — a REAL re-execution of the server read (the RSC render
 * re-runs the source readers), never a navigation dressed up as a retry.
 * URL (period included) and scroll position are preserved by refresh()
 * semantics. `startRefresh` also arms a cooldown (Retry-After when the
 * backend sent one) that gates the next attempt.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Browser connectivity as state. SSR and first paint assume online (the
 * server rendered, after all); the browser's own online/offline events take
 * over after hydration. Consumers disable mutating controls while offline —
 * a retry that cannot reach the network is not a real control (WS-G).
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

interface AdminRefreshContextValue {
  pending: boolean;
  /** Epoch ms until which retry controls stay disabled; null = none. */
  cooldownUntil: number | null;
  startRefresh: (cooldownMs?: number) => void;
}

const AdminRefreshContext = createContext<AdminRefreshContextValue>({
  pending: false,
  cooldownUntil: null,
  startRefresh: () => {},
});

export function useAdminRefresh(): AdminRefreshContextValue {
  return useContext(AdminRefreshContext);
}

export function AdminRefreshScope({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const lastStartRef = useRef(0);

  const startRefresh = useCallback(
    (cooldownMs?: number) => {
      const now = Date.now();
      // Debounce genuinely concurrent presses even before `pending` flips.
      if (now - lastStartRef.current < 500) return;
      lastStartRef.current = now;
      if (cooldownMs && cooldownMs > 0) setCooldownUntil(now + cooldownMs);
      startTransition(() => router.refresh());
    },
    [router],
  );

  return (
    <AdminRefreshContext.Provider value={{ pending, cooldownUntil, startRefresh }}>
      {children}
    </AdminRefreshContext.Provider>
  );
}
