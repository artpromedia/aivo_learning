"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { HighRiskOperationKey } from "@aivo/security/platform";
import { StepUpDialog } from "@/components/auth/StepUpDialog";
import {
  outcomeFromResult,
  outcomeFromThrownError,
  type ConfirmOutcome,
} from "@/components/ui/ConfirmDialog";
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
) => Promise<ConfirmOutcome>;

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
  const t = useTranslations("confirmDialog");
  const settleRef = useRef<((outcome: ConfirmOutcome) => void) | null>(null);
  const [pending, setPending] = useState<{
    operation: HighRiskOperationKey;
    actionLabel: string;
    fn: (stepUpToken?: string) => Promise<Result<unknown>>;
    retryStarted: boolean;
  } | null>(null);

  const run = useCallback(
    async (
      operation: HighRiskOperationKey,
      actionLabel: string,
      fn: (stepUpToken?: string) => Promise<Result<unknown>>,
    ) => {
      try {
        const res = await fn();
        if (res.status === "error" && res.error === "step_up_required") {
          if (res.operation !== undefined && res.operation !== operation) {
            return { status: "failed", message: t("failedFallback") } as ConfirmOutcome;
          }
          setPending({ operation, actionLabel, fn, retryStarted: false });
          return await new Promise<ConfirmOutcome>((resolve) => {
            settleRef.current = resolve;
          });
        }
        if (res.status === "success") router.refresh();
        return outcomeFromResult(res, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
      } catch (error) {
        return outcomeFromThrownError(error, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
      }
    },
    [router, t],
  );

  const settle = useCallback((outcome: ConfirmOutcome) => {
    settleRef.current?.(outcome);
    settleRef.current = null;
    setPending(null);
  }, []);

  const node = pending ? (
    <StepUpDialog
      operation={pending.operation}
      actionLabel={pending.actionLabel}
      operator={operator}
      onClose={() => {
        if (pending.retryStarted) return;
        pending.retryStarted = true;
        settle({ status: "step_up_cancelled" });
      }}
      onElevated={async (stepUpToken) => {
        if (pending.retryStarted) return;
        pending.retryStarted = true;
        setPending(null);
        try {
          const result = await pending.fn(stepUpToken);
          if (result.status === "success") router.refresh();
          settle(result.status === "error" && result.error === "step_up_required"
            ? { status: "failed", message: t("failedFallback") }
            : outcomeFromResult(result, t("failedFallback"), (requestId) => t("supportReference", { requestId })));
        } catch (error) {
          settle(outcomeFromThrownError(error, t("failedFallback"), (requestId) => t("supportReference", { requestId })));
        }
      }}
    />
  ) : null;

  return { run, node };
}
