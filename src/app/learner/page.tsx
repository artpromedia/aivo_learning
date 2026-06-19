import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { Card } from "@/components/primitives/Card";
import { Badge } from "@/components/primitives/Badge";

// Step 4 replaces this with Stage Select + the tutor surfaces (LearnerApp.dc.html).
export default async function LearnerHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Card padding="lg">
        <img src="/assets/mascot-wave.png" alt="" className="ph-mask mx-auto mb-2 h-[140px] w-auto" aria-hidden />
        <h1 className="font-heading text-3xl font-bold text-ink">
          {t("learner.home.greeting", { name: user.name })}
        </h1>
        <p className="mt-2 text-lg text-muted">{t("learner.home.where")}</p>
        <div className="mt-5 flex justify-center">
          <Badge tone="primary" dot>
            {t("auth.shell.comingSoonTitle", { area: t("auth.roles.learner") })}
          </Badge>
        </div>
      </Card>
    </div>
  );
}
