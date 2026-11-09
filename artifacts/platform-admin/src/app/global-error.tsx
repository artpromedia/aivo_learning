"use client";

import { useEffect, useRef, useState } from "react";
import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import { ADMIN_LOCALE_COOKIE, htmlAttrsFor, resolveAdminLocale } from "@/i18n/config";
import "./globals.css";

/**
 * Last-resort boundary for a failure in the root layout itself. It renders its
 * own <html>/<body> without the intl provider.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copy, setCopy] = useState({ locale: "en", messages: en.errorBoundary });
  useEffect(() => {
    let active = true;
    const cookie = document.cookie.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${ADMIN_LOCALE_COOKIE}=`))?.slice(ADMIN_LOCALE_COOKIE.length + 1);
    let value = cookie;
    try { value = cookie ? decodeURIComponent(cookie) : undefined; } catch { value = undefined; }
    const locale = resolveAdminLocale(value, null);
    if (locale !== "en") {
      void import(`../../messages/${locale}.json`).then((loaded) => {
        if (active) setCopy({ locale, messages: { ...en.errorBoundary, ...loaded.default.errorBoundary } });
      }).catch(() => undefined);
    }
    return () => { active = false; };
  }, []);
  const t = createTranslator({ locale: copy.locale, namespace: "errorBoundary", messages: { errorBoundary: copy.messages } });
  const html = htmlAttrsFor(resolveAdminLocale(copy.locale, null));
  useEffect(() => {
    console.error("platform-global-error", error.digest ?? "", error);
    headingRef.current?.focus();
  }, [error]);
  return (
    <html {...html}>
      <body className="bg-plane-50 font-sans antialiased">
        <main className="flex min-h-screen items-start justify-center px-4">
          <section
            role="alert"
            className="mx-auto my-12 w-full max-w-lg rounded-xl border border-ws-border bg-white p-8 text-center"
          >
            <h1 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-semibold text-ink outline-none">
              {t("title")}
            </h1>
            <p className="mt-3 text-sm text-slate-600">{t("body")}</p>
            {error.digest ? <p className="mt-4 font-mono text-xs text-slate-500">{t("reference", { digest: error.digest })}</p> : null}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => reset()}
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-aivo-primary px-5 py-2 text-sm font-bold text-white hover:bg-aivo-primary-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {t("tryAgain")}
              </button>
              {/* A full document load: the root layout is what failed, so client routing cannot be trusted. */}
              <a
                href="/platform"
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-white px-5 py-2 text-sm font-bold text-aivo-primary ring-1 ring-inset ring-aivo-primary/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {t("backToOverview")}
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
