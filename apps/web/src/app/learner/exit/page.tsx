import Link from "next/link";
import { LearnerEntrySupports } from "@/components/auth/LearnerEntrySupports";
import { KeyRound } from "lucide-react";
import styles from "@/app/learner/inner-pages.module.css";
import { getTranslations } from "next-intl/server";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { AuthCard } from "@/components/auth/clerk/AuthCard";
import { SessionEndCleanup } from "@/components/learner/setup/SessionEndCleanup";

/**
 * H3, adult release (design contract §2, board 4g): the "grown-ups only"
 * hand-off out of the learner world, and the one screen both the avatar
 * sign-out link and the save-and-exit support reach.
 *
 * Two things the copy has to be straight about.
 *
 *   THE BUTTON SAYS WHAT IT DOES. It ends the learner session, it is not a
 *   generic "sign out" and not a device switch: the learner session is over
 *   and the next person here is an adult signing in. Naming that in the
 *   button, not only in the paragraph above it, is the D11 a11y requirement,
 *   because a screen-reader user tabbing to the control hears the button and
 *   nothing else.
 *
 *   THE SAVE CLAIM IS ABOUT THE SYSTEM, NOT THE MOMENT. Learner work saves as
 *   it happens; this screen has no read on whether a queued offline write has
 *   landed, so it does not claim one has. Board 4g's "all learner work is
 *   already saved" would be a sync confirmation this page cannot verify.
 *
 * It sits OUTSIDE the (app) route group with the PIN gate, so it still
 * renders once the session is gone. No adult identifiers are rendered here.
 */
export default async function LearnerExitPage() {
  const t = await getTranslations("auth.learner");
  return (
    <main className={`aivo-access aivo-access-learner ${styles.page} ${styles.adult} min-h-screen px-4 py-10 sm:py-16`}>
      {/* Session end: the "just for today" choices from My Learning Setup are
          dropped here, on the one screen that is both the adult release and
          the learner sign-out (design handoff D4). */}
      <SessionEndCleanup />
      <div className="mx-auto w-full max-w-[440px]">
        <LearnerEntrySupports>
        <AuthCard className="aivo-access-card rounded-panel border border-subtle bg-card !p-6 !shadow-none sm:!p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-md bg-action/10 text-action" aria-hidden>
            <KeyRound className="size-7" />
          </div>
          <h1 className="aivo-access-heading mt-1.5 text-center font-heading text-3xl font-bold text-ink">{t("adultOnly")}</h1>
          <p className="mt-2 text-center text-base leading-relaxed text-muted">{t("exitBody")}</p>
          <SignOutForm className="mt-6">
            <button
              type="submit"
              className="aivo-access-primary flex min-h-16 w-full items-center justify-center rounded-input bg-action px-4 py-3 font-heading text-lg font-semibold text-white hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("exitCta")}
            </button>
          </SignOutForm>
          <p className="mt-4 text-center">
            <Link
              href="/learner"
              className="inline-flex min-h-16 items-center gap-1.5 text-sm font-semibold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <span aria-hidden>&larr;</span>
              {t("exitBack")}
            </Link>
          </p>
        </AuthCard>
        </LearnerEntrySupports>
      </div>
    </main>
  );
}
