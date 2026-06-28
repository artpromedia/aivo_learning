"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { StepUpDialog } from "@/components/auth/StepUpDialog";
import type { Result } from "@/lib/platform-api/types";

export interface Operator {
  name: string;
  email: string;
  initials: string;
}

/**
 * Reusable step-up runner for console mutations. Call `run(action, fn)` where
 * `fn` performs the mutation (returns a Result). If the BFF replies
 * `step_up_required`, the StepUpDialog opens; on elevation the session carries a
 * fresh grant (the BFF mints+forwards the step-up token), so `fn` is retried.
 * On success the server data is refreshed. Render `node` once per island.
 */
export function useStepUp(operator: Operator) {
  const router = useRouter();
  const [pending, setPending] = useState<{ action: string; fn: () => Promise<Result<unknown>> } | null>(null);

  const run = useCallback(
    async (action: string, fn: () => Promise<Result<unknown>>) => {
      const res = await fn();
      if (res.status === "error" && res.error === "step_up_required") {
        setPending({ action, fn });
        return;
      }
      router.refresh();
    },
    [router],
  );

  const node = pending ? (
    <StepUpDialog
      action={pending.action}
      operator={operator}
      onClose={() => setPending(null)}
      onElevated={async () => {
        const fn = pending.fn;
        setPending(null);
        await fn();
        router.refresh();
      }}
    />
  ) : null;

  return { run, node };
}
