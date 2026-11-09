"use client";

/**
 * App-router error boundary — an uncaught render/runtime error in any persona
 * surface lands here (with a reset) instead of Next's unstyled default screen.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/states/ErrorState";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const tc = useTranslations("common");
  React.useEffect(() => {
    // Server-side digest links the user-visible failure to the server log line.
    console.error("app-error-boundary", error.digest ?? "", error);
  }, [error]);
  return (
    <div className="mx-auto max-w-md px-6 py-16">
      <ErrorState
        title={tc("states.errorTitle")}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        refText={error.digest ? tc("states.errorRef", { ref: error.digest }) : undefined}
        onRetry={reset}
      />
    </div>
  );
}
