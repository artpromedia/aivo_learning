"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/primitives";

/**
 * Shared body for the App Router error boundaries (`app/error.tsx`,
 * `app/platform/error.tsx`). A render error in a console shows this instead of
 * Next's unstyled default: a retry, a way back to the overview, and the server
 * digest so support can find the log line.
 */
export function RouteErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errorBoundary");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    console.error("platform-error-boundary", error.digest ?? "", error);
  }, [error]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section
      role="alert"
      data-testid="platform-error-boundary"
      className="mx-auto my-12 w-full max-w-lg rounded-card border border-ws-border bg-white p-8 text-center shadow-[0_1px_2px_rgba(27,26,34,0.04)]"
    >
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-semibold text-ink outline-none"
      >
        {t("title")}
      </h1>
      <p className="mt-3 text-sm text-slate-600">{t("body")}</p>
      {error.digest ? (
        <p className="mt-4 font-mono text-xs text-slate-500" data-testid="platform-error-reference">
          {t("reference", { digest: error.digest })}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={() => reset()}>{t("tryAgain")}</Button>
        <ButtonLink href="/platform" variant="secondary">
          {t("backToOverview")}
        </ButtonLink>
      </div>
    </section>
  );
}
