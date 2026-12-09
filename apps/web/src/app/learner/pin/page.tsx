import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import styles from "@/app/learner/inner-pages.module.css";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { getDb } from "@/server/db/client";
import { resolveDeviceProfiles } from "@/server/auth/device-learner-profiles";
import {
  LearnerProfileForm,
  type LearnerProfileSummary,
} from "@/components/auth/LearnerProfileForm";
import { AivoLogo } from "@/components/brand/AivoLogo";

export const dynamic = "force-dynamic";

/**
 * H2, the learner PIN gate (design contract §2, board 4f). A thin page over
 * the EXISTING learner flow: same device-profile registry, same
 * LearnerProfileForm pad (fixed architecture: learners never touch Clerk, no
 * adult identifiers rendered). /signin/learner keeps working unchanged; this
 * route exists so the learner world has its own stable address.
 *
 * It sits OUTSIDE the (app) route group on purpose. The group's layout
 * requires a learner role, and the whole point of this screen is that nobody
 * has signed in yet.
 */
export default async function LearnerPinPage() {
  if (accessEntryEnabled()) redirect("/signin/learner");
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
    <main className={`aivo-access aivo-access-learner ${styles.page} min-h-screen px-4 py-10 sm:py-16`}>
      <div className="mx-auto w-full max-w-[520px]">
        <div className="mb-5 flex justify-center">
          <AivoLogo className="h-[46px] w-auto" />
        </div>
        <div className="aivo-access-card w-full rounded-panel border border-subtle bg-card p-5 sm:p-8">
          <LearnerProfileForm profiles={profiles} />
        </div>
      </div>
    </main>
  );
}
