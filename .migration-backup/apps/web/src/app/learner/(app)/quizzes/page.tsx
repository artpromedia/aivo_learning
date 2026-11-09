import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { QuizzesClient } from "@/components/learner/QuizzesClient";

/** Learner quiz list — published quizzes from the learner's own teachers.
 *  family-svc derives the learner from the session token (LEARNER role), so
 *  the page only guards for a signed-in session. */
export default async function LearnerQuizzesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className={styles.page}><QuizzesClient /></div>;
}
