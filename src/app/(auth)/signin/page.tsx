import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { AuthShell, AuthAside } from "@/components/auth/AuthShell";
import { AuthAdultLearnerToggle } from "@/components/auth/AuthAdultLearnerToggle";
import { SigninForm } from "@/components/auth/SigninForm";

export default async function SigninPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const t = await getTranslations("auth.adultPanel");
  return (
    <AuthShell
      aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}
    >
      <div className="mb-5 flex justify-center">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[46px] w-auto" />
      </div>
      <AuthAdultLearnerToggle active="adult" />
      <SigninForm />
    </AuthShell>
  );
}
