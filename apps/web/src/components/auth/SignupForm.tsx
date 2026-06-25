"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { User, Mail, Users, GraduationCap, School, Building2, type LucideIcon } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { PasswordInput } from "./PasswordInput";
import { cn } from "@/lib/cn";

type SignupRole = "PARENT" | "TEACHER" | "SCHOOL_ADMIN" | "DISTRICT_ADMIN";
const ROLE_OPTS: { id: SignupRole; icon: LucideIcon; labelKey: string; subKey: string }[] = [
  { id: "PARENT", icon: Users, labelKey: "parentRole", subKey: "parentRoleSub" },
  { id: "TEACHER", icon: GraduationCap, labelKey: "teacherRole", subKey: "teacherRoleSub" },
  { id: "SCHOOL_ADMIN", icon: School, labelKey: "schoolAdminRole", subKey: "schoolAdminRoleSub" },
  { id: "DISTRICT_ADMIN", icon: Building2, labelKey: "districtAdminRole", subKey: "districtAdminRoleSub" },
];

export function SignupForm() {
  const t = useTranslations("auth.signup");
  const router = useRouter();
  const [role, setRole] = React.useState<SignupRole>("PARENT");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || password.length < 8) {
      setErr(t("incomplete"));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, role }),
      });
      const body = (await res.json().catch(() => null)) as
        | { status: "success"; data?: { userId?: string } }
        | { status: "error"; error?: { message?: string } }
        | null;
      if (!res.ok || !body || body.status !== "success") {
        const msg = body && body.status === "error" ? body.error?.message : null;
        setErr(msg ?? t("error"));
        return;
      }
      router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-4 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mb-6 mt-1.5 text-center text-[15px] text-muted">{t("subtitle")}</p>

      <form onSubmit={submit}>
        <Label htmlFor="su-name">{t("fullName")}</Label>
        <Input
          id="su-name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("fullNamePh")}
          leftIcon={<User className="size-[18px]" aria-hidden />}
        />
        <div className="h-4" />

        <Label htmlFor="su-email">{t("email")}</Label>
        <Input
          id="su-email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("emailPh")}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p className="mb-4 mt-1.5 text-[13px] text-muted-faint">{t("emailHelp")}</p>

        <Label htmlFor="su-password">{t("password")}</Label>
        <PasswordInput id="su-password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        <p className="mb-4 mt-1.5 text-[13px] text-muted-faint">{t("passwordHelp")}</p>

        <Label>{t("iam")}</Label>
        <div role="radiogroup" className="mb-5 grid gap-2.5 sm:grid-cols-2">
          {ROLE_OPTS.map(({ id, icon: Icon, labelKey, subKey }) => {
            const on = role === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setRole(id)}
                className={cn(
                  "flex items-center gap-3.5 rounded-input border-2 px-4 py-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  on ? "border-primary bg-primary/5" : "border-default bg-card hover:border-primary-light",
                )}
              >
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", on ? "border-primary" : "border-slate-300")}>
                  {on && <span className="size-2.5 rounded-full bg-primary" />}
                </span>
                <Icon className={cn("size-6", on ? "text-primary" : "text-slate-500")} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-[15px] font-extrabold text-ink">{t(labelKey)}</span>
                  <span className="block text-[12.5px] text-muted">{t(subKey)}</span>
                </span>
              </button>
            );
          })}
        </div>

        {err && (
          <p role="alert" className="mb-3 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13.5px] font-bold text-red-700">{err}</p>
        )}

        <Button type="submit" size="lg" shape="rounded" fullWidth loading={busy} disabled={busy}>
          {t("create")}
        </Button>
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
