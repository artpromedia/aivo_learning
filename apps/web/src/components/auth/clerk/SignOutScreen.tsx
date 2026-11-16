"use client";

/**
 * Sign-out finisher (ADR 0022 Phase 6, step 6). The server action has ALREADY
 * cleared aivo_session / aivo_impersonator; this client page ends the Clerk
 * browser session too, then returns to the unified start. A full navigation
 * (not router.push) clears any cached signed-in RSC payloads.
 */
import * as React from "react";
import { clearAvailabilityCache } from "@/lib/api/effective-availability";
import { clearSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { FocusHeading } from "./FocusHeading";
import { purgeLessonShellClientStores } from "@/lib/lesson-shell/clientStoreScope";

export function SignOutScreen() {
  const t = useTranslations("auth.signout");
  const clerk = useClerk();
  const startedRef = React.useRef(false);

  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    clearAvailabilityCache();
    // An unsaved child from this account must not stay in the tab for the next one.
    clearSessionPendingLearnerCreate();
    void purgeLessonShellClientStores();
    void clerk
      .signOut()
      .catch(() => {
        /* Clerk session may already be gone — still return to start. */
      })
      .finally(() => {
        window.location.assign("/signin");
      });
  }, [clerk]);

  return (
    <div className="text-center" aria-live="polite">
      <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
      <FocusHeading className="font-heading text-2xl font-bold text-ink">{t("title")}</FocusHeading>
      <p className="mx-auto mt-3 max-w-sm text-base text-muted">{t("body")}</p>
    </div>
  );
}
