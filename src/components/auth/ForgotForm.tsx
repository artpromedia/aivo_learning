"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, MailCheck, ArrowLeft } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";

export function ForgotForm() {
  const t = useTranslations("auth.forgot");
  const [sent, setSent] = React.useState(false);

  return (
    <>
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>

      {sent ? (
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-teal-50">
            <MailCheck className="size-7 text-teal-600" aria-hidden />
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("sentTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{t("sentBody")}</p>
        </div>
      ) : (
        <>
          <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="mb-6 mt-1.5 text-center text-[15px] leading-relaxed text-muted">
            {t("subtitle")}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
          >
            <Label htmlFor="fp-email">{t("email")}</Label>
            <Input
              id="fp-email"
              name="email"
              type="email"
              defaultValue="parent@example.com"
              leftIcon={<Mail className="size-[18px]" aria-hidden />}
            />
            <p className="mb-5 mt-1.5 text-[13px] text-muted-faint">{t("emailHelp")}</p>
            <Button type="submit" size="lg" shape="rounded" fullWidth>
              {t("send")}
            </Button>
          </form>
        </>
      )}

      <div className="mt-5 flex justify-center">
        <Link
          href="/signin"
          className="inline-flex items-center gap-2 text-sm font-extrabold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
      </div>
    </>
  );
}
