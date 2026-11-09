"use client";

import * as React from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Lock, Shield } from "lucide-react";
import { acceptInviteWithPassword } from "@/lib/auth/actions";
import { AivoLogo } from "@/components/brand/AivoLogo";

const ROLE_LABEL: Record<string, string> = {
  PARENT: "parent / guardian",
  DISTRICT_ADMIN: "district administrator",
  SCHOOL_ADMIN: "school administrator",
  SPED_LEAD: "SPED lead",
  TEACHER: "teacher",
  THERAPIST: "therapist",
  CAREGIVER: "caregiver",
  NONPROFIT_ADMIN: "nonprofit administrator",
  FOUNDATION_ADMIN: "foundation administrator",
};

/**
 * Set-password form that creates/activates the invited account. For a guardian
 * invite the server action routes to the parent assessment on success; for staff
 * it routes to the role home. Errors come back through useActionState.
 */
export function WelcomeAcceptForm({
  token,
  email,
  name,
  role,
  isGuardian,
  orgName,
  schoolName,
}: {
  token: string;
  email: string;
  name: string | null;
  role: string;
  isGuardian: boolean;
  orgName: string | null;
  schoolName: string | null;
}) {
  const t = useTranslations("team.accept");
  const [state, formAction, pending] = useActionState(acceptInviteWithPassword, {});
  const roleLabel = ROLE_LABEL[role.toUpperCase()] ?? role.toLowerCase();
  const where = schoolName || orgName;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--workspace-warm-canvas)]">
      <header className="mx-auto flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-7">
        <AivoLogo className="h-[30px] w-auto" />
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> Secure invitation
        </span>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-6 sm:pt-10">
        <div data-testid="invite-preview" className="w-full max-w-[480px] rounded-panel border border-default bg-card px-5 py-7 sm:px-8 sm:py-9">
          <h1 className="text-start font-heading text-3xl font-bold text-ink">
            {isGuardian ? t("guardianWelcomeTitle") : "Set up your account"}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-center text-base leading-relaxed text-muted">
            {isGuardian ? (
              <>
                You&apos;ve been invited to set up your child&apos;s learning on Aivo
                {where ? <> by <span className="font-extrabold text-ink">{where}</span></> : null}. Create your
                password, then we&apos;ll walk you through a short assessment and your child&apos;s first
                activities.
              </>
            ) : (
              <>
                You&apos;re joining{where ? <> <span className="font-extrabold text-ink">{where}</span></> : null} as
                a <span className="font-extrabold text-ink">{roleLabel}</span>. Choose a password to finish
                setting up your account.
              </>
            )}
          </p>

          <div className="mt-4 rounded-lg bg-primary/5 px-3.5 py-3 text-center text-sm text-muted">
            Signing in as <span className="font-extrabold text-ink">{email}</span>
            {name ? <> · {name}</> : null}
          </div>

          <form action={formAction} className="mt-5 space-y-3.5">
            <input type="hidden" name="token" value={token} />
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-extrabold text-ink">
                Create a password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="w-full rounded-lg border border-default bg-card px-3.5 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>
            <div>
              <label htmlFor="confirm" className="mb-1.5 block text-sm font-extrabold text-ink">
                Confirm password
              </label>
              <input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="w-full rounded-lg border border-default bg-card px-3.5 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>

            {state?.error ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-journey-status-failure-fg">
                {state.error}
              </p>
            ) : null}

            <button
              data-testid="invite-accept-cta"
              type="submit"
              disabled={pending}
              className="mt-1 h-[54px] w-full rounded-lg bg-gradient-primary font-heading text-lg font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {pending ? "Setting up…" : isGuardian ? "Create account & start" : "Create account"}
            </button>
            <Link
              href="/"
              data-testid="invite-decline"
              className="block pt-1 text-center text-sm font-extrabold text-muted"
            >
              Go back
            </Link>
          </form>

          <p className="mt-3 flex items-start justify-center gap-1.5 text-xs leading-relaxed text-muted-faint">
            <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Invitations are single-use and expire automatically.
          </p>
        </div>
      </main>
    </div>
  );
}
