import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { RecognitionClient } from "@/components/learner/recognition/RecognitionClient";

/**
 * The route keeps its path and its nav id (ROUTE-MAP: /learner/rewards), but
 * the surface behind it is the D6 recognition page, not the retired rewards
 * wall of stars, badges and a streak counter.
 */
export default async function RecognitionPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className={styles.page}><RecognitionClient learnerId={user.id} /></div>;
}
