"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Heart, Users, GraduationCap, Brain, Mail, Building2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { signInWithRole } from "@/lib/auth/actions";
import { Input, Label } from "@/components/primitives/Input";
import { cn } from "@/lib/cn";
import { PasswordInput } from "./PasswordInput";
import { AuthSubmitButton } from "./AuthSubmitButton";

type AdultRole = "parent" | "caregiver" | "teacher" | "therapist";
const ROLES: { id: AdultRole; icon: LucideIcon }[] = [
  { id: "parent", icon: Heart },
  { id: "caregiver", icon: Users },
  { id: "teacher", icon: GraduationCap },
  { id: "therapist", icon: Brain },
];

export function SigninForm({ returnTo }: { returnTo?: string }) {
  const t = useTranslations("auth");
  const [role, setRole] = React.useState<AdultRole>("parent");

  return (
    <>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("signin.title")}</h1>
      <p className="mt-1.5 text-center text-[15px] text-muted">{t("signin.subtitle")}</p>

      <form action={signInWithRole} className="mt-5">
        <input type="hidden" name="role" value={role} />
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}

        <Label>{t("signin.roleLabel")}</Label>
        <div className="mb-5 grid grid-cols-2 gap-2">
          {ROLES.map(({ id, icon: Icon }) => {
            const on = role === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setRole(id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-[13px] border-[1.5px] px-3 py-2.5 text-left text-sm font-extrabold transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  on
                    ? "border-primary bg-gradient-primary text-white"
                    : "border-default bg-card text-slate-700 hover:border-primary-light",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg",
                    on ? "bg-white/20 text-white" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                {t(`roles.${id}`)}
              </button>
            );
          })}
        </div>

        <Label htmlFor="signin-email">{t("signin.email")}</Label>
        <Input
          id="signin-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue="parent@example.com"
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p className="mb-4 mt-1.5 text-[13px] text-muted-faint">{t("signin.emailHelp")}</p>

        <Label htmlFor="signin-password">{t("signin.password")}</Label>
        <PasswordInput id="signin-password" name="password" autoComplete="current-password" />
        <div className="mb-5 mt-2">
          <Link
            href="/forgot-password"
            className="text-sm font-extrabold text-primary hover:underline"
          >
            {t("signin.forgot")}
          </Link>
        </div>

        <AuthSubmitButton>{t("signin.cta", { role: t(`roles.${role}`) })}</AuthSubmitButton>
      </form>

      <div className="my-4 flex items-center gap-3.5">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[13px] font-bold text-muted-faint">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form action={signInWithRole}>
        <input type="hidden" name="role" value="parent" />
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <button
          type="submit"
          className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-input border-[1.5px] border-primary-light/60 bg-card px-4 font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Building2 className="size-[19px]" aria-hidden />
          {t("signin.sso")}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/signin/admin" className="font-extrabold text-primary hover:underline">
          {t("signin.adminLink")}
        </Link>
      </p>
    </>
  );
}
