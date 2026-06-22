"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Mail, Building2, ShieldCheck } from "lucide-react";
import { signInWithRole } from "@/lib/auth/actions";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "./PasswordInput";
import { AuthSubmitButton } from "./AuthSubmitButton";

export function AdminSigninForm() {
  const t = useTranslations("auth");

  return (
    <>
      <div className="mb-5 flex flex-col items-center gap-1">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-9 w-auto" />
        <span className="font-body text-[11px] font-extrabold uppercase tracking-[0.32em] text-secondary">
          {t("admin.badge")}
        </span>
      </div>
      <h1 className="text-center font-heading text-2xl font-bold text-ink">{t("admin.title")}</h1>
      <p className="mb-6 mt-1.5 text-center text-[15px] text-muted">{t("admin.subtitle")}</p>

      <form action={signInWithRole}>
        <input type="hidden" name="role" value="platform_admin" />
        <Label htmlFor="admin-email">{t("signin.email")}</Label>
        <Input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue="alex@schooldistrict.org"
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <div className="h-4" />
        <Label htmlFor="admin-password">{t("signin.password")}</Label>
        <PasswordInput id="admin-password" name="password" autoComplete="current-password" />
        <div className="mb-5 mt-2">
          <Link href="/forgot-password" className="text-sm font-extrabold text-primary hover:underline">
            {t("signin.forgot")}
          </Link>
        </div>
        <AuthSubmitButton>{t("admin.signin")}</AuthSubmitButton>
      </form>

      <div className="my-4 flex items-center gap-3.5">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[13px] font-bold text-muted-faint">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form action={signInWithRole} className="mb-4">
        <input type="hidden" name="role" value="platform_admin" />
        <button
          type="submit"
          className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-input border-[1.5px] border-primary-light/60 bg-card px-4 font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Building2 className="size-[18px]" aria-hidden />
          {t("admin.orgSso")}
        </button>
      </form>

      <div className="flex items-center gap-3 rounded-input border border-teal-100 bg-teal-50 px-4 py-3">
        <ShieldCheck className="size-5 shrink-0 text-teal-600" aria-hidden />
        <div className="text-[13px] leading-snug text-slate-600">
          <b className="text-ink">{t("admin.useOrgTitle")}</b>
          <br />
          {t("admin.useOrgBody")}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/signin" className="font-extrabold text-primary hover:underline">
          {t("admin.backToFamilies")}
        </Link>
      </p>
    </>
  );
}
