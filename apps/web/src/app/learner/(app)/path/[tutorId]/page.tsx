import styles from "@/app/learner/inner-pages.module.css";
import { notFound, redirect } from "next/navigation";
import { getTutorShell } from "@aivo/lesson-shell/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PathMapClient } from "@/components/learner/PathMapClient";

/** FX02 path map: `/learner/path/:tutorId`. Unknown tutor slugs 404. */
export default async function LearnerPathPage({ params }: { params: Promise<{ tutorId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tutorId } = await params;
  if (tutorId === "homework" || !getTutorShell(tutorId)) notFound();
  return <div className={styles.page}><PathMapClient learnerId={user.id} tutorId={tutorId} /></div>;
}
