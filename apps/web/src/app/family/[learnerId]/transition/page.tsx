import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { StudentTransition } from "@/components/iep-canonical/StudentTransition";

/**
 * `/family/:learnerId/transition` — the eligible-student self-service view
 * of their own transition plan. See the ROUTE NOTE at the top of
 * `StudentTransition.tsx` for why this ships at `/family/:learnerId/transition`
 * rather than the design handoff's literal `/student/me/transition`: this is
 * the IA doc's own "Parent / student scope — `/family/:learnerId`" heading,
 * realized without adding a new top-level segment outside apps/web's
 * ownership boundary for this task.
 *
 * Self-only: a learner may open their OWN transition plan and nobody else's
 * (mirrors `/learner/baseline`'s `learnerId !== user.id` guard) — a parent
 * belongs on `/family/:learnerId/iep` instead, not here.
 */
export default async function StudentTransitionPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "learner" || user.id !== learnerId) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This is a learner's own transition plan"
          body="Only the eligible student themselves can open this view. A parent or guardian can see the family IEP view instead."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <StudentTransition learnerId={learnerId} />;
}
