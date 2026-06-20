"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { User, Mail, Users } from "lucide-react";
import { signInWithRole } from "@/lib/auth/actions";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "./PasswordInput";
import { AuthSubmitButton } from "./AuthSubmitButton";

export function SignupForm() {
  const t = useTranslations("auth.signup");
  return (
    <>
      <div className="mb-4 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mb-6 mt-1.5 text-center text-[15px] text-muted">{t("subtitle")}</p>

      <form action={signInWithRole}>
        <input type="hidden" name="role" value="parent" />

        <Label htmlFor="su-name">{t("fullName")}</Label>
        <Input
          id="su-name"
          name="name"
          placeholder={t("fullNamePh")}
          leftIcon={<User className="size-[18px]" aria-hidden />}
        />
        <div className="h-4" />

        <Label htmlFor="su-email">{t("email")}</Label>
        <Input
          id="su-email"
          name="email"
          type="email"
          placeholder={t("emailPh")}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p className="mb-4 mt-1.5 text-[13px] text-muted-faint">{t("emailHelp")}</p>

        <Label htmlFor="su-password">{t("password")}</Label>
        <PasswordInput id="su-password" name="password" autoComplete="new-password" />
        <p className="mb-4 mt-1.5 text-[13px] text-muted-faint">{t("passwordHelp")}</p>

        <Label>{t("iam")}</Label>
        <div className="mb-6 flex items-center gap-3.5 rounded-input border-2 border-primary bg-primary/5 px-4 py-3.5">
          <span className="grid size-5 place-items-center rounded-full border-2 border-primary">
            <span className="size-2.5 rounded-full bg-primary" />
          </span>
          <Users className="size-6 text-primary" aria-hidden />
          <div>
            <div className="text-[15px] font-extrabold text-ink">{t("parentRole")}</div>
            <div className="text-[13px] text-muted">{t("parentRoleSub")}</div>
          </div>
        </div>

        <AuthSubmitButton>{t("create")}</AuthSubmitButton>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {t("haveAccount")}{" "}
        <Link href="/signin" className="font-extrabold text-primary hover:underline">
          {t("signin")}
        </Link>
      </p>
    </>
  );
}
