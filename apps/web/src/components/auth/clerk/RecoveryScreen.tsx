"use client";

/**
 * Recovery menu (design contract screen R): every way back in, without ever
 * confirming whether a given identifier has an account.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, Smartphone, KeySquare, LifeBuoy } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { FocusHeading } from "./FocusHeading";

const OPTIONS = [
  { key: "email", href: "/signin/email", icon: Mail, method: "email_code" },
  { key: "sms", href: "/signin/phone", icon: Smartphone, method: "sms_code" },
  { key: "backup", href: "/signin/verify", icon: KeySquare, method: "backup_code" },
  { key: "support", href: "/contact", icon: LifeBuoy, method: "support" },
] as const;

export function RecoveryScreen() {
  const t = useTranslations("auth.recovery");
  return (
    <>
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-[15px] text-muted">{t("subtitle")}</p>

      <ul className="mt-6 space-y-3">
        {OPTIONS.map(({ key, href, icon: Icon, method }) => (
          <li key={key}>
            <Link
              href={href}
              onClick={() => trackAuthEvent("auth_recovery_method_selected", { method })}
              className="flex min-h-[64px] items-center gap-3.5 rounded-input border-[1.5px] border-default bg-card px-4 py-3 transition-colors hover:border-primary-light hover:bg-primary/5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-input bg-primary/10 text-primary" aria-hidden>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-[15px] font-bold text-ink">{t(`${key}Title`)}</span>
                <span className="block text-[13px] leading-snug text-muted">{t(`${key}Body`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-center">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
          {t("back")}
        </Link>
      </p>
    </>
  );
}
