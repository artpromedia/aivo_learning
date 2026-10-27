"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Button, Container } from "@/components/ui";

/** Body of the help-center error boundary: retry, or reach a human. */
export function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("help.errorBoundary");
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    console.error("help-error-boundary", error.digest ?? "", error);
  }, [error]);

  React.useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main id="main" className="flex min-h-screen flex-1 items-start bg-canvas">
      <Container className="py-16">
        <section role="alert" data-testid="help-error-boundary" className="mx-auto max-w-md rounded-card border border-subtle bg-card p-8 text-center shadow-card">
          <h1 ref={headingRef} tabIndex={-1} className="font-heading text-2xl font-bold text-ink outline-none">
            {t("title")}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-strong">{t("body")}</p>
          {error.digest ? (
            <p className="mt-4 font-mono text-xs text-muted-strong" data-testid="help-error-reference">
              {t("reference", { digest: error.digest })}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={() => reset()}>{t("tryAgain")}</Button>
            <Button href="/contact" variant="secondary">{t("contactSupport")}</Button>
          </div>
        </section>
      </Container>
    </main>
  );
}
