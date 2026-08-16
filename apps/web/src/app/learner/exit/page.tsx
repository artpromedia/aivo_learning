import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/lib/auth/actions";
import { AuthCard } from "@/components/auth/clerk/AuthCard";

/**
 * H3 — adult release (design contract §2): the "grown-ups only" hand-off out
 * of the learner world. Ends the learner session via the standard sign-out
 * action (learner PIN flow itself is untouched) and returns to the adult
 * sign-in. No adult identifiers are rendered on this screen.
 */
export default async function LearnerExitPage() {
  const t = await getTranslations("auth.learner");
  return (
    <main className="auth-stage min-h-screen px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-[440px]">
        <AuthCard>
          <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("adultOnly")}</h1>
          <p className="mt-2 text-center text-[15px] leading-relaxed text-muted">{t("exitBody")}</p>
          <form action={signOutAction} className="mt-6">
            <button
              type="submit"
              className="flex min-h-[54px] w-full items-center justify-center rounded-input bg-gradient-primary-br font-heading text-lg font-semibold text-white shadow-purple transition-all hover:brightness-[1.03]"
            >
              {t("exitCta")}
            </button>
          </form>
          <p className="mt-4 text-center">
            <Link
              href="/learner"
              className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline"
            >
              {t("exitBack")}
            </Link>
          </p>
        </AuthCard>
      </div>
    </main>
  );
}
