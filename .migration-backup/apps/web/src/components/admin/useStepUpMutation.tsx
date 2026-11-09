"use client";

import { useRef, useState } from "react";
import { StepUpDialog } from "./StepUpDialog";
import type { Result } from "@/lib/contracts/types";
import type { AccessMutationOptions } from "@/lib/api/stepup";

export function isStepUpRefusal(result: Result<unknown>): boolean {
  return result.status === "error" && result.error?.code.toLowerCase() === "step_up_required"
    && [401, 403].includes(Number(result.error.details?.httpStatus));
}
const failure = (code: string): Result<never> => ({ status: "error", error: { code, message: "" } });

export function useStepUpMutation() {
  const running = useRef(false);
  const [pending, setPending] = useState<{
    action: string; scope: string; consumed: boolean;
    cancel: () => void; verify: (token: string) => Promise<void>;
  } | null>(null);

  async function run<T>(action: string, fn: (options: AccessMutationOptions) => Promise<Result<T>>): Promise<Result<T>> {
    if (running.current) return failure("ACTION_IN_PROGRESS");
    running.current = true;
    const idempotencyKey = crypto.randomUUID();
    try {
      const first = await fn({ idempotencyKey });
      if (!isStepUpRefusal(first)) return first;
      const scope = first.error?.details?.scope;
      return await new Promise<Result<T>>((resolve) => {
        const request = {
          action, scope: typeof scope === "string" && scope.trim() ? scope : "access:revoke", consumed: false,
          cancel: () => {
            if (request.consumed) return;
            request.consumed = true; setPending(null); resolve(failure("STEP_UP_CANCELLED"));
          },
          verify: async (stepUpToken: string) => {
            if (request.consumed) return;
            request.consumed = true; setPending(null);
            try {
              const retry = await fn({ idempotencyKey, stepUpToken });
              resolve(isStepUpRefusal(retry) ? failure("STEP_UP_FAILED") : retry);
            } catch { resolve(failure("REQUEST_FAILED")); }
          },
        };
        setPending(request);
      });
    } catch { return failure("REQUEST_FAILED"); }
    finally { running.current = false; }
  }
  const node = pending ? <StepUpDialog action={pending.action} scope={pending.scope} onClose={pending.cancel} onVerified={pending.verify} /> : null;
  return { run, node };
}
