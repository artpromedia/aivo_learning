import styles from "@/app/learner/inner-pages.module.css";
import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { LearnerSurfaces } from "@/components/learner/LearnerSurfaces";

// Learner-facing work surfaces; the signed-in learner works on their OWN surfaces (self-scoped server-side).
export default async function LearnerSurfacesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <div className={styles.page}><LearnerSurfaces learnerId={user.id} /></div>;
}
