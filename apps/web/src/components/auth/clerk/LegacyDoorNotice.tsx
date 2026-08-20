"use client";

/**
 * "Right password, wrong door" (design contract spec/05 + the unnamed screen
 * between D and N1 in screens/screen-specifications.md).
 *
 * Rendered by /signin/legacy after a 403 clerk_required: the credential was
 * VERIFIED (the most important sentence on the screen affirms it), no legacy
 * session was issued, and the tenant now signs in through the Clerk door.
 * The org name arrives via the sealed notice cookie — never a URL param.
 * Enumeration note: this screen is reachable ONLY after a successful
 * credential check, so naming the tenant discloses nothing; pre-auth the
 * same input yields the neutral no-match string.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightCircle, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { FocusHeading } from "./FocusHeading";

export function LegacyDoorNotice({ org }: { org: string | null }) {
  const t = useTranslations("auth.legacy");
  const router = useRouter();

  return (
    <div data-testid="auth-legacy-clerk-required" className="text-center">
      <div className="mx-auto mb-5 grid size-16 place-items-center rounded-input bg-primary/10 text-primary" aria-hidden>
        <ArrowRightCircle className="size-8" />
      </div>
      <FocusHeading className="font-heading text-2xl font-bold text-ink sm:text-3xl">
        {t("clerkRequiredTitle")}
      </FocusHeading>
      <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
        {org ? t("clerkRequiredBody", { org }) : t("clerkRequiredBodyNoOrg")}
      </p>

      <div className="mt-6 flex flex-col gap-3">
        <Button
          type="button"
          size="lg"
          shape="rounded"
          fullWidth
          onClick={() => router.push("/signin")}
          data-testid="auth-legacy-continue-org"
        >
          {org ? t("continueWithOrg", { org }) : t("continueGeneric")}
        </Button>
        <Link
          href="/signin/review"
          className="inline-flex min-h-[44px] items-center justify-center text-sm font-extrabold text-primary hover:underline"
        >
          {t("notMyOrg")}
        </Link>
      </div>

      <div className="mt-5 rounded-input border border-sky-200 bg-sky-50 px-4 py-3.5 text-left">
        <p className="flex items-start gap-2 text-[13.5px] font-bold leading-snug text-sky-800">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("parentNote")}
        </p>
      </div>
    </div>
  );
}
