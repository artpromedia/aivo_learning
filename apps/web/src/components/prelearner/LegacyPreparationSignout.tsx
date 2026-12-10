"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { purgeBrowserPreparationDrafts } from "@/lib/prelearner/draftStorage";
export function LegacyPreparationSignout({
  signInHref,
}: {
  signInHref: string;
}) {
  const access = useTranslations("auth.access");
  const [retry, setRetry] = useState(0),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    purgeBrowserPreparationDrafts()
      .then(() => {
        if (active) window.location.replace(signInHref);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [signInHref, retry]);
  return (
    <main id="main-content" className="aivo-access-grid">
      <section className="aivo-access-card space-y-4 text-center">
        <h1 className="aivo-access-heading">{access("signOutTitle")}</h1>
        <p role="status" className={failed ? "aivo-access-alert" : "aivo-access-lede"}>
          {failed ? access("signOutStorageFailure") : access("signOutClearing")}
        </p>
        {failed && (
          <button className="aivo-access-primary w-full" type="button" onClick={() => setRetry((n) => n + 1)}>
            {access("signOutRetryClearing")}
          </button>
        )}
      </section>
    </main>
  );
}
