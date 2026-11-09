import { ReceiptToastProvider } from '@/components/adaptive/ReceiptToast';
import { TodayScreen } from '@/components/learner/today/TodayScreen';

// Learner home = Today with AIVO (LEARNER-TODAY-01).
// Session/PIN gating comes from the existing (app) layout; this page stays thin.
export default function LearnerTodayPage() {
  return (
    <ReceiptToastProvider>
      <TodayScreen />
    </ReceiptToastProvider>
  );
}
