"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { User, Mail, Users, GraduationCap, School, Building2, BadgeCheck, type LucideIcon } from "lucide-react";
import { PLAN_CATALOG } from "@aivo/billing-entitlements";
import { minLengthFor, precheckPassword } from "@aivo/security/password-policy-shared";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { rememberSignupPlan, rememberSignupTrialIntent, type SignupPlanId } from "@/lib/api/signupPlan";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";
import { PasswordInput } from "./PasswordInput";
import { RoleSelect } from "./RoleSelect";
import { AivoLogo } from "@/components/brand/AivoLogo";

type SignupRole = "PARENT" | "TEACHER" | "SCHOOL_ADMIN" | "DISTRICT_ADMIN";
const ROLE_OPTS: { id: SignupRole; icon: LucideIcon; labelKey: string; subKey: string }[] = [
  { id: "PARENT", icon: Users, labelKey: "parentRole", subKey: "parentRoleSub" },
  { id: "TEACHER", icon: GraduationCap, labelKey: "teacherRole", subKey: "teacherRoleSub" },
  { id: "SCHOOL_ADMIN", icon: School, labelKey: "schoolAdminRole", subKey: "schoolAdminRoleSub" },
  { id: "DISTRICT_ADMIN", icon: Building2, labelKey: "districtAdminRole", subKey: "districtAdminRoleSub" },
];

/** "$119.00" from the canonical catalog — never assembled from a literal. */
function planMonthlyPrice(plan: SignupPlanId): string {
  const cents = PLAN_CATALOG[plan].amountCents ?? 0;
  return `$${(cents / 100).toFixed(2)}`;
}

export function SignupForm({ returnTo, plan }: { returnTo?: string; plan?: SignupPlanId }) {
  const t = useTranslations("auth.signup");
  const tAccess = useTranslations("auth.access");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const router = useRouter();
  const [role, setRole] = React.useState<SignupRole>("PARENT");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  // The plan selection is a parent-flow concept; other roles ignore it.
  const planForRole = role === "PARENT" ? plan : undefined;

  // Persist the choice so onboarding preselects it even if the returnTo query
  // is lost along the verify-email → sign-in hops (same-tab journeys).
  React.useEffect(() => {
    if (plan) rememberSignupPlan(plan);
    if (typeof window !== "undefined") {
      const intent = new URLSearchParams(window.location.search).get("intent");
      if (intent === "trial") rememberSignupTrialIntent("trial");
    }
  }, [plan]);

  // The signup hint and pre-submit check run the SAME policy the server
  // enforces (identity-svc evaluatePassword), so a password that passes here
  // is only ever rejected server-side for the checks a client can't run
  // (breach / reuse) — never for length or strength the hint understated.
  const minLen = minLengthFor(role);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setErr(t("incomplete"));
      return;
    }
    const pre = precheckPassword(password, { role, email: email.trim(), name: name.trim() });
    if (!pre.ok) {
      setErr(passwordPolicyMessage(tPolicy, pre.reasons, minLen) ?? t("error"));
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
        | { status: "error"; error?: { message?: string; details?: string[]; minLength?: number } }
        | null;
      if (!res.ok || !body || body.status !== "success") {
        const errBody = body && body.status === "error" ? body.error : null;
        const reasonText = passwordPolicyMessage(tPolicy, errBody?.details, errBody?.minLength ?? minLen);
        setErr(reasonText ?? errBody?.message ?? t("error"));
        return;
      }
      // Carry the plan through the post-signup redirect chain: verify-email →
      // sign-in → returnTo. With no explicit returnTo, a plan-carrying parent
      // lands directly in onboarding with the plan preselected.
      const effectiveReturnTo =
        returnTo ?? (planForRole ? `/onboarding/learner/new?plan=${planForRole}` : undefined);
      router.push(
        `/verify-email?email=${encodeURIComponent(email.trim())}${effectiveReturnTo ? `&returnTo=${encodeURIComponent(effectiveReturnTo)}` : ""}`,
      );
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-4 flex justify-center">
        <AivoLogo className="h-[46px] w-auto" />
      </div>
      <h1 className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="aivo-access-lede mb-6 mt-1.5 text-center text-base text-muted">{t("subtitle")}</p>

      {planForRole && (
        <div className="mb-5 rounded-input border border-primary/25 bg-primary/5 px-4 py-3">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-primary-dark">
            <BadgeCheck className="size-4 shrink-0" aria-hidden />
            {t("planStarting", { plan: PLAN_CATALOG[planForRole].displayName })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {planForRole === "free"
              ? t("planFreeSummary")
              : t("planPaidSummary", { price: planMonthlyPrice(planForRole) })}
          </p>
          <p className="mt-0.5 text-xs text-muted">{t("planChangeNote")}</p>
        </div>
      )}

      <form onSubmit={submit}>
        <Label htmlFor="su-name">{t("fullName")}</Label>
        <Input
          id="su-name"
          name="name"
          autoComplete="name"
          containerClassName="aivo-access-field"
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
          autoComplete="email"
          containerClassName="aivo-access-field"
          aria-describedby="su-email-help"
          type="email"
          inputMode="email"
          dir="ltr"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("emailPh")}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p id="su-email-help" className="mb-4 mt-1.5 text-sm text-muted">{t("emailHelp")}</p>

        <Label htmlFor="su-password">{t("password")}</Label>
        <PasswordInput
          id="su-password"
          name="password"
          showLabel={tAccess("showPassword")}
          hideLabel={tAccess("hidePassword")}
          aria-describedby="su-password-help"
          containerClassName="aivo-access-field"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        <p id="su-password-help" className="mb-4 mt-1.5 text-sm text-muted">{tPolicy("hint", { min: minLen })}</p>

        <RoleSelect
          label={t("iam")}
          variant="radio"
          value={role}
          onChange={setRole}
          options={ROLE_OPTS.map(({ id, icon, labelKey, subKey }) => ({
            id,
            icon,
            label: t(labelKey),
            sub: t(subKey),
          }))}
        />

        {err && (
          <p role="alert" className="aivo-access-alert mb-3 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700">{err}</p>
        )}

        <Button type="submit" className="aivo-access-primary" size="lg" shape="rounded" fullWidth loading={busy} disabled={busy}>
          {t("create")}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {t("haveAccount")}{" "}
        <Link href="/signin" className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {t("signin")}
        </Link>
      </p>
    </>
  );
}
