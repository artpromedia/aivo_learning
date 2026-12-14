"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, RotateCcw, WifiOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { Button } from "@/components/primitives/Button";
import { errorMessageKey } from "@/lib/errors/presentation";
import { readAccessIssue, ReadAccessMessage, SignInLink } from "./ReadAccess";

export interface ErrorStateProps {
  title?: string;
  headingLevel?: 2 | 3;
  body?: string;
  onRetry?: () => void;
  /** Override the default /help navigation, e.g. to route to a topic-specific help page. */
  onGetHelp?: () => void;
  retryLabel?: string;
  helpLabel?: string;
  /** fully-formatted reference line, e.g. t('common.states.errorRef', { ref }) */
  refText?: string;
  className?: string;
  /** Stable id for the retry control (design/e2e-state-contracts doc 09). */
  retryTestId?: string;
  /** `Result.error.code` selects access recovery or connection copy. */
  code?: string;
  /** The learner shell's calmer wording for connection failures. */
  variant?: "adult" | "learner";
}

/** True when `code` is a timeout or unreachable failure that has its own connection copy. */
export function isConnectionError(code: string | undefined): boolean {
  return connectionKind(code) !== null;
}

function connectionKind(code: string | undefined): "timeout" | "unreachable" | null {
  const key = errorMessageKey({ code });
  if (key === "timeout") return "timeout";
  if (key === "unreachable" || key === "offline") return "unreachable";
  return null;
}

export function ErrorState({
  title,
  headingLevel = 3,
  body,
  onRetry,
  onGetHelp,
  retryLabel,
  helpLabel,
  refText,
  className,
  retryTestId,
  code,
  variant = "adult",
}: ErrorStateProps) {
  // Localized defaults (F-47): ~106 call sites relied on hardcoded English strings.
  // Explicit props still override, but the fallbacks are now translated.
  const t = useTranslations("common");
  const access = readAccessIssue(code);
  const connection = connectionKind(code);
  const learnerConnection = connection !== null && variant === "learner";
  const resolvedTitle =
    title ??
    (learnerConnection
      ? t("states.learnerRetryTitle")
      : connection === "timeout"
        ? t("states.timeoutTitle")
        : connection === "unreachable"
          ? t("states.unreachableTitle")
          : t("states.errorTitle"));
  const resolvedBody =
    body ?? (learnerConnection ? t("states.learnerRetryBody") : connection ? t("states.connectionBody") : t("states.errorBody"));
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (connection) headingRef.current?.focus();
  }, [connection]);
  const resolvedRetryLabel = retryLabel ?? t("actions.tryAgain");
  const resolvedHelpLabel = helpLabel ?? t("actions.getHelp");
  const handleGetHelp = onGetHelp ?? openHelp;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div
      role="alert"
      className={cn(
        "bg-card rounded-lg border border-default px-4 py-6 text-center",
        className,
      )}
    >
      <div className="mx-auto mb-3.5 grid size-12 place-items-center rounded-full bg-red-50">
        <AlertTriangle className="size-6 text-journey-status-failure-fg" aria-hidden />
      </div>
      <Heading ref={headingRef} tabIndex={-1} className="outline-none font-heading text-xl font-bold text-ink">
        {access ? <ReadAccessMessage issue={access} /> : resolvedTitle}
      </Heading>
      {!access && <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted-strong">{resolvedBody}</p>}
      <div className="mt-5 flex justify-center gap-2.5">
        {access === "signedOut" && <SignInLink />}
        {!access && onRetry && (
          <Button
            variant="dark"
            size="sm"
            onClick={onRetry}
            data-testid={retryTestId}
            leftIcon={<RotateCcw className="size-4" aria-hidden />}
          >
            {resolvedRetryLabel}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={handleGetHelp}>
          {resolvedHelpLabel}
        </Button>
      </div>
      {refText && <p className="mt-4 font-mono text-xs text-muted-strong">{refText}</p>}
    </div>
  );
}

export interface OfflineBannerProps {
  title?: string;
  body?: string;
  className?: string;
}

export function OfflineBanner({
  title,
  body,
  className,
}: OfflineBannerProps) {
  const t = useTranslations("common");
  const resolvedTitle = title ?? t("states.offlineTitle");
  const resolvedBody = body ?? t("states.offlineBody");
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-3 rounded-input border border-amber-200 bg-amber-50 px-4 py-3.5",
        className,
      )}
    >
      <WifiOff className="size-5 shrink-0 text-amber-700" aria-hidden />
      <div>
        <div className="text-sm font-extrabold text-amber-800">{resolvedTitle}</div>
        <div className="text-xs text-amber-700">{resolvedBody}</div>
      </div>
    </div>
  );
}
