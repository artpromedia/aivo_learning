"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import "./globals.css";

/**
 * Last-resort boundary for a failure in the root layout. It renders its own
 * <html>/<body> without the intl provider, so the copy is static English — the
 * same wording as help.errorBoundary.*.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    console.error("help-global-error", error.digest ?? "", error);
    headingRef.current?.focus();
  }, [error]);
  return (
    <html lang="en">
      <body className="bg-canvas font-sans">
        <main id="main" className="mx-auto w-full max-w-[1080px] px-6 py-16">
          <section role="alert" className="mx-auto max-w-md rounded-card border border-subtle bg-card p-8 text-center shadow-card">
            <h1 ref={headingRef} tabIndex={-1} className="font-heading text-2xl font-bold text-ink outline-none">
              We couldn&apos;t load this page
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-strong">
              Please try again. If it keeps happening, you can still contact support.
            </p>
            {error.digest ? <p className="mt-4 font-mono text-xs text-muted-strong">Reference: {error.digest}</p> : null}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => reset()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-pill bg-gradient-primary px-[22px] py-2.5 text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Try again
              </button>
              <Link
                href="/contact"
                className="inline-flex min-h-[44px] items-center justify-center rounded-pill border border-primary-light/60 bg-white px-[22px] py-2.5 text-base font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Contact support
              </Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
