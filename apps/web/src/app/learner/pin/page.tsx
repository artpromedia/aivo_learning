import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { getDb } from "@/server/db/client";
import { resolveDeviceProfiles } from "@/server/auth/device-learner-profiles";
import { AuthCard } from "@/components/auth/clerk/AuthCard";
import {
  LearnerProfileForm,
  type LearnerProfileSummary,
} from "@/components/auth/LearnerProfileForm";

export const dynamic = "force-dynamic";

/**
 * H2 — learner PIN gate (design contract §2). A thin page over the EXISTING
 * learner flow: same device-profile registry, same LearnerProfileForm/PinPad
 * logic (fixed architecture — learners never touch Clerk, no adult
 * identifiers rendered). /signin/learner keeps working unchanged; this route
 * exists so the learner world has its own stable address.
 */
export default async function LearnerPinPage() {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));

  const t = await getTranslations("auth.learner");
  const db = await getDb();
  const { profiles: resolved } = await resolveDeviceProfiles(db);
  const profiles: readonly LearnerProfileSummary[] = resolved.map((p) => ({
    id: p.id,
    name: p.name,
    initials: p.initials,
  }));

  return (
    <main className="auth-stage min-h-screen px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-[520px]">
        <div className="mb-5 flex justify-center">
          <img src="/assets/aivo-logo-purple.png" alt={t("brandAlt")} className="h-[46px] w-auto" />
        </div>
        <div className="w-full rounded-card border border-white bg-card p-7 shadow-auth sm:p-9">
          <LearnerProfileForm profiles={profiles} />
        </div>
      </div>
    </main>
  );
}
