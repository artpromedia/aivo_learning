"use client";

import { useEffect, useRef } from "react";
import "./globals.css";

/**
 * Last-resort boundary for a failure in the root layout itself. It renders its
 * own <html>/<body> without the intl provider, so the copy is static English —
 * the same wording as errorBoundary.*.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    console.error("platform-global-error", error.digest ?? "", error);
    headingRef.current?.focus();
  }, [error]);
  return (
    <html lang="en">
      <body className="bg-plane-50 font-sans antialiased">
        <main className="flex min-h-screen items-start justify-center px-4">
          <section
            role="alert"
            className="mx-auto my-12 w-full max-w-lg rounded-card border border-ws-border bg-white p-8 text-center"
          >
            <h1 ref={headingRef} tabIndex={-1} className="font-heading text-2xl font-semibold text-ink outline-none">
              Something went wrong on this page
            </h1>
            <p className="mt-3 text-sm text-slate-600">The page hit an error. Your work on other pages is not affected.</p>
            {error.digest ? <p className="mt-4 font-mono text-xs text-slate-500">Reference: {error.digest}</p> : null}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => reset()}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-aivo-primary px-5 py-2 text-sm font-bold text-white hover:bg-aivo-primary-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
              >
                Try again
              </button>
              {/* A full document load: the root layout is what failed, so client routing cannot be trusted. */}
              <a
                href="/platform"
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-5 py-2 text-sm font-bold text-aivo-primary ring-1 ring-inset ring-aivo-primary/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
              >
                Back to overview
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
