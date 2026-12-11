/**
 * Pure diagnostics and timeout-bound helpers for PrivilegedVerification step-up
 * (J10). Separated from Playwright imports so unit tests run directly under
 * `node --test` without a browser.
 */

/** Upper bound for every diagnostic locator read so an absent form never hangs until test timeout. */
export const STEP_UP_DIAGNOSTIC_TIMEOUT_MS = 1_000;

export interface DiagnosticLocator {
  count(): Promise<number>;
  isVisible(): Promise<boolean>;
  isDisabled(options?: { timeout?: number }): Promise<boolean>;
  getAttribute(name: string, options?: { timeout?: number }): Promise<string | null>;
  innerText(options?: { timeout?: number }): Promise<string>;
}

export interface StepUpStartDiagnosticsInput {
  journey: string;
  form: Pick<DiagnosticLocator, "isVisible" | "getAttribute">;
  codeInput: Pick<DiagnosticLocator, "count">;
  setupKey: Pick<DiagnosticLocator, "count">;
  refusal: Pick<DiagnosticLocator, "isVisible">;
  proceed: Pick<DiagnosticLocator, "count" | "isDisabled" | "getAttribute">;
  visibleHeading: Pick<DiagnosticLocator, "count" | "innerText">;
  clerkDialog: Pick<DiagnosticLocator, "count">;
  exchangeStatusesAfterClick: readonly number[];
  timeoutMs?: number;
}

export interface StepUpStartDiagnosticsSnapshot {
  journey: string;
  stage: "start";
  formVisible: boolean;
  dataStep: string | null;
  visibleHeading: string | null;
  step: "start" | "enroll" | "verify";
  codeFieldPresent: boolean;
  setupKeyPresent: boolean;
  errorBannerVisible: boolean;
  continueButton: {
    present: boolean;
    disabled: boolean | null;
    ariaBusy: string | null;
  };
  clerkDialogPresent: boolean;
  exchangeResponsesAfterClick: {
    count: number;
    statuses: number[];
  };
}

/**
 * Collect non-secret structural diagnostics for a failed J10 step-up start.
 * Every waiting Playwright read (`isDisabled`, `getAttribute`, `innerText`) is
 * explicitly bounded by `timeoutMs` (default 1 s) so an absent or unmounted
 * form fails in ~30 s instead of hanging until the 390 s test timeout.
 */
export async function collectStepUpStartDiagnostics(
  input: StepUpStartDiagnosticsInput,
): Promise<StepUpStartDiagnosticsSnapshot> {
  const timeout = input.timeoutMs ?? STEP_UP_DIAGNOSTIC_TIMEOUT_MS;
  const codeFieldPresent = (await input.codeInput.count().catch(() => 0)) > 0;
  const setupKeyPresent = (await input.setupKey.count().catch(() => 0)) > 0;
  const headingPresent = (await input.visibleHeading.count().catch(() => 0)) > 0;
  const rawHeading = headingPresent
    ? await input.visibleHeading.innerText({ timeout }).catch(() => null)
    : null;
  const visibleHeading = rawHeading !== null && rawHeading.trim().length > 0 ? rawHeading.trim() : null;
  const dataStep = await input.form.getAttribute("data-step", { timeout }).catch(() => null);

  return {
    journey: input.journey,
    stage: "start",
    formVisible: await input.form.isVisible().catch(() => false),
    dataStep,
    visibleHeading,
    step: codeFieldPresent ? (setupKeyPresent ? "enroll" : "verify") : "start",
    codeFieldPresent,
    setupKeyPresent,
    errorBannerVisible: await input.refusal.isVisible().catch(() => false),
    continueButton: {
      present: (await input.proceed.count().catch(() => 0)) > 0,
      disabled: await input.proceed.isDisabled({ timeout }).catch(() => null),
      ariaBusy: await input.proceed.getAttribute("aria-busy", { timeout }).catch(() => null),
    },
    clerkDialogPresent: (await input.clerkDialog.count().catch(() => 0)) > 0,
    exchangeResponsesAfterClick: {
      count: input.exchangeStatusesAfterClick.length,
      statuses: [...input.exchangeStatusesAfterClick],
    },
  };
}

/** Read the step-up refusal banner with a short bound so an absent banner never hangs. */
export async function readBoundedRefusalText(
  refusal: Pick<DiagnosticLocator, "innerText">,
  timeoutMs = STEP_UP_DIAGNOSTIC_TIMEOUT_MS,
): Promise<string> {
  return (await refusal.innerText({ timeout: timeoutMs }).catch(() => "")).trim();
}
