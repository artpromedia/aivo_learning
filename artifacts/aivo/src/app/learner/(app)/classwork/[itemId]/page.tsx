import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ClassworkItemClient } from "@/components/learner/ClassworkItemClient";

/** One classwork item (Classroom Sync L2): instructions, attachments, source link, dual status, companion launch. */
export default async function LearnerClassworkItemPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { itemId } = await params;
  return <div className={styles.page}><ClassworkItemClient learnerId={user.id} itemId={itemId} /></div>;
}
