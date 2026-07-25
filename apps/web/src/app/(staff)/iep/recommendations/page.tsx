import { getCurrentUser } from "@/lib/auth/session";
import { RecommendationInbox } from "@/components/iep/RecommendationInbox";

// Main Brain recommendation inbox (ADR 0010 §5). The list is
// relationship-scoped server-side; parents see it read-only — their consent
// decisions live in the parent surfaces.
export default async function IepRecommendationsPage() {
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  return <RecommendationInbox readOnly={role === "parent"} />;
}
