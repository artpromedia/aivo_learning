"use client";

/**
 * BrainErrorState — S6 failed build (doc 06 §16, doc 03 §8.8).
 *
 * Honest and calm (amber, never red): nothing was lost, NO profile was created, lessons are
 * unchanged. Retry calls the caller's regenerate action and is disabled while pending; repeated
 * failures state that the platform team has been paged. `role="alert"` announces once on entry.
 * A failed build can never render success — this component shows no brain visualization at all.
 */

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/primitives/Button";

export interface BrainErrorStateProps {
  learnerFirstName: string;
  failureCode?: string;
  /** Support reference (jobId prefix per doc 07) — rendered only when real. */
  supportRef?: string;
  onRetry: () => void | Promise<void>;
  retryPending?: boolean;
  /** ≥2 observed failures → "our team has been paged". */
  repeatedFailure?: boolean;
  onHelp?: () => void;
  onBack?: () => void;
}

export function BrainErrorState({
  learnerFirstName,
  failureCode,
  supportRef,
  onRetry,
  retryPending = false,
  repeatedFailure = false,
  onHelp,
  onBack,
}: BrainErrorStateProps) {
  const name = learnerFirstName.trim() || "your learner";
  return (
    <div role="alert" className="mx-auto max-w-xl space-y-4 py-6">
      <div className="flex items-center gap-2 text-amber-700">
        <AlertTriangle className="size-5" aria-hidden />
        <h1 className="font-heading text-xl font-bold">We hit a snag building the profile</h1>
      </div>
      <p className="text-[14px] leading-relaxed text-muted">
        Nothing you completed was lost. No profile was created, and nothing about {name}&apos;s
        lessons changed. AIVO can try again from the assessments and support information you
        authorized.
      </p>
      {repeatedFailure && (
        <p className="rounded-[10px] bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          This has happened more than once, so our team has been paged and is looking into it.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={retryPending} onClick={() => void onRetry()} aria-label="Try building the profile again">
          {retryPending ? "Starting…" : "Try again"}
        </Button>
        {onHelp && (
          <Button variant="ghost" onClick={onHelp}>
            Get help
          </Button>
        )}
        {onBack && (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        )}
      </div>
      {(supportRef || failureCode) && (
        <p className="text-[12px] text-muted-faint">
          Support reference: {[supportRef, failureCode].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}

export default BrainErrorState;
