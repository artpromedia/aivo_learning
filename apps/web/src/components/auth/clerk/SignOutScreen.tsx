"use client";

/**
 * Sign-out finisher (ADR 0022 Phase 6, step 6). The server action has ALREADY
 * cleared aivo_session / aivo_impersonator; this client page ends the Clerk
 * browser session too, then returns to the unified start. A full navigation
 * (not router.push) clears any cached signed-in RSC payloads.
 */
import * as React from "react";
import { purgeBrowserPreparationDrafts } from "@/lib/prelearner/draftStorage";
import { clearAvailabilityCache } from "@/lib/api/effective-availability";
import { clearSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { FocusHeading } from "./FocusHeading";
import { purgeLessonShellClientStores } from "@/lib/lesson-shell/clientStoreScope";

export function SignOutScreen({ signInHref = "/signin" }: { signInHref?: string }) {
  const t = useTranslations("auth.signout");
  const access = useTranslations("auth.access");
  const clerk = useClerk();
  const startedRef = React.useRef(false);
  const [failure, setFailure] = React.useState<"account" | "storage" | null>(null);

  const finishSignOut = React.useCallback(async () => {
    setFailure(null);
    // Attempt both. A provider failure must never retain drafts on this device.
    const [account, storage] = await Promise.allSettled([
      clerk.signOut(),
      purgeBrowserPreparationDrafts(),
    ]);
    if (account.status === "rejected") {
      setFailure("account");
    } else if (storage.status === "rejected") {
      setFailure("storage");
    } else {
      window.location.replace(signInHref);
    }
  }, [clerk, signInHref]);

  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    clearAvailabilityCache();
    clearSessionPendingLearnerCreate();
    void purgeLessonShellClientStores();
    void finishSignOut();
  }, [finishSignOut]);

  if (failure) return (
    <section className="space-y-4 text-center">
      <FocusHeading className="aivo-access-heading">{access("signOutTitle")}</FocusHeading>
      <p role="alert" className="aivo-access-alert">
        {failure === "storage" ? access("signOutStorageFailure") : access("signOutAccountFailure")}
      </p>
      <button type="button" className="aivo-access-primary w-full" onClick={() => void finishSignOut()}>
        {access("signOutRetry")}
      </button>
    </section>
  );
  return (
    <div className="text-center" aria-live="polite">
      <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
      <FocusHeading className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("title")}</FocusHeading>
      <p className="aivo-access-lede mx-auto mt-3 max-w-sm text-base text-muted">{t("body")}</p>
    </div>
  );
}
