import { ReceiptToastProvider } from '@/components/adaptive/ReceiptToast';
import { ReviewCheck } from '@/components/learner/review/ReviewCheck';

// LEARNER-RETENTION-03 — Keep-It-Fresh delayed retrieval.
export default async function ReviewCheckPage({ params }: { params: Promise<{ checkId: string }> }) {
  const { checkId } = await params;
  return (
    <ReceiptToastProvider>
      <ReviewCheck checkId={checkId} />
    </ReceiptToastProvider>
  );
}
