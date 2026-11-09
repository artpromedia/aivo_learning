import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { EntryCheckClient } from "@/components/learner/entry-check/EntryCheckClient";

/**
 * /learner/entry-check/[sessionId] (design handoff D01): the bounded entry
 * check runner. The server owns scoring and every status transition; this
 * page stays thin (session/PIN gating comes from the (app) layout).
 */
export default async function EntryCheckPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { sessionId } = await params;
  return (
    <div className={styles.page}>
    <main id="main" className="min-h-[60vh] px-4 py-6 sm:px-6" style={{ background: "var(--learner-warm-page, var(--canvas))" }}>
      <EntryCheckClient learnerId={user.id} sessionId={sessionId} />
    </main>
      </div>
  );
}
