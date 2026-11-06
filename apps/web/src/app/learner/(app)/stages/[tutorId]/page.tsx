import styles from "@/app/learner/inner-pages.module.css";
import { notFound, redirect } from "next/navigation";
import { getTutorShell } from "@aivo/lesson-shell/server";
import { getCurrentUser } from "@/lib/auth/session";
import { TutorPreviewClient } from "@/components/learner/TutorPreviewClient";
import { getLocale } from "next-intl/server";

/**
 * Tutor preview / locked-tutor page — Aivo redesign W1 §7.4/§7.5.
 * `/learner/stages/:tutorId` (W6 §9 target `/learner/tutors/:id` redirects
 * here — see route-migration-map.md). Unknown tutor slugs 404.
 */
export default async function TutorPreviewPage({
  params,
}: {
  params: Promise<{ tutorId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tutorId } = await params;
  if (tutorId === "homework" || !getTutorShell(tutorId)) notFound();
  return <div className={styles.page}><TutorPreviewClient learnerId={user.id} sessionUserId={user.id} tutorId={tutorId} language={await getLocale()} /></div>;
}
