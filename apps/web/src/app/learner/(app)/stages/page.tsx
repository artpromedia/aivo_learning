import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { StagesClient } from "@/components/learner/StagesClient";
import { SubjectsBrowser } from "@/components/learner/subjects/SubjectsBrowser";
import { getLocale } from "next-intl/server";

export default async function StagesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (flags.learnerSubjectsV1) {
    return <SubjectsBrowser learnerId={user.id} />;
  }
  return <div className={styles.page}><StagesClient learnerId={user.id} sessionUserId={user.id} language={await getLocale()} /></div>;
}
