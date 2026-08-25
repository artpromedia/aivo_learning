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
import { createContext, useCallback, useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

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
