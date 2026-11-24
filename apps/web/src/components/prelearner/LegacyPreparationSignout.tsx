"use client";
import { useEffect, useState } from "react";
import { purgeBrowserPreparationDrafts } from "@/lib/prelearner/draftStorage";
export function LegacyPreparationSignout({
  signInHref,
}: {
  signInHref: string;
}) {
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
    <main>
      <h1>Signing out</h1>
      <p role="status">
        {failed
          ? "Your account is signed out. Device storage could not be cleared."
          : "Clearing assessment drafts on this device…"}
      </p>
      {failed && (
        <button type="button" onClick={() => setRetry((n) => n + 1)}>
          Retry clearing device drafts
        </button>
      )}
    </main>
  );
}
