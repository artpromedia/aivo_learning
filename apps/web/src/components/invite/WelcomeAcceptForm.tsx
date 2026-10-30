"use client";

import * as React from "react";
import { useActionState } from "react";
import Link from "next/link";
import { Lock, Shield } from "lucide-react";
import { acceptInviteWithPassword } from "@/lib/auth/actions";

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
  const [state, formAction, pending] = useActionState(acceptInviteWithPassword, {});
  const roleLabel = ROLE_LABEL[role.toUpperCase()] ?? role.toLowerCase();
  const where = schoolName || orgName;

  return (
    <div className="theme-cool flex min-h-screen flex-col bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#F1EAFE_0%,transparent_55%)] bg-[#F4F1FA]">
      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between px-7 py-[18px]">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
        <span className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> Secure invitation
        </span>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-16 pt-2">
        <div data-testid="invite-preview" className="w-full max-w-[480px] animate-pop-in rounded-[26px] bg-white px-8 py-9 shadow-[0_24px_60px_-28px_rgb(var(--brand-600-rgb)/0.3)]">
          <h1 className="text-center font-heading text-[25px] font-bold text-ink">
            {isGuardian ? "Welcome to AIVO Learning" : "Set up your account"}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-muted">
            {isGuardian ? (
              <>
                You&apos;ve been invited to set up your child&apos;s learning on AIVO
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

          <div className="mt-4 rounded-[14px] bg-primary/5 px-3.5 py-3 text-center text-[13.5px] text-muted">
            Signing in as <span className="font-extrabold text-ink">{email}</span>
            {name ? <> · {name}</> : null}
          </div>

          <form action={formAction} className="mt-5 space-y-3.5">
            <input type="hidden" name="token" value={token} />
            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13.5px] font-extrabold text-ink">
                Create a password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="w-full rounded-[12px] border border-default bg-card px-3.5 py-2.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>
            <div>
              <label htmlFor="confirm" className="mb-1.5 block text-[13.5px] font-extrabold text-ink">
                Confirm password
              </label>
              <input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="w-full rounded-[12px] border border-default bg-card px-3.5 py-2.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>

            {state?.error ? (
              <p role="alert" className="rounded-[12px] bg-red-50 px-3.5 py-2.5 text-[13.5px] font-semibold text-error">
                {state.error}
              </p>
            ) : null}

            <button
              data-testid="invite-accept-cta"
              type="submit"
              disabled={pending}
              className="mt-1 h-[54px] w-full rounded-[16px] bg-gradient-primary font-heading text-[18px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {pending ? "Setting up…" : isGuardian ? "Create account & start" : "Create account"}
            </button>
            <Link
              href="/"
              data-testid="invite-decline"
              className="block pt-1 text-center text-[14.5px] font-extrabold text-muted"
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
