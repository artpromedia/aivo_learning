import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { StudentPlan } from "@/components/family-iep/decide/StudentPlan";

/**
 * W5 §6.13 — `/student/:learnerId/plan`: the student's own view of their
 * plan, in the student register ("my plan"). Self-only, mirroring
 * `/family/:learnerId/transition`'s guard: a learner may open their OWN
 * plan view and nobody else's; parents belong on `/family/:learnerId/iep`.
 * The component composes strictly within the eligible-student read
 * authority (the GET-only learner-role exception on the canonical proxy;
 * iep-svc re-enforces the `self` relationship per route).
 */
export default async function StudentPlanPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "learner" || user.id !== learnerId) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This is a student's own plan view"
          body="Only the student themselves can open this page. A parent or guardian can see the family IEP view instead."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <StudentPlan learnerId={learnerId} />;
}
