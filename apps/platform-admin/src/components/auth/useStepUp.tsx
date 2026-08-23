"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import type { HighRiskOperationKey } from "@aivo/security/platform";
import { StepUpDialog } from "@/components/auth/StepUpDialog";
import type { Result } from "@/lib/platform-api/types";

export interface Operator {
  name: string;
  email: string;
  initials: string;
}

/** The `run` signature — for components that receive the runner as a prop. */
export type StepUpRun = (
  operation: HighRiskOperationKey,
  actionLabel: string,
  fn: (stepUpToken?: string) => Promise<Result<unknown>>,
) => Promise<void>;

/**
 * Reusable step-up runner for console mutations (round 10 contract).
 *
 * `run(operation, actionLabel, fn)`:
 *   - `operation` is a REGISTERED HighRiskOperationKey — the canonical key the
 *     step-up exchange resolves to a permission + scope. The literal key union
 *     makes an unregistered operation a compile error instead of a runtime
 *     400 unknown_operation.
 *   - `actionLabel` is the human-readable description the dialog displays
 *     ("Suspend Lakeview USD"). Never sent to the exchange.
 *   - `fn(stepUpToken?)` performs the mutation. On the first attempt it runs
 *     WITHOUT a token; if the backend answers `step_up_required`, the
 *     StepUpDialog opens, and after elevation `fn` is retried with the EXACT
 *     single-use grant identity-svc returned — the call site passes it
 *     explicitly to `bffMutate` (there is no session-held grant and no BFF
 *     fallback; the token travels only through this closure).
 *
 * On success the server data is refreshed. Render `node` once per island.
 */
export function useStepUp(operator: Operator) {
  const router = useRouter();
  const [pending, setPending] = useState<{
    operation: HighRiskOperationKey;
    actionLabel: string;
    fn: (stepUpToken?: string) => Promise<Result<unknown>>;
  } | null>(null);

  const run = useCallback(
    async (
      operation: HighRiskOperationKey,
      actionLabel: string,
      fn: (stepUpToken?: string) => Promise<Result<unknown>>,
    ) => {
      const res = await fn();
      if (res.status === "error" && res.error === "step_up_required") {
        setPending({ operation, actionLabel, fn });
        return;
      }
      router.refresh();
    },
    [router],
  );

  const node = pending ? (
    <StepUpDialog
      operation={pending.operation}
      actionLabel={pending.actionLabel}
      operator={operator}
      onClose={() => setPending(null)}
      onElevated={async (stepUpToken) => {
        const fn = pending.fn;
        setPending(null);
        await fn(stepUpToken);
        router.refresh();
      }}
    />
  ) : null;

  return { run, node };
}
