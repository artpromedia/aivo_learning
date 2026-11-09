import styles from "@/app/learner/inner-pages.module.css";
import { ReceiptToastProvider } from "@/components/adaptive/ReceiptToast";
import { ReviewCheck } from "@/components/learner/review/ReviewCheck";

// LEARNER-RETENTION-03 — Keep-It-Fresh delayed retrieval
// (design_handoff_aivo_day_one_intelligence). Session/PIN gating comes from
// the existing learner (app) layout; this page stays thin.
export default async function ReviewCheckPage({
  params,
}: {
  params: Promise<{ checkId: string }>;
}) {
  const { checkId } = await params;
  return (
    <div className={styles.page}>
    <ReceiptToastProvider>
      <main
        id="main"
        className="min-h-[60vh] px-4 py-6 sm:px-6"
        style={{ background: "var(--learner-warm-page, var(--canvas))" }}
      >
        <ReviewCheck checkId={checkId} />
      </main>
    </ReceiptToastProvider>
      </div>
  );
}
