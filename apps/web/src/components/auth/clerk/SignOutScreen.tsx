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
    <section>
      <h1>Signing out</h1>
      <p role="alert">{failure === "storage"
        ? "Your account is signed out. Device storage could not be cleared."
        : "The account service could not finish signing you out."}</p>
      <button type="button" onClick={() => void finishSignOut()}>Retry sign-out</button>
    </section>
  );
  return (
    <div className="text-center" aria-live="polite">
      <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
      <FocusHeading className="font-heading text-2xl font-bold text-ink">{t("title")}</FocusHeading>
      <p className="mx-auto mt-3 max-w-sm text-base text-muted">{t("body")}</p>
    </div>
  );
}
