import styles from "@/app/learner/inner-pages.module.css";
import { SessionReviewClient } from "@/components/learner/lesson-shell/SessionReviewClient";

export default async function SessionReviewPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return (
    <div className={styles.page}>
    <main
      id="main"
      className="min-h-[60vh] px-4 py-6 sm:px-6"
      style={{ background: "var(--learner-warm-page, var(--canvas))" }}
    >
      <SessionReviewClient sessionId={sessionId} />
    </main>
      </div>
  );
}
