"use client";

/**
 * Recovery menu (design contract screen N3): every way back in, without ever
 * confirming whether a given identifier has an account. Six doors collapse to
 * the methods this ENVIRONMENT certifies (the menu never lists a method the
 * surface doesn't offer — pre-auth we cannot know what the ACCOUNT holds, so
 * capability is the honest gate), ending in identity review as the one
 * review-of-last-resort. The learner's PIN world is explicitly unaffected.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, Smartphone, KeySquare, LifeBuoy, MonitorSmartphone, Sparkles } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import {
  defaultAuthCapabilities,
  methodAvailable,
  type AuthCapabilities,
} from "@/lib/auth/capabilities";
import { FocusHeading } from "./FocusHeading";

const OPTIONS = [
  { key: "email", href: "/signin/email", icon: Mail, method: "email_code" },
  { key: "sms", href: "/signin/phone", icon: Smartphone, method: "sms_code" },
  { key: "backup", href: "/signin/verify", icon: KeySquare, method: "backup_code" },
  { key: "device", href: "/signin", icon: MonitorSmartphone, method: "trusted_device" },
  { key: "support", href: "/contact", icon: LifeBuoy, method: "support" },
] as const;

export function RecoveryScreen({ capabilities, emailOnly = false }: { capabilities?: AuthCapabilities; emailOnly?: boolean }) {
  const t = useTranslations("auth.recovery");
  const tLearner = useTranslations("auth.learner");
  const caps = capabilities ?? defaultAuthCapabilities();
  // The SMS door only exists where the phone capability is certified —
  // offering it against an instance with no phone_code strands the user on
  // the exact dead-end this screen exists to prevent.
  const options = OPTIONS.filter(({ key }) => key !== "sms" || (!emailOnly && methodAvailable(caps, "phone_code")));

  return (
    <div data-testid="auth-recovery-menu">
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-base text-muted">{t("subtitle")}</p>

      <ul className="mt-6 space-y-3">
        {options.map(({ key, href, icon: Icon, method }) => (
          <li key={key}>
            <Link
              href={emailOnly && key === "email" ? "/signin?adult=1&recovery=1" : href}
              onClick={() => trackAuthEvent("auth_recovery_method_selected", { method })}
              className="flex min-h-[64px] items-center gap-3.5 rounded-input border-[1.5px] border-default bg-card px-4 py-3 transition-colors hover:border-primary-light hover:bg-primary/5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-input bg-primary/10 text-primary" aria-hidden>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-base font-bold text-ink">{t(`${key}Title`)}</span>
                <span className="block text-sm leading-snug text-muted">{t(`${key}Body`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-input border-[1.5px] border-dashed border-default px-4 py-4 text-center">
        <p className="font-heading text-base font-bold text-ink">{t("nothingTitle")}</p>
        <p className="mt-1 text-sm leading-snug text-muted">{t("nothingBody")}</p>
        <Link
          href="/signin/review"
          onClick={() => trackAuthEvent("auth_recovery_method_selected", { method: "identity_review" })}
          data-testid="auth-recovery-start-review"
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-full border-[1.5px] border-primary px-4 font-extrabold text-primary transition-colors hover:bg-primary/5"
        >
          {t("startReview")}
        </Link>
      </div>

      <div className="mt-5 rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-left">
        <p className="flex items-start gap-2 text-sm font-bold leading-snug text-teal-800">
          <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
          {tLearner("unaffected")}
        </p>
      </div>

      <p className="mt-5 text-center">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
          {t("back")}
        </Link>
      </p>
    </div>
  );
}
